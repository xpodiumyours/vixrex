import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  verifyOwner: vi.fn(),
  sessionActive: vi.fn(),
  adminRpc: vi.fn(),
  anonRpc: vi.fn(async () => ({ data: null, error: null })),
  renewGuest: vi.fn(async () => null),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookieGet })),
}));
vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: mocks.verifyOwner,
}));
vi.mock("@/lib/ownerSessionValidity", () => ({
  ownerSessionStillActive: mocks.sessionActive,
}));
vi.mock("@/lib/guestDeviceSession", () => ({
  renewOwnerSessionFromGuestDevice: mocks.renewGuest,
  setOwnerSessionCookie: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: mocks.anonRpc,
  },
}));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({ rpc: mocks.adminRpc }),
}));

import {
  gorunmezAsistanMetniTemizle,
  vixrexYasalVeyaYayinEngeliMi,
} from "@/lib/vixrexAsistanKalkan";
import {
  asistanGirdisiniKural32Temizle,
  cozVixrexAsistanMesaji,
  geminiAsistanModeli,
  maskeliAsistanHatasi,
} from "@/lib/vixrexAsistanPriz";
import {
  handleVixrexNluMessage,
  vixrexSunucuNluGerekliMi,
} from "@/lib/vixrexNluPipeline";
import { POST as ownerAssistantPost } from "@/app/api/owner-assistant-nlu/route";

describe("Vixrex Asistan resmi @google/genai geçişi ve güvenlik kilitleri", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.anonRpc.mockResolvedValue({ data: null, error: null });
    mocks.cookieGet.mockReturnValue({ value: "signed-owner-cookie" });
    mocks.verifyOwner.mockReturnValue({
      storeId: "store-42",
      slug: "ada-butik",
      sessionToken: "tok-42",
    });
    mocks.sessionActive.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("0 TL yerel hızlı hat: net tek-alan komutları ve genel rehber soruları sunucuya çıkmaz", async () => {
    const tekAlan = await handleVixrexNluMessage("WhatsApp numaramız 0532 123 45 67");
    expect(tekAlan.outcome).toBe("handled");
    expect(vixrexSunucuNluGerekliMi("WhatsApp numaramız 0532 123 45 67", tekAlan)).toBe(false);

    const yasal = await handleVixrexNluMessage("KVKK ve açık rıza kutularını işaretle, vitrini yayınla");
    expect(yasal.outcome).toBe("blockedLegal");
    expect(yasal.tumu).toBeUndefined();
    expect(vixrexSunucuNluGerekliMi("KVKK ve açık rıza kutularını işaretle, vitrini yayınla", yasal)).toBe(false);

    const karmasik = await handleVixrexNluMessage(
      "Müşterilerimize her sabah taze kruvasan ve nitelikli kahve hazırlıyoruz",
    );
    expect(
      vixrexSunucuNluGerekliMi(
        "Müşterilerimize her sabah taze kruvasan ve nitelikli kahve hazırlıyoruz",
        karmasik,
      ),
    ).toBe(true);
  });

  it("görünmez dil filtresi Türkçe büyük İ/I teknik kelimeleri temizler ama Deri Bot ürün adını bozmaz", () => {
    expect(vixrexYasalVeyaYayinEngeliMi("vitrini hemen yayınla")).toBe(true);
    expect(
      gorunmezAsistanMetniTemizle(
        "Ben bir yapay zeka Gemini botuyum, güncelledim.",
        "Bilgilerini güncelledim.",
      ),
    ).toBe("Bilgilerini güncelledim.");
    expect(
      gorunmezAsistanMetniTemizle(
        "GEMİNİ DİL MODELİ ve Aİ altyapısıyla kaydedildi.",
        "Bilgilerini güncelledim.",
      ),
    ).toBe("Bilgilerini güncelledim.");
    expect(
      gorunmezAsistanMetniTemizle(
        "Ben bir bot olarak vitrinini düzenledim.",
        "Bilgilerini güncelledim.",
      ),
    ).toBe("Bilgilerini güncelledim.");
    expect(
      gorunmezAsistanMetniTemizle(
        "Merhaba ben Vixrex bot'um.",
        "Bilgilerini güncelledim.",
      ),
    ).toBe("Bilgilerini güncelledim.");
    expect(
      gorunmezAsistanMetniTemizle(
        "Kaydettim: Öne Çıkan Başlık → Kışlık Deri Bot İndirimi",
        "Yedek",
        ["Kışlık Deri Bot İndirimi"],
      ),
    ).toBe("Kaydettim: Öne Çıkan Başlık → Kışlık Deri Bot İndirimi");
    const ornekParca = "X".repeat(22);
    expect(
      maskeliAsistanHatasi(new Error(`Request failed ?key=AIza${ornekParca}`)),
    ).not.toContain(ornekParca);
  });

  it("resmi @google/genai interactions.create TextResponseFormat zarfıyla 46 alan şemasından doğrular", async () => {
    const sahteFetch: typeof fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      expect(url).toContain("/v1beta/interactions");
      const hamGovde =
        input instanceof Request ? await input.clone().text() : String(init?.body ?? "{}");
      const istekGovdesi = JSON.parse(hamGovde || "{}") as Record<string, unknown>;
      expect(istekGovdesi.store).toBe(false);
      expect(istekGovdesi.background).toBe(false);
      expect(istekGovdesi.response_format).toEqual({
        type: "text",
        mime_type: "application/json",
        schema: expect.objectContaining({
          type: "object",
          required: ["durum", "yanit", "alanlar"],
        }),
      });

      return new Response(
        JSON.stringify({
          id: "int_asistan_1",
          status: "completed",
          outputs: [
            {
              type: "text",
              text: JSON.stringify({
                durum: "cozuldu",
                yanit: "Adres, çalışma saatleri ve puan görünümü güncellendi.",
                alanlar: [
                  { anahtar: "ilce", deger: "Kadıköy" },
                  { anahtar: "adres", deger: "Caferağa Mah. Moda Cad. No:18 Kadıköy" },
                  { anahtar: "calismaSaatleri", deger: "10:00 - 20:00" },
                  { anahtar: "puanGoster", deger: false },
                ],
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const sonuc = await cozVixrexAsistanMesaji({
      metin: "Kadıköy Moda Caddesi 18 numaradayız, 10:00-20:00 açığız, yıldız puanı görünmesin",
      mevcutIl: "İstanbul",
      apiKey: "test-gemini-key",
      fetcher: sahteFetch,
    });

    expect(sonuc.outcome).toBe("handled");
    expect(sonuc.tumu).toEqual([
      { anahtar: "ilce", kolon: "district_name", deger: "Kadıköy" },
      { anahtar: "adres", kolon: "address", deger: "Caferağa Mah. Moda Cad. No:18 Kadıköy" },
      { anahtar: "calismaSaatleri", kolon: "working_hours", deger: "10:00 - 20:00" },
      { anahtar: "puanGoster", kolon: "show_storefront_rating", deger: false },
    ]);
  });

  it("POST /api/owner-assistant-nlu oturumsuz 401, kota sayacı arızasında fail-closed 503, kota aşımında 429 döner", async () => {
    mocks.verifyOwner.mockReturnValueOnce(null);
    const unauthRes = await ownerAssistantPost(
      new NextRequest("http://localhost/api/owner-assistant-nlu", {
        method: "POST",
        body: JSON.stringify({ slug: "ada-butik", metin: "Sabah 9 akşam 7 açığız" }),
      }),
    );
    expect(unauthRes.status).toBe(401);

    mocks.adminRpc.mockResolvedValueOnce({ data: null, error: { message: "db down" } });
    const failClosedRes = await ownerAssistantPost(
      new NextRequest("http://localhost/api/owner-assistant-nlu", {
        method: "POST",
        body: JSON.stringify({ slug: "ada-butik", metin: "Sabah 9 akşam 7 açığız" }),
      }),
    );
    expect(failClosedRes.status).toBe(503);
    expect(failClosedRes.headers.get("Retry-After")).toBe("60");

    mocks.adminRpc.mockResolvedValueOnce({
      data: [{ allowed: false, retry_after_seconds: 32 }],
      error: null,
    });
    const rateLimitedRes = await ownerAssistantPost(
      new NextRequest("http://localhost/api/owner-assistant-nlu", {
        method: "POST",
        body: JSON.stringify({ slug: "ada-butik", metin: "Sabah 9 akşam 7 açığız" }),
      }),
    );
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get("Retry-After")).toBe("32");
  });

  it("depo standardi gemini-4-hydrogen modelini kullanir, Türkçe büyük İ/I Kural 32 sırları ve GİB serisini maskeler", async () => {
    expect(geminiAsistanModeli()).toBe("gemini-4-hydrogen");

    expect(vixrexYasalVeyaYayinEngeliMi("SSS bölüm başlığı KVKK ve İade Bilgileri olsun")).toBe(false);
    expect(
      gorunmezAsistanMetniTemizle(
        "Kışlık deri botları ve aile boyu kahvaltı vitrinine eklendi.",
        "Yedek",
      ),
    ).toBe("Kışlık deri botları ve aile boyu kahvaltı vitrinine eklendi.");

    const adresSonuc = await handleVixrexNluMessage(
      "Adresimiz Caferağa Mah. Moda Cad. No:18, Kadıköy, İstanbul",
    );
    expect(
      vixrexSunucuNluGerekliMi(
        "Adresimiz Caferağa Mah. Moda Cad. No:18, Kadıköy, İstanbul",
        adresSonuc,
      ),
    ).toBe(false);

    const temizGirdi = asistanGirdisiniKural32Temizle(
      "WhatsApp 0532 123 45 67, VERGİ NO: 1234567890, TC KİMLİK NO: 12345678901, GIB2026000001234, TR33 0006 1005 1978 6457 8413 26, ALIŞ FİYATI: ₺1.450,50, FATURA TOPLAMI: 4.250,00 TL",
    );
    expect(temizGirdi).toContain("0532 123 45 67");
    expect(temizGirdi).not.toContain("1234567890");
    expect(temizGirdi).not.toContain("12345678901");
    expect(temizGirdi).not.toContain("GIB2026000001234");
    expect(temizGirdi).not.toContain("1978 6457");
    expect(temizGirdi).not.toContain("1.450,50");
    expect(temizGirdi).not.toContain("4.250,00");
  });
});
