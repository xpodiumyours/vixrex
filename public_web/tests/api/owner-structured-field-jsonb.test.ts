import { beforeEach, describe, expect, it, vi } from "vitest";
import { signOwnerSession } from "@/lib/ownerSession";

const mocks = vi.hoisted(() => ({
  cookie: vi.fn(),
  rpc: vi.fn(),
  admin: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookie })),
}));
vi.mock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: mocks.admin }));

import { POST } from "@/app/api/owner-structured-field/route";

const storeId = "22222222-2222-4222-8222-222222222222";
const slug = "olcum-vitrini";
const sessionToken = "cd".repeat(32);

function istek(govde: Record<string, unknown>) {
  return new Request("http://localhost/api/owner-structured-field", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(govde),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("OWNER_SESSION_SECRET", "owner-structured-field-test-secret-20261116");
  mocks.cookie.mockReturnValue({ value: signOwnerSession(storeId, slug, sessionToken) });
  mocks.admin.mockReturnValue({ rpc: mocks.rpc });
  mocks.rpc.mockResolvedValue({ data: { draft_version: 3 }, error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("/api/owner-structured-field JSONB yazımı", () => {
  it("galeri dizisini metne çevirmeden RPC'ye geçirir", async () => {
    const galeri = [{ id: "g1", imageUrl: "https://ornek.com/a.jpg", title: "Atölye" }];
    const yanit = await POST(
      istek({ slug, kolon: "gallery_items", deger: galeri }) as never
    );
    expect(yanit.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    const parametre = mocks.rpc.mock.calls[0][1] as Record<string, unknown>;
    expect(parametre.p_key).toBe("gallery_items");
    expect(Array.isArray(parametre.p_value)).toBe(true);
    expect(parametre.p_value).toEqual(galeri);
  });

  it("SSS dizisini metne çevirmeden RPC'ye geçirir", async () => {
    const sss = [{ id: "s1", question: "Soru?", answer: "Cevap." }];
    const yanit = await POST(
      istek({ slug, kolon: "faq_items", deger: sss }) as never
    );
    expect(yanit.status).toBe(200);
    const parametre = mocks.rpc.mock.calls[0][1] as Record<string, unknown>;
    expect(Array.isArray(parametre.p_value)).toBe(true);
    expect(parametre.p_value).toEqual(sss);
  });

  it("null değeri aynen geçirir", async () => {
    const yanit = await POST(
      istek({ slug, kolon: "gallery_items", deger: null }) as never
    );
    expect(yanit.status).toBe(200);
    const parametre = mocks.rpc.mock.calls[0][1] as Record<string, unknown>;
    expect(parametre.p_value).toBeNull();
  });

  it("izin dışı kolonu reddeder", async () => {
    const yanit = await POST(
      istek({ slug, kolon: "name", deger: ["x"] }) as never
    );
    expect(yanit.status).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("geçerli vitrin şablonunu ve ürün kartı boyutunu RPC'ye aynen geçirir", async () => {
    const sablonYanit = await POST(
      istek({ slug, kolon: "vitrin_template", deger: "3" }) as never
    );
    expect(sablonYanit.status).toBe(200);
    let parametre = mocks.rpc.mock.calls[0][1] as Record<string, unknown>;
    expect(parametre.p_key).toBe("vitrin_template");
    expect(parametre.p_value).toBe("3");

    mocks.rpc.mockClear();
    const boyutYanit = await POST(
      istek({ slug, kolon: "product_card_size", deger: "buyuk" }) as never
    );
    expect(boyutYanit.status).toBe(200);
    parametre = mocks.rpc.mock.calls[0][1] as Record<string, unknown>;
    expect(parametre.p_key).toBe("product_card_size");
    expect(parametre.p_value).toBe("buyuk");
  });

  it("geçersiz vitrin şablonu ve kart boyutunu 400 ile reddeder, RPC çağırmaz", async () => {
    for (const govde of [
      { kolon: "vitrin_template", deger: "6" },
      { kolon: "vitrin_template", deger: "0" },
      { kolon: "vitrin_template", deger: "abc" },
      { kolon: "vitrin_template", deger: 3 },
      { kolon: "vitrin_template", deger: null },
      { kolon: "product_card_size", deger: "orta" },
      { kolon: "product_card_size", deger: "BUYUK" },
      { kolon: "product_card_size", deger: 1 },
    ]) {
      const yanit = await POST(istek({ slug, ...govde }) as never);
      expect(yanit.status).toBe(400);
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("kolon canlıda yoksa UNKNOWN_FIELD sonrası section_visibility yedeğine mevcut alanları koruyarak yazar", async () => {
    let cagriSayisi = 0;
    mocks.rpc.mockImplementation(async (fonksiyon: string) => {
      cagriSayisi += 1;
      if (fonksiyon === "update_working_draft_field" && cagriSayisi === 1) {
        return { data: null, error: { code: "P0001", message: "UNKNOWN_FIELD" } };
      }
      if (fonksiyon === "get_working_draft_for_session") {
        return {
          data: {
            draft_data: {
              section_visibility: { hakkimizda: true, urunler: false },
            },
          },
          error: null,
        };
      }
      return { data: { draft_version: 4 }, error: null };
    });

    const yanit = await POST(
      istek({ slug, kolon: "vitrin_template", deger: "2" }) as never
    );

    expect(yanit.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledTimes(3);
    expect(mocks.rpc.mock.calls[1][0]).toBe("get_working_draft_for_session");
    expect(mocks.rpc.mock.calls[2][0]).toBe("update_working_draft_field");
    const yedekParametre = mocks.rpc.mock.calls[2][1] as Record<string, unknown>;
    expect(yedekParametre.p_key).toBe("section_visibility");
    expect(yedekParametre.p_value).toEqual({
      hakkimizda: true,
      urunler: false,
      __vitrin_template: "2",
    });
  });

  it("WORKING_DRAFT_NOT_FOUND dondugunde taslagi olusturup guncellemeyi yeniden dener", async () => {
    let guncellemeSayisi = 0;
    mocks.rpc.mockImplementation(async (fonksiyon: string) => {
      if (fonksiyon === "update_working_draft_field") {
        guncellemeSayisi += 1;
        if (guncellemeSayisi === 1) {
          return { data: null, error: { code: "P0001", message: "WORKING_DRAFT_NOT_FOUND" } };
        }
        return { data: { draft_version: 5 }, error: null };
      }
      if (fonksiyon === "get_working_draft_for_session") {
        return { data: { draft_data: {} }, error: null };
      }
      return { data: null, error: null };
    });

    const yanit = await POST(
      istek({ slug, kolon: "faq_items", deger: [{ id: "s1", question: "S?", answer: "C." }] }) as never
    );

    expect(yanit.status).toBe(200);
    expect(mocks.rpc.mock.calls[0][0]).toBe("update_working_draft_field");
    expect(mocks.rpc.mock.calls[1][0]).toBe("get_working_draft_for_session");
    expect(mocks.rpc.mock.calls[2][0]).toBe("update_working_draft_field");
    expect(mocks.rpc).toHaveBeenCalledTimes(3);
    const yenidenParametre = mocks.rpc.mock.calls[2][1] as Record<string, unknown>;
    expect(yenidenParametre.p_key).toBe("faq_items");
  });
});
