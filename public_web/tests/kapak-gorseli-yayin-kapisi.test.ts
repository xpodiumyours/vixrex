import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieGet: vi.fn(),
  verifyOwnerSession: vi.fn(),
  renewOwnerSession: vi.fn(),
  rpc: vi.fn(),
  adminFrom: vi.fn(),
  adminRpc: vi.fn(),
  profileViewProps: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: mocks.cookieGet,
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  permanentRedirect: vi.fn(),
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    from: mocks.adminFrom,
    rpc: mocks.rpc,
  })),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: mocks.adminFrom,
    rpc: mocks.rpc,
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
  },
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: mocks.adminFrom,
    rpc: mocks.adminRpc,
  })),
}));

vi.mock("@/lib/ownerSession", () => ({
  OWNER_SESSION_COOKIE: "vixrex_owner_session",
  verifyOwnerSession: mocks.verifyOwnerSession,
  signOwnerSession: vi.fn(() => "signed-owner"),
  signGuestDeviceBinding: vi.fn(() => "signed-guest"),
}));

vi.mock("@/lib/guestDeviceSession", () => ({
  renewOwnerSessionFromGuestDevice: mocks.renewOwnerSession,
  setOwnerSessionCookie: vi.fn(),
  setGuestDeviceCookie: vi.fn(),
}));

vi.mock("@/lib/assistantConversationServer", () => ({
  loadAssistantMessagesForStore: vi.fn(async () => ({ conversationId: null, messages: [] })),
  loadOwnerFlowStateForStore: vi.fn(async () => null),
}));

vi.mock("@/app/v/[slug]/VitrinProfileView", () => ({
  default: (props: Record<string, unknown>) => {
    mocks.profileViewProps(props);
    return null;
  },
}));

vi.mock("@/app/v/[slug]/OwnerWorkspaceShell", () => ({
  default: () => null,
}));

vi.mock("@/components/VitrinCartDock", () => ({
  default: () => null,
}));

import { FIELD_BY_KEY, VITRIN_FIELDS } from "@/lib/vitrinFieldSchema";
import { validateField } from "@/lib/vitrinFieldValidation";
import { hazirlikRaporu, rehberSirasi } from "@/lib/vitrinReadiness";
import { FieldInputArea } from "@/app/v/[slug]/components/FieldInputArea";
import OwnerAssistantPanel from "@/app/v/[slug]/OwnerAssistantPanel";
import { POST as ownerPublishPost } from "@/app/api/owner-publish/route";
import StorePage, { generateMetadata } from "@/app/v/[slug]/page";

function collectElements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(collectElements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...collectElements(node.props.children as ReactNode)];
}

describe("kapak görseli yayın kapısı ve ortak şema davranışı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rehberSirasi boş taslakta 6 zorunlu alanı kapakGorseli dahil döner ve kategoriyi zorunlu tutmaz", () => {
    const sirali = rehberSirasi({});
    expect(sirali.map((alan) => alan.anahtar)).toEqual([
      "isletmeAdi",
      "kapakGorseli",
      "whatsapp",
      "il",
      "ilce",
      "adres",
    ]);
    expect(FIELD_BY_KEY.get("kategori")?.zorunlu).toBeUndefined();
    expect(FIELD_BY_KEY.get("kapakGorseli")?.zorunlu).toBe(true);
    expect(FIELD_BY_KEY.get("kapakGorseli")?.kalite).toBeUndefined();
  });

  it("hazirlikRaporu kategorisiz vitrinde 6 zorunlu alan doluyken temelTamam=true, kapak boşken kapakGorseli temel eksik döner", () => {
    const tamZorunluTaslak = {
      name: "Aksakal Ticaret",
      shelf_image_url: "https://cdn.vixrex.com/c.jpg",
      whatsapp: "905551112233",
      province_name: "İstanbul",
      district_name: "Ümraniye",
      address: "Alemdağ Caddesi No:12",
    };

    for (const kategoriDegeri of [null, "", "diger", "Diğer"]) {
      const rapor = hazirlikRaporu({
        ...tamZorunluTaslak,
        kategori: kategoriDegeri,
      });
      expect(rapor.temelTamam).toBe(true);
      expect(rapor.eksikler.filter((eksik) => eksik.onem === "temel")).toEqual([]);
    }

    for (const bosKapak of ["", "   ", null]) {
      const kapaksizRapor = hazirlikRaporu({
        ...tamZorunluTaslak,
        shelf_image_url: bosKapak,
      });
      expect(kapaksizRapor.temelTamam).toBe(false);
      expect(kapaksizRapor.eksikler[0]?.anahtar).toBe("kapakGorseli");
      expect(kapaksizRapor.eksikler[0]?.onem).toBe("temel");
    }
  });

  it("validateField kapakGorseli negatif uçlarını reddeder, geçerli https kapak ve boş kategoriyi kabul eder", () => {
    for (const gecersiz of [
      "",
      "   ",
      null,
      "merhaba",
      "javascript:alert(1)",
      "data:image/png;base64,iVBORw0KGgo=",
      "https://",
      "https:///",
      "https:///kapak.jpg",
      "https://?a",
      "https://#a",
    ]) {
      const sonuc = validateField("kapakGorseli", gecersiz);
      expect(sonuc.ok).toBe(false);
    }

    const gecerliKapak = validateField(
      "kapakGorseli",
      "https://cdn.vixrex.com/kapak.webp",
    );
    expect(gecerliKapak.ok).toBe(true);
    if (gecerliKapak.ok) {
      expect(gecerliKapak.deger).toBe("https://cdn.vixrex.com/kapak.webp");
    }

    const bosKategori = validateField("kategori", "");
    expect(bosKategori.ok).toBe(true);
    if (bosKategori.ok) {
      expect(bosKategori.deger).toBeNull();
    }

    const nullKategori = validateField("kategori", null);
    expect(nullKategori.ok).toBe(true);
    if (nullKategori.ok) {
      expect(nullKategori.deger).toBeNull();
    }

    expect(validateField("kategori", "diger").ok).toBe(false);

    const gecerliKategori = validateField("kategori", "Giyim");
    expect(gecerliKategori.ok).toBe(true);
    if (gecerliKategori.ok) {
      expect(gecerliKategori.deger).toBe("Giyim");
    }
  });

  it("POST /api/owner-publish STORE_COVER_IMAGE_REQUIRED hatasını HTTP 422 ve anlaşılır Türkçe mesaja çevirir", async () => {
    mocks.cookieGet.mockReturnValue({ value: "signed-cookie" });
    mocks.verifyOwnerSession.mockReturnValue({
      storeId: "11111111-1111-4111-8111-111111111111",
      slug: "aksakal-ticaret",
      sessionToken: "a".repeat(64),
    });
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { message: "STORE_COVER_IMAGE_REQUIRED" },
    });

    const req = new NextRequest("http://localhost:3000/api/owner-publish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: "aksakal-ticaret" }),
    });

    const res = await ownerPublishPost(req);
    const body = (await res.json()) as { hata?: string };

    expect(res.status).toBe(422);
    expect(body.hata).toBe("Yayınlamak için vitrine bir kapak görseli ekle.");
  });

  it("FieldInputArea kapakGorseli seçiliyken yayınlanmamış mağazada da gerçek fotoğraf yüklemesi ve hazır görselleri gösterir", () => {
    const gorselYukle = vi.fn(async () => {});
    const hazirGorselleriAc = vi.fn(async () => {});
    const baseProps = {
      compact: true,
      isPublished: false,
      seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
      giris: "",
      girisRef: { current: null },
      kaydediliyor: false,
      geriAliniyor: false,
      hazirGorseller: [],
      hazirYukleniyor: false,
      setGiris: vi.fn(),
      gorselYukle,
      hazirGorselleriAc,
      hazirGorselSec: vi.fn(async () => {}),
      gonder: vi.fn(async () => {}),
      alanAtla: vi.fn(async () => {}),
      canliyaDondur: vi.fn(async () => {}),
      trailing: createElement("span", { "data-testid": "ek-eleman" }, "Ek"),
    };

    const html = renderToStaticMarkup(createElement(FieldInputArea, baseProps));
    expect(html).not.toContain("Mesajını yaz…");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain('aria-label="Gönder"');
    expect(html).toContain("📷 Cihazından Fotoğraf Yükle");
    expect(html).toContain("Hazır görsellerden seç");
    expect(html).toContain('data-testid="ek-eleman"');

    const yukleniyorHtml = renderToStaticMarkup(
      createElement(FieldInputArea, { ...baseProps, kaydediliyor: true }),
    );
    expect(yukleniyorHtml).toContain("Görsel yükleniyor…");

    const tree = FieldInputArea(baseProps);
    const fileInput = collectElements(tree).find(
      (el) => el.type === "input" && el.props.type === "file",
    );
    expect(fileInput).toBeDefined();
    expect(fileInput!.props.accept).toBe("image/jpeg,image/png,image/webp");

    const sahteDosya = new File(["kapak"], "kapak.webp", { type: "image/webp" });
    const sahteTarget = { files: [sahteDosya], value: "C:\\fakepath\\kapak.webp" };
    (fileInput!.props.onChange as (e: { target: typeof sahteTarget }) => void)({
      target: sahteTarget,
    });
    expect(sahteTarget.value).toBe("");
    expect(gorselYukle).toHaveBeenCalledWith(sahteDosya);
  });

  it("StorePage heroImage için logo_url yedeklemesini kaldırırken metadata ve JSON-LD yedeklemesini korur", async () => {
    mocks.cookieGet.mockReturnValue(undefined);
    mocks.verifyOwnerSession.mockReturnValue(null);
    mocks.renewOwnerSession.mockResolvedValue(null);

    const storeRow = {
      id: "22222222-2222-4222-8222-222222222222",
      slug: "aksakal-butik",
      name: "Aksakal Butik",
      is_published: true,
      is_demo: false,
      shelf_image_url: null,
      logo_url: "https://cdn.vixrex.com/logo.png",
      whatsapp: "905551112233",
      address: "Alemdağ Cad. No:12",
      province_name: "İstanbul",
      district_name: "Ümraniye",
    };

    mocks.adminFrom.mockImplementation((tablo: string) => {
      if (tablo === "stores") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: storeRow, error: null }),
              }),
            }),
          }),
        };
      }
      const bosSorgu = {
        eq: () => bosSorgu,
        order: () => bosSorgu,
        limit: () => bosSorgu,
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
        then: (
          onfulfilled?: ((value: { data: never[]; error: null }) => unknown) | null,
          onrejected?: ((reason: unknown) => unknown) | null,
        ) => Promise.resolve({ data: [] as never[], error: null }).then(onfulfilled, onrejected),
      };
      return {
        select: () => bosSorgu,
      };
    });

    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "aksakal-butik" }),
      searchParams: Promise.resolve({}),
    });
    expect(metadata.openGraph?.images).toEqual([
      { url: "https://cdn.vixrex.com/logo.png" },
    ]);

    const sayfaAgaci = await StorePage({
      params: Promise.resolve({ slug: "aksakal-butik" }),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(sayfaAgaci);
    expect(mocks.profileViewProps).toHaveBeenCalledTimes(1);
    expect(mocks.profileViewProps.mock.calls[0]?.[0]?.heroImage).toBe("");
    expect(html).toContain('"image":"https://cdn.vixrex.com/logo.png"');
  });

  it("shared/vitrin_alanlari.json üreteç çıktısıyla birebir eşleşir", () => {
    const beklenen = {
      _uretim: "tool/sema_disa_aktar.ts — ELLE DÜZENLEME",
      _kaynak: "public_web/src/lib/vitrinFieldSchema.ts",
      alanlar: VITRIN_FIELDS.map((a) => ({
        anahtar: a.anahtar,
        tip: a.tip,
        etiket: a.etiket,
        kolon: a.kolon,
        bolum: a.bolum,
        zorunlu: a.zorunlu ?? false,
        kalite: a.kalite ?? false,
        minUzunluk: a.minUzunluk ?? null,
        maxUzunluk: a.maxUzunluk ?? null,
        min: a.min ?? null,
        max: a.max ?? null,
        secenekler: a.secenekler ?? null,
        ipucu: a.ipucu ?? null,
        dogrulama: a.dogrulama ?? null,
        bosDegerler: a.bosDegerler ?? null,
      })),
    };
    const diskJson = JSON.parse(
      readFileSync(resolve(__dirname, "../../shared/vitrin_alanlari.json"), "utf8"),
    );
    expect(diskJson).toEqual(beklenen);
  });

  it("OwnerAssistantPanel karşılama handoff ile yayınlanmamış taslağa gelindiğinde mobil peek tezgâhını otomatik açar, yayınlı vitrinde kapalı kalır", () => {
    const handoff = {
      version: 1 as const,
      completed_steps: ["name", "whatsapp", "location", "legal"] as Array<
        "name" | "whatsapp" | "location" | "legal"
      >,
      next_step: "done" as const,
      messages: [{ role: "assistant" as const, text: "Vitrinin taslak olarak kuruldu." }],
    };

    const taslakHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "aksakal-butik",
        draftData: {
          name: "Aksakal Butik",
          whatsapp: "905551112233",
          province_name: "İstanbul",
          district_name: "Ümraniye",
          address: "Alemdağ Cad. No:12",
        },
        assistantHandoff: handoff,
        isPublished: false,
        faturaKurulumModu: false,
      }),
    );
    expect(taslakHtml).toContain("vixrex-owner-assistant-shell");
    expect(taslakHtml).toContain('data-vixrex-mobile-peek="true"');

    const yayinliHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "aksakal-butik",
        draftData: {
          name: "Aksakal Butik",
          shelf_image_url: "https://cdn.vixrex.com/kapak.jpg",
          whatsapp: "905551112233",
          province_name: "İstanbul",
          district_name: "Ümraniye",
          address: "Alemdağ Cad. No:12",
        },
        assistantHandoff: handoff,
        isPublished: true,
        faturaKurulumModu: false,
      }),
    );
    expect(yayinliHtml).not.toContain("vixrex-owner-assistant-shell");
  });
});
