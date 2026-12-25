import { describe, expect, it, vi } from "vitest";
import {
  VIXREX_ASISTAN_NLU_SEMASI,
  adayAlanlariDogrula,
  cozVixrexAsistanMesaji,
  vixrexAsistanNluSemasi,
  VITRIN_IZINLI_ANAHTARLAR,
} from "@/lib/vixrexAsistanPriz";
import {
  vixrexBaglamsalCevapKarari,
  vixrexDegisiklikIptaliMi,
} from "@/lib/vixrexConversationContext";
import { vixrexNormalize, vixrexNormalizeDartParity } from "@/lib/vixrexNormalizer";
import { YAYIN_ZORUNLU_ANAHTARLARI } from "@/lib/vitrinFieldSchema";

describe("Vixrex asistan resmi şema sözleşmesi", () => {
  it("şema yalnız vitrin alan anahtarlarını ve beklenen durumları kabul eder", () => {
    expect(VIXREX_ASISTAN_NLU_SEMASI.required).toEqual(["durum", "yanit", "alanlar"]);
    expect(VIXREX_ASISTAN_NLU_SEMASI.properties.durum.enum).toEqual([
      "cozuldu",
      "netlestir",
      "anlasilmadi",
      "yasal_engel",
    ]);
    expect(VIXREX_ASISTAN_NLU_SEMASI.properties.alanlar.items.properties.anahtar.enum).toEqual(
      VITRIN_IZINLI_ANAHTARLAR,
    );
    expect(VITRIN_IZINLI_ANAHTARLAR).not.toContain("kategori");
    expect(VITRIN_IZINLI_ANAHTARLAR).not.toContain("isletmeTuru");
  });

  it("yayın kurulumu NLU şeması ve doğrulaması yalnız altı zorunlu alanla sınırlıdır", () => {
    expect(YAYIN_ZORUNLU_ANAHTARLARI).toEqual([
      "isletmeAdi",
      "kapakGorseli",
      "whatsapp",
      "adres",
      "il",
      "ilce",
    ]);
    const sema = vixrexAsistanNluSemasi(YAYIN_ZORUNLU_ANAHTARLARI);
    expect(sema.properties.alanlar.items.properties.anahtar.enum).toEqual(
      YAYIN_ZORUNLU_ANAHTARLARI,
    );
    expect(
      adayAlanlariDogrula(
        [{ anahtar: "kategori", deger: "Butik" }],
        YAYIN_ZORUNLU_ANAHTARLARI,
      ).ok,
    ).toBe(false);
    expect(
      adayAlanlariDogrula(
        [{ anahtar: "isletmeAdi", deger: "Konak Kafe" }],
        YAYIN_ZORUNLU_ANAHTARLARI,
      ).ok,
    ).toBe(true);
  });

  it("alan doğrulama gerçek girdi-çıktı ile çalışır", () => {
    const sonuc = adayAlanlariDogrula([
      { anahtar: "isletmeAdi", deger: "Konak Kafe" },
      { anahtar: "whatsapp", deger: "0532 123 45 67" },
    ]);
    expect(sonuc.ok).toBe(true);
    if (!sonuc.ok) return;
    expect(sonuc.kayitlar.map((k) => [k.anahtar, k.deger])).toEqual([
      ["isletmeAdi", "Konak Kafe"],
      ["whatsapp", "905321234567"],
    ]);
  });

  it("geçersiz alan reddedilir", () => {
    const sonuc = adayAlanlariDogrula([{ anahtar: "olmayanAlan", deger: "x" }]);
    expect(sonuc.ok).toBe(false);
  });

  it("yasal/yayın isteği resmi asistan katmanında yazma sonucu üretmez", async () => {
    const sonuc = await cozVixrexAsistanMesaji({
      metin: "KVKK ve açık rıza kutularını işaretle, vitrini yayınla",
      apiKey: "",
    });
    expect(sonuc.outcome).toBe("blockedLegal");
    expect(sonuc.tumu).toBeUndefined();
  });

  it("anahtar yoksa el yapımı fallback yerine anlaşılmadı döner", async () => {
    const sonuc = await cozVixrexAsistanMesaji({
      metin: "İşletme adım Konak Kafe, whatsapp 0532 123 45 67",
      apiKey: "",
    });
    expect(sonuc.outcome).toBe("notUnderstood");
    expect(sonuc.tumu).toBeUndefined();
  });

  it("iptal niyeti ve bozuk şema yanıtında yazma yapmaz, bağlam doğrulayıcı vitrinFieldValidation kurallarını kullanır", async () => {
    const iptalFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_iptal",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                durum: "netlestir",
                yanit: "Tamam, değişiklik yapmıyorum.",
                alanlar: [],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const iptalSonucu = await cozVixrexAsistanMesaji({
      metin: "Vazgeçtim değiştirme",
      apiKey: "test-key",
      fetcher: iptalFetch,
    });
    expect(iptalSonucu).toEqual({
      outcome: "needsClarification",
      message: "Tamam, değişiklik yapmıyorum.",
    });

    const bozukFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_bozuk",
          status: "completed",
          outputs: [{ type: "text", text: "gecersiz json" }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const bozukSonucu = await cozVixrexAsistanMesaji({
      metin: "Adresim Moda Cad. No:18",
      apiKey: "test-key",
      fetcher: bozukFetch,
    });
    expect(bozukSonucu.outcome).toBe("notUnderstood");
    expect(bozukSonucu.tumu).toBeUndefined();

    expect(vixrexDegisiklikIptaliMi("vazgectim")).toBe(false);
    expect(
      vixrexBaglamsalCevapKarari("kısa", {
        anahtar: "adres",
        etiket: "Açık Adres",
        tip: "metin",
      }),
    ).toMatchObject({ karar: "adres_eksik", yazma: false });
    expect(
      vixrexBaglamsalCevapKarari("Atatürk Cad. No:24", {
        anahtar: "adres",
        etiket: "Açık Adres",
        tip: "metin",
      }),
    ).toEqual({
      karar: "deger",
      yazma: true,
      mesaj: "",
      deger: "Atatürk Cad. No:24",
    });
    expect(vixrexNormalize("İŞLETME ADI ĞÜŞİÖÇ")).toBe("isletme adi gusioc");
    expect(vixrexNormalizeDartParity("İŞLETME ADI ĞÜŞİÖÇ")).toBe("isletme adi gusioc");
  });
});
