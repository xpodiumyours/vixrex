import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const reactHarness = vi.hoisted(() => ({
  mode: "passthrough" as "passthrough" | "state-override" | "manual",
  index: 0,
  values: {} as Record<number, unknown>,
  setters: {} as Record<number, ReturnType<typeof vi.fn>>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState(initial: unknown) {
      if (reactHarness.mode === "passthrough") {
        return actual.useState(initial);
      }
      const idx = reactHarness.index++;
      const val = Object.hasOwn(reactHarness.values, idx)
        ? reactHarness.values[idx]
        : typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      if (reactHarness.mode === "state-override") {
        return actual.useState(val);
      }
      const setter = vi.fn((next: unknown) => {
        reactHarness.values[idx] =
          typeof next === "function"
            ? (next as (prev: unknown) => unknown)(reactHarness.values[idx] ?? val)
            : next;
      });
      reactHarness.setters[idx] = setter;
      return [val, setter];
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    rpc: vi.fn(async () => ({ data: null, error: null })),
  },
}));

import { hazirlikRaporu, rehberSirasi, sonrakiRehberAlan } from "@/lib/vitrinReadiness";
import { FIELD_BY_KEY } from "@/lib/vitrinFieldSchema";
import { PublishBar } from "@/app/v/[slug]/components/PublishBar";
import { FieldInputArea } from "@/app/v/[slug]/components/FieldInputArea";
import { StepCard } from "@/app/v/[slug]/components/StepCard";
import OwnerAssistantPanel from "@/app/v/[slug]/OwnerAssistantPanel";

function resetHarness(
  mode: "passthrough" | "state-override" | "manual",
  values: Record<number, unknown> = {},
) {
  reactHarness.mode = mode;
  reactHarness.index = 0;
  reactHarness.values = { ...values };
  reactHarness.setters = {};
}

function collectElements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(collectElements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...collectElements(node.props.children as ReactNode)];
}

describe("mobil sahiplik bölünmüş tezgâh davranışı", () => {
  it("rehberSirasi boş taslakta zorunlu alanları doğal insan sırasıyla döner", () => {
    const sirali = rehberSirasi({});
    expect(sirali.map((a) => a.anahtar)).toEqual([
      "isletmeAdi",
      "kapakGorseli",
      "whatsapp",
      "il",
      "ilce",
      "adres",
    ]);

    const sonraki = sonrakiRehberAlan(
      {
        name: "Aksakal Ticaret",
        shelf_image_url: "https://cdn.vixrex.com/kapak.jpg",
        whatsapp: "05551112233",
        province_name: "İstanbul",
      },
      "il",
      new Set(),
    );
    expect(sonraki?.anahtar).toBe("ilce");

    const rapor = hazirlikRaporu({
      name: "Aksakal",
      shelf_image_url: "https://cdn.vixrex.com/kapak.jpg",
      whatsapp: "905551112233",
    });
    expect(rapor.sonrakiAdim?.startsWith("İl eksik")).toBe(true);
  });

  it("PublishBar disOnayAcik=true iken kırpılmayan yerleşik kart çizer ve taslakta Değişiklikleri bırak gizler", () => {
    resetHarness("passthrough");
    const baseProps = {
      yayinlaniyor: false,
      silmeOnayi: false,
      yayinla: vi.fn(async () => {}),
      silmeOnayla: vi.fn(),
      sil: vi.fn(async () => {}),
      setSilmeOnayi: vi.fn(),
      temelTamam: true,
      eksikTemelSayisi: 0,
      kiralikVitrinMi: false,
      premiumAktifMi: false,
      yasalOnayli: false,
      onayVeriliyor: false,
      onayVer: vi.fn(async () => true),
      disOnayAcik: true,
    };

    const taslakHtml = renderToStaticMarkup(
      createElement(PublishBar, { ...baseProps, isPublished: false }),
    );
    expect(taslakHtml).toContain('data-vixrex-legal-card="true"');
    expect(taslakHtml).toContain("basis-full w-full");
    expect(taslakHtml).toContain("Onayla ve Yayınla");
    expect(taslakHtml).not.toContain("absolute right-0 top-9");
    expect(taslakHtml).not.toContain("Değişiklikleri bırak");

    const yayinliHtml = renderToStaticMarkup(
      createElement(PublishBar, { ...baseProps, isPublished: true }),
    );
    expect(yayinliHtml).toContain("Değişiklikleri bırak");
  });

  it("PublishBar Yayınla tıklaması onDisOnayDegisti(true) çağırır ve disOnayAcik=false lokal onayAcik=true olsa bile kartı kapatır", () => {
    const onDisOnayDegisti = vi.fn();
    const baseProps = {
      yayinlaniyor: false,
      silmeOnayi: false,
      yayinla: vi.fn(async () => {}),
      silmeOnayla: vi.fn(),
      sil: vi.fn(async () => {}),
      setSilmeOnayi: vi.fn(),
      temelTamam: true,
      eksikTemelSayisi: 0,
      kiralikVitrinMi: false,
      premiumAktifMi: false,
      yasalOnayli: false,
      onayVeriliyor: false,
      onayVer: vi.fn(async () => true),
      onDisOnayDegisti,
    };

    resetHarness("manual", { 4: false });
    const closedTree = PublishBar({ ...baseProps, disOnayAcik: false });
    const publishBtn = collectElements(closedTree).find(
      (el) => el.type === "button" && el.props["aria-label"] === "Yayınla — önce yasal onay gerekiyor",
    );
    expect(publishBtn).toBeDefined();
    (publishBtn!.props.onClick as () => void)();
    expect(onDisOnayDegisti).toHaveBeenCalledWith(true);
    expect(reactHarness.setters[4]).toHaveBeenCalledWith(true);

    resetHarness("state-override", { 4: true });
    const dismissedHtml = renderToStaticMarkup(
      createElement(PublishBar, { ...baseProps, disOnayAcik: false }),
    );
    expect(dismissedHtml).not.toContain('data-vixrex-legal-card="true"');
    expect(dismissedHtml).not.toContain("Onayla ve Yayınla");
  });

  it("FieldInputArea taslakta Canlı hâline döndür ve mükerrer Kaydet gizler, konumda birincil GPS butonu çizer", () => {
    resetHarness("passthrough");
    const baseProps = {
      giris: "",
      girisRef: { current: null },
      kaydediliyor: false,
      geriAliniyor: false,
      hazirGorseller: [],
      hazirYukleniyor: false,
      setGiris: vi.fn(),
      gorselYukle: vi.fn(async () => {}),
      hazirGorselleriAc: vi.fn(async () => {}),
      hazirGorselSec: vi.fn(async () => {}),
      gonder: vi.fn(async () => {}),
      alanAtla: vi.fn(async () => {}),
      canliyaDondur: vi.fn(async () => {}),
      onGpsKonumAl: vi.fn(),
    };

    const taslakIlHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseProps,
        isPublished: false,
        seciliAlan: FIELD_BY_KEY.get("il") ?? null,
      }),
    );
    expect(taslakIlHtml).not.toContain("Canlı hâline döndür");
    expect(taslakIlHtml).not.toContain("Kaydet ✓");
    expect(taslakIlHtml).not.toContain("Vazgeç");
    expect(taslakIlHtml).toContain("bg-[#147DFF]");
    expect(taslakIlHtml).toContain("GPS ile konumumu al (İl · İlçe · Adres Tek Tık)");

    const yayinliAdHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseProps,
        isPublished: true,
        seciliAlan: FIELD_BY_KEY.get("isletmeAdi") ?? null,
      }),
    );
    expect(yayinliAdHtml).toContain("Canlı hâline döndür");
    expect(yayinliAdHtml).not.toContain("Kaydet ✓");
    expect(yayinliAdHtml).not.toContain("GPS ile konumumu al");
  });

  it("FieldInputArea uzunMetin alanında rows=2 ve 0/200 sayaç çizer, file onChange sonrası value sıfırlar ve StepCard başlığı çiftlemez", () => {
    resetHarness("passthrough");
    const gorselYukle = vi.fn(async () => {});
    const baseProps = {
      giris: "",
      girisRef: { current: null },
      kaydediliyor: false,
      geriAliniyor: false,
      hazirGorseller: [],
      hazirYukleniyor: false,
      setGiris: vi.fn(),
      gorselYukle,
      hazirGorselleriAc: vi.fn(async () => {}),
      hazirGorselSec: vi.fn(async () => {}),
      gonder: vi.fn(async () => {}),
      alanAtla: vi.fn(async () => {}),
      canliyaDondur: vi.fn(async () => {}),
    };

    const adresHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseProps,
        seciliAlan: FIELD_BY_KEY.get("adres") ?? null,
      }),
    );
    expect(adresHtml).toContain('rows="2"');
    expect(adresHtml).toContain("0/200");

    const logoTree = FieldInputArea({
      ...baseProps,
      seciliAlan: FIELD_BY_KEY.get("logo") ?? null,
    });
    const fileInput = collectElements(logoTree).find(
      (el) => el.type === "input" && el.props.type === "file",
    );
    expect(fileInput).toBeDefined();
    expect(fileInput!.props.accept).toBe("image/jpeg,image/png,image/webp");
    const fakeFile = new File(["img"], "vitrin.png", { type: "image/png" });
    const fakeTarget = { files: [fakeFile], value: "C:\\fakepath\\vitrin.png" };
    (fileInput!.props.onChange as (e: { target: typeof fakeTarget }) => void)({
      target: fakeTarget,
    });
    expect(fakeTarget.value).toBe("");
    expect(gorselYukle).toHaveBeenCalledWith(fakeFile);

    const stepCardHtml = renderToStaticMarkup(
      createElement(StepCard, {
        ...baseProps,
        seciliAlan: FIELD_BY_KEY.get("adres") ?? null,
      }),
    );
    expect(stepCardHtml.split("Açık Adres")).toHaveLength(2);
  });

  it("OwnerAssistantPanel hesapBagliDegil durumunda kurulumda rozet, yayın sonrası kart gösterir", () => {
    resetHarness("passthrough");
    const kurulumHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "taslak-vitrin",
        draftData: {},
        isPublished: false,
        hesapBagliDegil: true,
        yeniYayinlandi: false,
        faturaKurulumModu: true,
        productCount: 10,
        taslakUrunSayisi: 10,
      }),
    );
    expect(kurulumHtml).toContain("Hesaba Kaydet");
    expect(kurulumHtml).not.toContain("Google ile bağla");

    const yayinSonrasiHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "yayinli-vitrin",
        draftData: {
          name: "Aksakal",
          kategori: "Giyim & Moda",
          whatsapp: "05551112233",
          province_name: "İstanbul",
          district_name: "Kadıköy",
          address: "Moda Cd. No:5",
        },
        isPublished: true,
        hesapBagliDegil: true,
        yeniYayinlandi: true,
        taslakUrunSayisi: 3,
      }),
    );
    expect(yayinSonrasiHtml).toContain("Hesaba Kaydet");
    expect(yayinSonrasiHtml).toContain("Google ile bağla");
    expect(yayinSonrasiHtml).toContain("Vitrinin yayında! Telefonunu değiştirirsen kaybetmemek için Google hesabına bağla.");
  });

  it("OwnerAssistantPanel ilk açılışta 2 mesajda gizlemez, 3 ve 5 mesajda önceki mesajlar tetikleyicisini tutarlı çizer", () => {
    resetHarness("passthrough");
    const ikiMesajHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "taslak-vitrin",
        draftData: {},
        isPublished: false,
        faturaKurulumModu: true,
        productCount: 10,
      }),
    );
    expect(ikiMesajHtml).toContain('data-vixrex-mobile-peek="true"');
    expect(ikiMesajHtml).toContain("10 ürün kartın vitrininde hazır!");
    expect(ikiMesajHtml).not.toContain("Önceki mesajları gör");

    const ucMesajHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "taslak-vitrin",
        draftData: {},
        isPublished: false,
        faturaKurulumModu: true,
        productCount: 10,
        initialDbMessages: [
          { role: "assistant", message_text: "İlk mesaj" },
          { role: "user", message_text: "İkinci mesaj" },
          { role: "assistant", message_text: "Üçüncü mesaj" },
        ],
      }),
    );
    expect(ucMesajHtml).toContain("Önceki mesajları gör (2) ↑");
    expect(ucMesajHtml).toContain("Üçüncü mesaj");
    expect(ucMesajHtml).not.toContain("İlk mesaj");

    const besMesaj = [
      { role: "assistant", message_text: "Birinci eski mesaj" },
      { role: "user", message_text: "İkinci eski mesaj" },
      { role: "assistant", message_text: "Üçüncü eski mesaj" },
      { role: "user", message_text: "Dördüncü eski mesaj" },
      { role: "assistant", message_text: "Beşinci güncel mesaj" },
    ];

    const peekHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "taslak-vitrin",
        draftData: {},
        isPublished: false,
        faturaKurulumModu: true,
        productCount: 10,
        initialDbMessages: besMesaj,
      }),
    );
    expect(peekHtml).toContain('data-vixrex-mobile-peek="true"');
    expect(peekHtml).toContain("Önceki mesajları gör (4) ↑");
    expect(peekHtml).toContain("Beşinci güncel mesaj");
    expect(peekHtml).not.toContain("Birinci eski mesaj");
    expect(peekHtml).not.toContain("Dördüncü eski mesaj");
  });
});
