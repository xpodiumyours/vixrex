import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  save: vi.fn(),
  load: vi.fn(),
  draft: vi.fn(),
}));

vi.mock("@/lib/faturaIslemKaydi", async (original) => ({
  ...(await original<typeof import("@/lib/faturaIslemKaydi")>()),
  islemKaydet: m.save,
}));

vi.mock("@/lib/faturaIslemOku", async (original) => ({
  ...(await original<typeof import("@/lib/faturaIslemOku")>()),
  islemiYukle: m.load,
}));

vi.mock("@/lib/faturaOtomatikTaslakKaydi", async (original) => ({
  ...(await original<typeof import("@/lib/faturaOtomatikTaslakKaydi")>()),
  faturaTaslakYanitiniHazirla: m.draft,
}));

import {
  KART_PARCA_BOYUTU,
  OPENROUTER_KART_PAKET_BOYUTU,
  kartPresetIstekGovdeleri,
  kartPresetIstekGovdesi,
  kartPresetIstekGovdesiSatirlar,
  kartPresetPaketSatirlari,
  kartPresetYanitiniOku,
  URUN_KART_PRESET_YENI,
} from "@/lib/faturaKartPreset";
import { arkaPlanFaturaSonucunuAl, MAX_OPENROUTER_KART_PAKET } from "@/lib/faturaArkaPlanIslemi";
import type { GoruSonucu } from "@/lib/faturaGoru";

afterEach(() => {
  vi.unstubAllEnvs();
  m.save.mockReset();
  m.load.mockReset();
  m.draft.mockReset();
});

const okuma = (adet: number): GoruSonucu =>
  ({
    tedarikci: "Tedarikçi",
    satirlar: Array.from({ length: adet }, (_, i) => ({
      satirNo: i + 1, hamSatir: `Satır ${i + 1}`, ad: `Ürün ${i + 1}`, model: `M-${i + 1}`,
      marka: i % 2 ? "B" : "A", barkod: `869${i}`, varyant: "", beden: "", gramaj: "",
      adet: 1, birim: "adet", birimFiyat: 10, tutar: 10,
    })),
  }) as unknown as GoruSonucu;

const satir = (sira: number, marka: string, barkod: string, model = `M-${sira}`) => ({
  satirNo: sira, hamSatir: `Satır ${sira}`, ad: `Ürün ${sira}`, model,
  marka, barkod, varyant: "", beden: "", gramaj: "",
  adet: 1, birim: "adet", birimFiyat: 10, tutar: 10,
});

const govdeVerisi = (govde: Record<string, unknown>) => {
  const mesaj = (govde.messages as Array<{ content: string }>)[0].content;
  return JSON.parse(mesaj.slice(mesaj.lastIndexOf("\n") + 1)) as {
    supplier: { name: string; role?: string };
    groups: Array<{ brand: string; rows: Array<{ row_id: string; brand: string }> }>;
  };
};

const govdeSatirlari = (govde: Record<string, unknown>) =>
  govdeVerisi(govde).groups.flatMap((g) => g.rows.map((r) => r.row_id));

describe("kart isteği parçalama", () => {
  it("20 satırı üretici kümesine göre böler; aynı marka farklı paketlere dağılmaz", () => {
    const govdeler = kartPresetIstekGovdeleri(okuma(20), "yeni");
    expect(govdeler).toHaveLength(4);
    const kumeler = govdeler.map((g) => govdeSatirlari(g).sort((a, b) => Number(a) - Number(b)));
    expect(kumeler).toEqual([
      ["1", "3", "5", "7", "9"],
      ["11", "13", "15", "17", "19"],
      ["2", "4", "6", "8", "10"],
      ["12", "14", "16", "18", "20"],
    ]);
    for (const govde of govdeler) {
      expect(govde.model).toBe(URUN_KART_PRESET_YENI);
      expect(new Set(govdeVerisi(govde).groups.flatMap((g) => g.rows.map((r) => r.brand))).size).toBe(1);
    }
  });

  it("küçük üretici kümelerini bölmeden, parça sınırını aşmadan paketler", () => {
    const satirlar = Array.from({ length: 10 }, (_, i) =>
      satir(i + 1, ["A", "B", "C", "D", "E"][i % 5] ?? "", ""));
    const govdeler = kartPresetIstekGovdeleri({ tedarikci: "Tedarikçi", satirlar } as unknown as GoruSonucu, "yeni", 5);
    expect(govdeler.map((g) => govdeSatirlari(g))).toEqual([
      ["1", "6", "2", "7"],
      ["3", "8", "4", "9"],
      ["5", "10"],
    ]);
    for (const govde of govdeler) expect(govdeSatirlari(govde).length).toBeLessThanOrEqual(5);
  });

  it("parça sınırını tek başına aşan kümeyi kendi içinde dilimler", () => {
    const satirlar = Array.from({ length: 7 }, (_, i) => satir(i + 1, "A", ""));
    const govdeler = kartPresetIstekGovdeleri({ tedarikci: "Tedarikçi", satirlar } as unknown as GoruSonucu, "yeni", 5);
    expect(govdeler.map((g) => govdeSatirlari(g))).toEqual([["1", "2", "3", "4", "5"], ["6", "7"]]);
  });

  it("markası boş satırları GS1 üretici önekiyle aynı kümeye toplar", () => {
    const satirlar = [satir(1, "", "8691234000010"), satir(2, "", "8691234000029")];
    const gruplar = govdeVerisi(kartPresetIstekGovdesi({ tedarikci: "Tedarikçi", satirlar } as unknown as GoruSonucu, "yeni")).groups;
    expect(gruplar).toHaveLength(1);
    expect(gruplar[0].rows.map((r) => r.row_id)).toEqual(["1", "2"]);
  });

  it("markasız satırı tek markalı faturada markanın kümesine katar", () => {
    const satirlar = [satir(1, "Tutku", ""), satir(2, "", "")];
    const gruplar = govdeVerisi(kartPresetIstekGovdesi({ tedarikci: "Tedarikçi", satirlar } as unknown as GoruSonucu, "yeni")).groups;
    expect(gruplar).toHaveLength(1);
    expect(gruplar[0].rows.map((r) => r.row_id)).toEqual(["1", "2"]);
  });

  it("araştırmadan önce tekrar satırları süzer; yalnız kanonik satır gönderilir", () => {
    const satirlar = [satir(1, "A", "8691234567890"), satir(2, "A", "8691234567890"), satir(3, "B", "")];
    const tek = kartPresetIstekGovdesi({ tedarikci: "Tedarikçi", satirlar } as unknown as GoruSonucu, "yeni");
    expect(govdeSatirlari(tek).sort()).toEqual(["1", "3"]);
    const parcalar = kartPresetIstekGovdeleri({ tedarikci: "Tedarikçi", satirlar } as unknown as GoruSonucu, "yeni");
    expect(parcalar.flatMap((g) => govdeSatirlari(g)).sort()).toEqual(["1", "3"]);
  });

  it("geri dönüş yolunda tekrar satırlar gönderilmeye devam eder", () => {
    const satirlar = [satir(1, "A", "8691234567890"), satir(2, "A", "8691234567890")];
    const tek = kartPresetIstekGovdesi({ tedarikci: "Tedarikçi", satirlar } as unknown as GoruSonucu, "mevcut");
    expect(govdeSatirlari(tek).sort()).toEqual(["1", "2"]);
  });

  it("karantina tamamlamada yalnız seçili satırları küresel kimliğiyle taşır", () => {
    const govde = kartPresetIstekGovdesiSatirlar(okuma(20), [20, 3, 3, 99], "yeni");
    expect(govdeSatirlari(govde).sort((a, b) => Number(a) - Number(b))).toEqual(["3", "20"]);
  });

  it("5 ve altı satırda tek gövde üretir", () => {
    expect(kartPresetIstekGovdeleri(okuma(5), "yeni")).toHaveLength(1);
    expect(kartPresetIstekGovdeleri(okuma(1), "yeni")).toHaveLength(1);
  });

  it("negatif 11: OPENROUTER_KART_PAKET_BOYUTU=10, kartPresetPaketSatirlari ve kartPresetYanitiniOku seciliSatirlar izole calisir", async () => {
    expect(KART_PARCA_BOYUTU).toBe(5);
    expect(OPENROUTER_KART_PAKET_BOYUTU).toBe(10);

    const elli = okuma(50);
    const mevcutPaketler = kartPresetPaketSatirlari(elli, "mevcut");
    expect(mevcutPaketler).toHaveLength(5);
    expect(mevcutPaketler.map((p) => p.length)).toEqual([10, 10, 10, 10, 10]);

    const tekrarli = {
      tedarikci: "Tedarikçi",
      satirlar: [
        satir(1, "A", "8691234567890"),
        satir(2, "A", "8691234567890"),
        ...Array.from({ length: 10 }, (_, idx) => satir(idx + 3, "B", "")),
      ],
    } as unknown as GoruSonucu;
    const yeniPaketler = kartPresetPaketSatirlari(tekrarli, "yeni");
    expect(yeniPaketler).toEqual([[1], [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]]);

    const kartResponse = (rowIds: string[]) =>
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: JSON.stringify({
                  items: rowIds.map((rowId) => ({
                    row_id: rowId,
                    vixrex_product_json: {
                      title: `Resmî Ürün ${rowId}`,
                      brand: "A",
                      category_suggestion: "İp",
                      variant: null,
                      short_description: `Açıklama ${rowId}`,
                    },
                    validation: {
                      status: "verified",
                      official_domain: "alize.gen.tr",
                      official_product_url: `https://www.alize.gen.tr/urun/${rowId}`,
                      matched_attributes: [],
                      unmatched_attributes: [],
                    },
                    media: {
                      image_url: `https://www.alize.gen.tr/img/${rowId}.jpg`,
                      source_url: `https://www.alize.gen.tr/urun/${rowId}`,
                      verification_status: "verified",
                    },
                    sources: [{ url: `https://www.alize.gen.tr/urun/${rowId}`, fetched_at: "2026-12-01", snippet: "ok" }],
                  })),
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    const kismiOkuma = okuma(15);
    const parcali = await kartPresetYanitiniOku(
      kartResponse(["1", "2"]),
      kismiOkuma,
      "mevcut",
      [1, 2],
    );
    expect(parcali.karantinadakiSatirlar).toEqual([]);
    expect(parcali.sonuc.satirlar[0].siteSayfa).toBe("https://www.alize.gen.tr/urun/1");
    expect(parcali.sonuc.satirlar[1].siteSayfa).toBe("https://www.alize.gen.tr/urun/2");
    expect(parcali.sonuc.satirlar[2]).toEqual(kismiOkuma.satirlar[2]);

    await expect(
      kartPresetYanitiniOku(kartResponse(["1", "2"]), kismiOkuma, "mevcut"),
    ).rejects.toThrow("KART_KAPSAMI_EKSIK");
  });

  it("negatif 12 (Senaryo B): <=10 satir tek-atis korunur, >10 satir parcali ve MAX_OPENROUTER_KART_PAKET tavani + kanonik kopyalama calisir", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-or-b");
    vi.stubEnv("PRESET_AKIS", "yeni");
    expect(MAX_OPENROUTER_KART_PAKET).toBe(10);

    const jobId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const okumaYaniti = (adet: number) =>
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: JSON.stringify({
                tedarikci: "Tedarikçi",
                satirlar: Array.from({ length: adet }, (_, i) => ({
                  satir_no: i + 1,
                  ham_satir: `S-${i + 1}`,
                  ad: `Ürün ${i + 1}`,
                  model: `M-${i + 1}`,
                  marka: "Alize",
                  adet: 1,
                  birim: "adet",
                  birim_fiyat: 10,
                  tutar: 10,
                })),
              }),
            },
          },
        ],
      });

    const rpcTekAtis = vi.fn(async (ad: string, _param?: unknown) => {
      void _param;
      if (ad === "get_invoice_provider_response") {
        return {
          data: {
            stage: "reading",
            state: "received",
            httpStatus: 200,
            contentType: "application/json",
            body: okumaYaniti(10),
            fingerprint: "1".repeat(64),
            readResult: null,
          },
          error: null,
        };
      }
      return { data: { success: true, state: "queued", stage: "cards", id: jobId }, error: null };
    });
    await arkaPlanFaturaSonucunuAl(
      { rpc: rpcTekAtis } as unknown as SupabaseClient,
      "store-b",
      "esnaf",
      jobId,
    );
    const tekAtisCall = rpcTekAtis.mock.calls.find((c) => c[0] === "advance_invoice_provider_job");
    expect((tekAtisCall?.[1] as { p_read_result: Record<string, unknown> }).p_read_result.paketler).toBeUndefined();

    const rpcTavan = vi.fn(async (ad: string, _param?: unknown) => {
      void _param;
      if (ad === "get_invoice_provider_response") {
        return {
          data: {
            stage: "reading",
            state: "received",
            httpStatus: 200,
            contentType: "application/json",
            body: okumaYaniti(120),
            fingerprint: "2".repeat(64),
            readResult: null,
          },
          error: null,
        };
      }
      return { data: { success: true, state: "queued", stage: "cards", id: jobId }, error: null };
    });
    await arkaPlanFaturaSonucunuAl(
      { rpc: rpcTavan } as unknown as SupabaseClient,
      "store-b",
      "esnaf",
      jobId,
    );
    const tavanCall = rpcTavan.mock.calls.find((c) => c[0] === "advance_invoice_provider_job");
    const tavanRead = (tavanCall?.[1] as { p_read_result: { paketKaynagi: string; paketler: number[][] } }).p_read_result;
    expect(tavanRead.paketKaynagi).toBe("openrouter_parcali");
    expect(tavanRead.paketler).toHaveLength(10);

    m.save.mockResolvedValue(jobId);
    m.load.mockImplementation(async () => ({
      islemKimligi: jobId,
      satirlar: m.save.mock.calls[0]?.[0]?.satirlar ?? [],
    }));
    m.draft.mockImplementation(async (_a, _s, _sl, kayit) => ({
      tamam: true,
      satirlar: kayit.satirlar,
    }));

    const sonPaketReadResult = {
      tedarikci: "Tedarikçi",
      tedarikciVergiNo: "",
      tedarikciAdres: "",
      tedarikciSite: "https://alize.gen.tr",
      belgeAdedi: 3,
      belgeToplami: null,
      belgeTuru: "fatura",
      belgeNo: "",
      belgeTarihi: "",
      malBedeli: null,
      kdvTutari: null,
      indirimTutari: null,
      odenecekToplam: null,
      maliyet: null,
      gercekMaliyet: null,
      girdiToken: 100,
      ciktiToken: 50,
      akilToken: 0,
      gruplar: [],
      uyarilar: [],
      presetAkis: "yeni",
      paketKaynagi: "openrouter_parcali",
      paketler: [[1], [3]],
      paketIndeksi: 1,
      tamamlananSatirlar: {
        "1": {
          satirNo: 1,
          hamSatir: "S-1",
          model: "M-1",
          ad: "Alize Kanonik Ürün",
          barkod: "8691234567890",
          varyant: "",
          beden: "",
          marka: "Alize",
          adet: 1,
          birim: "adet",
          birimFiyat: 10,
          tutar: 10,
          okumaGuveni: 1,
          siteSayfa: "https://www.alize.gen.tr/urun/kanonik",
          siteGorsel: "https://www.alize.gen.tr/img/kanonik.jpg",
          siteGorseller: ["https://www.alize.gen.tr/img/kanonik.jpg"],
          dogrulamaDurumu: "Doğrulandı",
          duplicateGroup: "barkod:8691234567890",
          canonicalRowId: "1",
          eksikler: [],
        },
      },
      kartKullanimlari: [{ model: "@preset/vixrex-urun-karti-v2", girdiToken: 100 }],
      satirlar: [
        {
          satirNo: 1, hamSatir: "S-1", model: "M-1", ad: "Ürün 1", barkod: "8691234567890",
          varyant: "", beden: "", marka: "Alize", adet: 1, birim: "adet", birimFiyat: 10, tutar: 10, okumaGuveni: 1,
        },
        {
          satirNo: 2, hamSatir: "S-2", model: "M-1", ad: "Ürün 1 Tekrar", barkod: "8691234567890",
          varyant: "", beden: "", marka: "Alize", adet: 2, birim: "adet", birimFiyat: 10, tutar: 20, okumaGuveni: 1,
        },
        {
          satirNo: 3, hamSatir: "S-3", model: "M-3", ad: "Ürün 3", barkod: "",
          varyant: "", beden: "", marka: "Alize", adet: 1, birim: "adet", birimFiyat: 30, tutar: 30, okumaGuveni: 1,
        },
      ],
    };

    const sonPaketYanit = JSON.stringify({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: JSON.stringify({
              items: [
                {
                  row_id: "3",
                  vixrex_product_json: {
                    title: "Alize Üçüncü Ürün",
                    brand: "Alize",
                    category_suggestion: "İp",
                    variant: null,
                    short_description: "Açıklama 3",
                  },
                  validation: {
                    status: "verified",
                    official_domain: "alize.gen.tr",
                    official_product_url: "https://www.alize.gen.tr/urun/3",
                    matched_attributes: [],
                    unmatched_attributes: [],
                  },
                  media: {
                    image_url: "https://www.alize.gen.tr/img/3.jpg",
                    source_url: "https://www.alize.gen.tr/urun/3",
                    verification_status: "verified",
                  },
                  sources: [{ url: "https://www.alize.gen.tr/urun/3", fetched_at: "2026-12-01", snippet: "ok" }],
                },
              ],
            }),
          },
        },
      ],
    });

    const rpcSonPaket = vi.fn(async () => ({
      data: {
        stage: "cards",
        state: "received",
        httpStatus: 200,
        contentType: "application/json",
        body: sonPaketYanit,
        fingerprint: "3".repeat(64),
        readResult: sonPaketReadResult,
      },
      error: null,
    }));

    const finalSonuc = await arkaPlanFaturaSonucunuAl(
      { rpc: rpcSonPaket } as unknown as SupabaseClient,
      "store-b",
      "esnaf",
      jobId,
    );
    expect(finalSonuc.tamam).toBe(true);
    expect(m.save).toHaveBeenCalledTimes(1);
    const kaydedilenSatirlar = m.save.mock.calls[0]?.[0]?.satirlar;
    expect(kaydedilenSatirlar).toHaveLength(3);
    expect(kaydedilenSatirlar[1]).toMatchObject({
      ad: "Alize Kanonik Ürün",
      siteSayfa: "https://www.alize.gen.tr/urun/kanonik",
      siteGorseller: ["https://www.alize.gen.tr/img/kanonik.jpg"],
      canonicalRowId: "1",
      adet: 2,
      satirToplam: 20,
    });
    expect(kaydedilenSatirlar[2]).toMatchObject({
      ad: "Alize Üçüncü Ürün",
      siteSayfa: "https://www.alize.gen.tr/urun/3",
    });
  });
});
