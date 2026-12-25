import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAktifUreticiMarkaOzetleri: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: (props: { href: string; children?: unknown; className?: string }) =>
    createElement("a", { href: props.href, className: props.className }, props.children as never),
}));

vi.mock("@/lib/ureticiDijitalIzDizini", () => ({
  getAktifUreticiMarkaOzetleri: mocks.getAktifUreticiMarkaOzetleri,
}));

import {
  ureticiItibarOnbelleginiTemizle,
  ureticiKurumsalItibarUret,
  type UreticiItibarGirdisi,
} from "@/lib/ureticiKurumsalItibarPriz";
import { UreticiKurumsalItibarBolumu } from "@/components/marka/UreticiKurumsalItibarBolumu";
import UreticiMarkalarDiziniPage from "@/app/(site)/marka/page";

const ORNEK_GIRDI: UreticiItibarGirdisi = {
  markaAdi: "Bosch",
  markaSlug: "bosch",
  resmiSiteUrl: "https://www.bosch-professional.com",
  magazaSayisi: 2,
  ilceSayisi: 2,
  urunSayisi: 3,
  ilceDagilimi: [
    { ilceAdi: "Kadıköy", ilAdi: "İstanbul", magazaSayisi: 1, urunSayisi: 2 },
    { ilceAdi: "Beşiktaş", ilAdi: "İstanbul", magazaSayisi: 1, urunSayisi: 1 },
  ],
  satisNoktalari: [
    {
      magazaAdi: "Kadıköy Yapı Market",
      ilceAdi: "Kadıköy",
      ilAdi: "İstanbul",
      acikAdres: "Mühürdar Cad. No: 42, Kadıköy, İstanbul",
      urunSayisi: 2,
    },
    {
      magazaAdi: "Beşiktaş Hırdavat",
      ilceAdi: "Beşiktaş",
      ilAdi: "İstanbul",
      acikAdres: "Çarşı Cad. No: 18, Beşiktaş, İstanbul",
      urunSayisi: 1,
    },
  ],
  urunAdlari: ["Bosch GBH 2-26 Matkap", "Bosch GSR 120-LI Vidalama"],
};

afterEach(() => {
  vi.unstubAllEnvs();
  ureticiItibarOnbelleginiTemizle();
});

describe("ureticiKurumsalItibarPriz sıfır yapay zekâ şişirmesi", () => {
  it("API anahtarı yokken şablon cümle uydurmaz, yalnız somut sayısal/ürün gerçeklerini döndürür", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_API_KEY", "");
    const sahteFetch = vi.fn() as unknown as typeof fetch;

    const sonuc = await ureticiKurumsalItibarUret(ORNEK_GIRDI, { fetcher: sahteFetch });

    expect(sonuc.kaynak).toBe("sayisal_gercek");
    expect(sonuc.kurumsalOzet).toBeNull();
    expect(sonuc.sssMaddeleri).toEqual([]);
    expect(sonuc.sayisalGercekler).toEqual({
      magazaSayisi: 2,
      ilceSayisi: 2,
      urunSayisi: 3,
      ornekUrunler: ["Bosch GBH 2-26 Matkap", "Bosch GSR 120-LI Vidalama"],
      ornekIlceler: ["Kadıköy, İstanbul", "Beşiktaş, İstanbul"],
    });
    expect(sonuc.schemaAlanlari.brand["@type"]).toBe("Brand");
    expect(sonuc.schemaAlanlari.organization["@type"]).toBe("Organization");
    expect(sonuc.schemaAlanlari.organization.numberOfLocations).toBe(2);
    expect(sahteFetch).not.toHaveBeenCalled();
  });

  it("negatif: övgü sıfatları ve uydurma tarihçe içeren AI şişirmesini reddeder", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const sismeFetch: typeof fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_fluff_1",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                kurumsal_ozet:
                  "Bosch, 1985 yılından beri Türkiye'nin lideri olarak eşsiz ve mükemmel kalitede üstün kaliteli matkaplar üreten sektörün öncüsü markadır.",
                sss_maddeleri: [
                  {
                    question: "Bosch ürünleri neden en iyi tercihtir?",
                    answer:
                      "Sektörün öncüsü Bosch, 30 yıllık tecrübe ile rakipsiz çözümler sunar ve ücretsiz kargo ile gönderilir.",
                  },
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await ureticiKurumsalItibarUret(ORNEK_GIRDI, { fetcher: sismeFetch });

    expect(sonuc.kaynak).toBe("sayisal_gercek");
    expect(sonuc.kurumsalOzet).toBeNull();
    expect(sonuc.sssMaddeleri).toEqual([]);
  });

  it("negatif: Kural 32 ticari sır veya AI meta sızıntısı içeren AI çıktısını reddeder", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const sizintiFetch: typeof fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "int_kural32_1",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                kurumsal_ozet:
                  "Bosch ürünleri Toptancı A.Ş. VKN 1234567890 üzerinden alış fiyatı 2400 TL ile tedarik edilir ve yapay zeka ile listelenir.",
                sss_maddeleri: [],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const sonuc = await ureticiKurumsalItibarUret(ORNEK_GIRDI, { fetcher: sizintiFetch });

    expect(sonuc.kaynak).toBe("sayisal_gercek");
    expect(sonuc.kurumsalOzet).toBeNull();
  });

  it("yalnız doğrulanmış fiziksel kanıta dayalı nesnel AI özetini kabul eder ve interaction kaydını siler", async () => {
    vi.stubEnv("GEMINI_API_KEY", "t".repeat(24));
    const silinenIdler: string[] = [];

    const temizFetch: typeof fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const method = (
          input instanceof Request ? input.method : (init?.method ?? "GET")
        ).toUpperCase();
        if (method === "DELETE") {
          const parca = /\/v1beta\/interactions\/([^/?]+)/.exec(url)?.[1];
          if (parca) silinenIdler.push(parca);
          return new Response("{}", { status: 200 });
        }
        return new Response(
          JSON.stringify({
            id: "int_temiz_itibar_1",
            status: "completed",
            outputs: [
              {
                type: "text",
                text: JSON.stringify({
                  kurumsal_ozet:
                    "Bosch markasına ait Bosch GBH 2-26 Matkap ve Bosch GSR 120-LI Vidalama modelleri İstanbul Kadıköy ve Beşiktaş ilçelerindeki 2 fiziksel mağazada kayıtlıdır.",
                  sss_maddeleri: [
                    {
                      question: "Bosch ürünleri hangi ilçelerdeki fiziksel mağazalarda bulunuyor?",
                      answer:
                        "Doğrulanmış stoklara göre Kadıköy Yapı Market ve Beşiktaş Hırdavat raflarında Bosch matkap ve vidalama modelleri yerinde görülebilir.",
                    },
                    {
                      question: "Ürünleri mağazadan teslim almadan önce kontrol edebilir miyim?",
                      answer:
                        "Evet, Mühürdar Cad. No: 42 Kadıköy ve Çarşı Cad. No: 18 Beşiktaş adreslerindeki mağazalarda ürünleri yerinde inceleyebilirsiniz.",
                    },
                  ],
                }),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    ) as unknown as typeof fetch;

    const sonuc = await ureticiKurumsalItibarUret(ORNEK_GIRDI, { fetcher: temizFetch });

    expect(sonuc.kaynak).toBe("ai_dogrulanmis");
    expect(sonuc.kurumsalOzet).toContain("İstanbul Kadıköy ve Beşiktaş");
    expect(sonuc.sssMaddeleri).toHaveLength(2);
    expect(sonuc.schemaAlanlari.brand.description).toBe(sonuc.kurumsalOzet);
    expect(silinenIdler).toEqual(["int_temiz_itibar_1"]);

    const html = renderToStaticMarkup(
      createElement(UreticiKurumsalItibarBolumu, {
        markaAdi: "Bosch",
        itibar: sonuc,
      }),
    );
    expect(html).toContain("#0B1730");
    expect(html).toContain("#147DFF");
    expect(html).toContain("Bosch GBH 2-26 Matkap");
    expect(html).toContain("Bosch ürünleri hangi ilçelerdeki fiziksel mağazalarda bulunuyor?");
  });
});

describe("/marka üretici markalar ana dizin sayfası", () => {
  it("doğrulanmış markaları koyu vitrin standardında listeler ve Schema.org CollectionPage üretir", async () => {
    mocks.getAktifUreticiMarkaOzetleri.mockResolvedValue([
      {
        markaAdi: "Bosch",
        markaSlug: "bosch",
        resmiSiteUrl: "https://www.bosch-professional.com",
        magazaSayisi: 2,
        ilceSayisi: 2,
        urunSayisi: 3,
        ilceDagilimi: [
          {
            ilceAdi: "Kadıköy",
            ilceSlug: "kadikoy",
            ilAdi: "İstanbul",
            magazaSayisi: 1,
            urunSayisi: 2,
            yerelHref: "/kesfet/yerel/kadikoy/bosch",
          },
        ],
      },
    ]);

    const html = renderToStaticMarkup(await UreticiMarkalarDiziniPage());

    expect(html).toContain("bg-[#050B1A]");
    expect(html).toContain("bg-[#147DFF]");
    expect(html).toContain('href="/marka/bosch"');
    expect(html).toContain('href="/kesfet/yerel/kadikoy/bosch"');
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('"@type":"ItemList"');
  });
});
