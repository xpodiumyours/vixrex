import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const reactHarness = vi.hoisted(() => ({
  mode: "passthrough" as "passthrough" | "state-override" | "manual",
  index: 0,
  values: {} as Record<number, unknown>,
  setters: {} as Record<number, ReturnType<typeof vi.fn>>,
  refIndex: 0,
  refs: {} as Record<number, { current: unknown }>,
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
    useRef(initial: unknown) {
      if (reactHarness.mode !== "manual") return actual.useRef(initial);
      const idx = reactHarness.refIndex++;
      if (!Object.hasOwn(reactHarness.refs, idx)) {
        reactHarness.refs[idx] = { current: initial };
      }
      return reactHarness.refs[idx];
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T) {
      if (reactHarness.mode !== "manual") return actual.useCallback(fn, []);
      return fn;
    },
    useEffect(effect: () => void | (() => void)) {
      if (reactHarness.mode !== "manual") return actual.useEffect(effect, []);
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

import OwnerAssistantPanel, {
  hesaplaMobilAsistanPeekDurumu,
} from "@/app/v/[slug]/OwnerAssistantPanel";
import { alanSecimiPaneliAcarMi } from "@/app/v/[slug]/asistanYuzeyi";
import { FieldInputArea } from "@/app/v/[slug]/components/FieldInputArea";
import { GoogleOlcumKarti } from "@/app/v/[slug]/components/GoogleOlcumKarti";
import { SpotlightGuide } from "@/app/v/[slug]/components/SpotlightGuide";
import { useFieldSelection } from "@/app/v/[slug]/hooks/useFieldSelection";
import { vitrindeAnlikMetinYansit } from "@/app/v/[slug]/hooks/useOwnerActions";
import { FIELD_BY_KEY } from "@/lib/vitrinFieldSchema";

function resetHarness(
  mode: "passthrough" | "state-override" | "manual",
  values: Record<number, unknown> = {},
) {
  reactHarness.mode = mode;
  reactHarness.index = 0;
  reactHarness.values = { ...values };
  reactHarness.setters = {};
  reactHarness.refIndex = 0;
  reactHarness.refs = {};
}

const girisTemelProps = {
  compact: true,
  isPublished: true,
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
  onHaritaAc: vi.fn(),
};

const olcumOrnegi = {
  kaynak: "Google İşletme Profili",
  gun: 7,
  aramaGoruntuleme: 80,
  haritaGoruntuleme: 120,
  vitrinGoruntuleme: 200,
  urunGoruntuleme: 27,
  telefon: 9,
  yolTarifi: 20,
};

const dikdortgenOrnegi = { top: 180, left: 24, width: 220, height: 44 };
const gorunumOrnegi = { w: 390, h: 844, ust: 0 };

describe("mobil asistan kurumsal akış", () => {
  it("vitrindeki alana dokununca mobil çekmece açılır", () => {
    expect(alanSecimiPaneliAcarMi()).toBe(true);
  });

  it("yasal onay kartı açıkken mobilPeekModu kapanır ama mobilKompaktOdak korunur", () => {
    const sonuc = hesaplaMobilAsistanPeekDurumu({
      masaustu: false,
      genisEkran: false,
      mobilTamAcik: false,
      haritaAcik: false,
      disOnayAcik: true,
      seciliAlanTipi: "metin",
      hazirYukleniyor: false,
      hazirGorselSayisi: 0,
    });

    expect(sonuc).toEqual({
      gorselGaleriAcik: false,
      mobilKompaktOdak: true,
      mobilPeekModu: false,
    });
  });

  it("FieldInputArea harita açıkken kapat, kapalıyken tüm alanlar düğmesini çizer", () => {
    const kapaliHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...girisTemelProps,
        seciliAlan: FIELD_BY_KEY.get("isletmeAdi") ?? null,
        haritaAcik: false,
      }),
    );
    expect(kapaliHtml).toContain("☰ Tüm alanlar");
    expect(kapaliHtml).not.toContain("✕ Alanları kapat");

    const acikHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...girisTemelProps,
        seciliAlan: FIELD_BY_KEY.get("isletmeAdi") ?? null,
        haritaAcik: true,
      }),
    );
    expect(acikHtml).toContain("✕ Alanları kapat");
    expect(acikHtml).not.toContain("☰ Tüm alanlar");
  });

  it("Google ölçüm kartı açılır kutusunu sol kenardan hizalar", () => {
    resetHarness("state-override", { 0: olcumOrnegi, 1: true });
    const html = renderToStaticMarkup(createElement(GoogleOlcumKarti));

    expect(html).toContain(
      "absolute left-0 top-9 z-40 w-64 max-w-[calc(100vw-2.5rem)]",
    );
    expect(html).not.toContain("absolute right-0 top-9 z-40 w-64");
  });

  it("SpotlightGuide onayModu zümrüt çerçeve ve canlı rozet çizer", () => {
    resetHarness("state-override", {
      0: dikdortgenOrnegi,
      1: gorunumOrnegi,
    });
    const onayliHtml = renderToStaticMarkup(
      createElement(SpotlightGuide, {
        seciliAlan: FIELD_BY_KEY.get("adres") ?? null,
        geriAliniyor: false,
        canliyaDondur: vi.fn(async () => {}),
        onKapat: vi.fn(),
        onayModu: true,
      }),
    );
    expect(onayliHtml).toContain("✓ Vitrine anlık işlendi");
    expect(onayliHtml).toContain('data-vixrex-live-applied="true"');
    expect(onayliHtml).toContain("ring-[#10B981]");
    expect(onayliHtml).not.toContain("ring-blue-400/70");

    resetHarness("state-override", {
      0: dikdortgenOrnegi,
      1: gorunumOrnegi,
    });
    const normalHtml = renderToStaticMarkup(
      createElement(SpotlightGuide, {
        seciliAlan: FIELD_BY_KEY.get("adres") ?? null,
        geriAliniyor: false,
        canliyaDondur: vi.fn(async () => {}),
        onKapat: vi.fn(),
      }),
    );
    expect(normalHtml).toContain("ring-blue-400/70");
    expect(normalHtml).not.toContain("✓ Vitrine anlık işlendi");
    expect(normalHtml).not.toContain('data-vixrex-live-applied="true"');
  });

  it("kayıt onayı 1800ms sürer, süre dolunca sıradaki alana geçer ve elle seçim bekleyen geçişi iptal eder", () => {
    vi.useFakeTimers();
    const kure = globalThis as unknown as Record<string, unknown>;
    const oncekiWindow = kure.window;
    const oncekiDocument = kure.document;
    kure.window = {
      innerWidth: 390,
      innerHeight: 844,
      scrollY: 0,
      scrollTo: vi.fn(),
    };
    kure.document = {
      querySelector: vi.fn(() => null),
      body: { classList: { contains: () => false, toggle: vi.fn(), remove: vi.fn() } },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    try {
      const taslak = { name: "Aksakal" };
      resetHarness("manual");
      const hook = useFieldSelection({
        yerelTaslak: taslak,
        atlanmisAlanlar: new Set(),
        mesajEkle: vi.fn(),
      });
      hook.kayitOnayiniGoster("isletmeAdi");
      expect(reactHarness.setters[3]).toHaveBeenCalledWith("isletmeAdi");
      hook.alanaGecVeyaBitir("isletmeAdi", taslak);
      expect(reactHarness.setters[0]).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1799);
      expect(reactHarness.setters[0]).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(reactHarness.setters[0]).toHaveBeenCalledWith(FIELD_BY_KEY.get("kapakGorseli"));

      resetHarness("manual");
      const hook2 = useFieldSelection({
        yerelTaslak: taslak,
        atlanmisAlanlar: new Set(),
        mesajEkle: vi.fn(),
      });
      hook2.kayitOnayiniGoster("isletmeAdi");
      hook2.alanaGecVeyaBitir("isletmeAdi", taslak);
      hook2.alanSec("kisaTanitim");
      vi.advanceTimersByTime(1800);
      expect(reactHarness.setters[0]).toHaveBeenCalledWith(FIELD_BY_KEY.get("kisaTanitim"));
      expect(reactHarness.setters[0]).not.toHaveBeenCalledWith(FIELD_BY_KEY.get("kapakGorseli"));
    } finally {
      if (oncekiWindow === undefined) delete kure.window;
      else kure.window = oncekiWindow;
      if (oncekiDocument === undefined) delete kure.document;
      else kure.document = oncekiDocument;
      vi.useRealTimers();
    }
  });

  it("vitrindeAnlikMetinYansit düz metni günceller, etkileşimli alt öğeyi korur ve tanımsız alana dokunmaz", () => {
    const kure = globalThis as unknown as Record<string, unknown>;
    const oncekiWindow = kure.window;
    const oncekiDocument = kure.document;
    const kaydir = vi.fn();
    const duzOge = {
      querySelector: vi.fn(() => null),
      childNodes: [{ nodeType: 3 }, { nodeType: 3 }],
      textContent: "Eski adres",
      getBoundingClientRect: () => ({ top: 220 }),
    };
    let aktifOge: Record<string, unknown> = duzOge;
    const sorgu = vi.fn(() => aktifOge);
    kure.window = { scrollY: 40, scrollTo: kaydir };
    kure.document = { querySelector: sorgu };

    try {
      expect(vitrindeAnlikMetinYansit("adres", "Yeni adres")).toBe(true);
      expect(duzOge.textContent).toBe("Yeni adres");
      expect(kaydir).toHaveBeenCalledWith({ top: 144, behavior: "smooth" });

      for (const altOge of ["button", "a", "input"]) {
        const etkilesimliOge = {
          querySelector: vi.fn((secici: string) =>
            secici === "button, a, input, select, textarea" ? { altOge } : null,
          ),
          childNodes: [{ nodeType: 3 }, { nodeType: 1 }],
          textContent: `${altOge} metni`,
          getBoundingClientRect: () => ({ top: 10 }),
        };
        aktifOge = etkilesimliOge;
        expect(vitrindeAnlikMetinYansit("adres", "Bozulmasın")).toBe(false);
        expect(etkilesimliOge.textContent).toBe(`${altOge} metni`);
      }

      const cagriSayisi = sorgu.mock.calls.length;
      expect(vitrindeAnlikMetinYansit("kapakGorseli", "Dokunma")).toBe(false);
      expect(sorgu.mock.calls.length).toBe(cagriSayisi);
      expect(kaydir).toHaveBeenCalledTimes(1);
    } finally {
      if (oncekiWindow === undefined) delete kure.window;
      else kure.window = oncekiWindow;
      if (oncekiDocument === undefined) delete kure.document;
      else kure.document = oncekiDocument;
    }
  });

  it("OwnerAssistantPanel tek Faturadan Ürün Ekle bağlantısı çizer", () => {
    resetHarness("state-override", {
      0: true,
      1: true,
      3: true,
      5: true,
      6: "alanlar",
      7: true,
    });
    const html = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "carsi-ic-giyim",
        draftData: {},
        isPublished: false,
      }),
    );

    expect(html.match(/Faturadan Ürün Ekle/g)).toHaveLength(1);
    expect(html).toContain("Fatura yükle →");
    expect(html).not.toContain("Aç →");
  });
});
