import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const efektKayitlari = vi.hoisted(
  () => [] as Array<{ fn: () => void | (() => void); deps: unknown[] | undefined }>,
);

const seritDurumu = vi.hoisted(() => ({
  elIle: false,
  sira: 0,
  degerler: {} as Record<number, unknown>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState<T>(initial: T | (() => T)) {
      if (!seritDurumu.elIle) return actual.useState(initial);
      const sira = seritDurumu.sira++;
      if (!Object.hasOwn(seritDurumu.degerler, sira)) {
        seritDurumu.degerler[sira] =
          typeof initial === "function" ? (initial as () => T)() : initial;
      }
      const setter = (next: T | ((prev: T) => T)) => {
        seritDurumu.degerler[sira] =
          typeof next === "function"
            ? (next as (prev: T) => T)(seritDurumu.degerler[sira] as T)
            : next;
      };
      return [seritDurumu.degerler[sira] as T, setter] as const;
    },
    useEffect: (fn: () => void | (() => void), deps?: unknown[]) => {
      efektKayitlari.push({ fn, deps });
      return (actual.useEffect as (f: () => void | (() => void), d?: unknown[]) => void)(fn, deps);
    },
  };
});

vi.mock("next/link", () => ({
  default: (props: { href: string; children?: unknown; className?: string }) =>
    createElement("a", { href: props.href, className: props.className }, props.children as never),
}));

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; className?: string }) =>
    createElement("img", { src: props.src, alt: props.alt, className: props.className }),
}));

vi.mock("@/lib/siteUrl", () => ({
  getSiteUrl: () => "https://vixrex.com",
}));

vi.mock("@/components/landing/LandingApkAssistant", () => ({
  LandingApkAssistant: () => createElement("div", { "data-testid": "mock-apk-assistant" }),
}));

import {
  CihazVitriniSeridi,
  LandingChatWrapper,
} from "@/components/landing/LandingChatWrapper";
import { PhoneMockupSlaytlari } from "@/components/landing/PhoneMockupSlaytlari";
import { TiltCard } from "@/components/landing/TiltCard";
import type { MockupProfili } from "@/components/landing/mockupProfilleri";

type ReactNodeShape = {
  type?: unknown;
  props?: Record<string, unknown>;
};

function elemanBul(node: unknown, kosul: (el: ReactNodeShape) => boolean): ReactNodeShape | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const sonuc = elemanBul(item, kosul);
      if (sonuc) return sonuc;
    }
    return null;
  }
  const el = node as ReactNodeShape;
  if (kosul(el)) return el;
  return elemanBul(el.props?.children, kosul);
}

function bilesenAgaciYakala<T>(renderFn: () => T): { tree: T; html: string } {
  let captured: T | undefined;
  function Yakalayici() {
    captured = renderFn();
    return captured as never;
  }
  const html = renderToStaticMarkup(createElement(Yakalayici));
  return { tree: captured as T, html };
}

function profil(overrides: Partial<MockupProfili> = {}): MockupProfili {
  return {
    ad: "Test Butik",
    basHarfler: "TB",
    kategoriSeridi: "BUTİK",
    kategoriKimligi: "butik",
    konumSatiri: "Kadıköy, İstanbul",
    calismaSaati: "Örnek çalışma saatleri",
    bolumBasligi: "Ürün Kategorileri",
    kapakUrl: "https://cdn.vixrex.com/kapak.webp",
    galeriUrlleri: [],
    hedefUrl: "/kesfet/butik",
    aciklama: "Kısa açıklama.",
    durum: "AÇIK",
    uStRozet: { simge: "🖼️", renk: "#147DFF", metin: "Galeri" },
    altRozet: { simge: "📱", renk: "#147DFF", metin: "QR kod" },
    eylemler: [],
    eylemSatirlari: [],
    aksiyonHaplari: [
      { etiket: "Hemen Ara", vurgu: "birincil" },
      { etiket: "Yol Tarifi", vurgu: "notr" },
    ],
    vitrinKartlari: [
      { baslik: "Kart 1", altBilgi: "Alt 1", gorselUrl: "https://cdn.vixrex.com/kart-1.webp" },
      { baslik: "Kart 2", altBilgi: "Alt 2", gorselUrl: null },
    ],
    ...overrides,
  };
}

function pencereKur({ reducedMotion = false, rafVar = true } = {}) {
  const orijinalWindow = globalThis.window;
  const kareler = new Map<number, FrameRequestCallback>();
  const iptalEdilenler: number[] = [];
  const dinleyiciler = new Map<string, Array<(...args: unknown[]) => void>>();
  let sayac = 0;
  const pencere: Record<string, unknown> = {
    matchMedia: () => ({ matches: reducedMotion }),
    addEventListener: (tip: string, fn: (...args: unknown[]) => void) => {
      dinleyiciler.set(tip, [...(dinleyiciler.get(tip) ?? []), fn]);
    },
    removeEventListener: (tip: string, fn: (...args: unknown[]) => void) => {
      dinleyiciler.set(
        tip,
        (dinleyiciler.get(tip) ?? []).filter((kayitli) => kayitli !== fn),
      );
    },
  };
  if (rafVar) {
    pencere.requestAnimationFrame = (cb: FrameRequestCallback) => {
      sayac += 1;
      const id = sayac;
      kareler.set(id, (zaman) => {
        kareler.delete(id);
        cb(zaman);
      });
      return id;
    };
    pencere.cancelAnimationFrame = (id: number) => {
      iptalEdilenler.push(id);
      kareler.delete(id);
    };
  }
  Object.defineProperty(globalThis, "window", { configurable: true, value: pencere });
  return {
    kareler,
    iptalEdilenler,
    dinleyiciSayisi: (tip: string) => dinleyiciler.get(tip)?.length ?? 0,
    olayGonder: (tip: string) => {
      for (const fn of [...(dinleyiciler.get(tip) ?? [])]) fn({ type: tip });
    },
    geriYukle: () => {
      Object.defineProperty(globalThis, "window", { configurable: true, value: orijinalWindow });
    },
  };
}

function tiltKur() {
  const { tree } = bilesenAgaciYakala(() =>
    TiltCard({ children: createElement("span", null, "Kart") }),
  );
  const kart = elemanBul(
    tree,
    (el) => typeof el.props?.className === "string" && el.props.className.includes("lp-tilt-card"),
  );
  const parilti = elemanBul(
    tree,
    (el) => typeof el.props?.className === "string" && el.props.className.includes("lp-tilt-glare"),
  );

  let olcumSayisi = 0;
  let guncelRect = { left: 10, top: 20, width: 200, height: 100 };
  const kartDugumu = {
    style: { transform: "", willChange: "" },
    getBoundingClientRect: () => {
      olcumSayisi += 1;
      return { ...guncelRect };
    },
  };
  const pariltiDugumu = { style: { background: "" } };

  (kart?.props?.ref as { current: unknown }).current = kartDugumu;
  (parilti?.props?.ref as { current: unknown }).current = pariltiDugumu;

  return {
    kartDugumu,
    pariltiDugumu,
    olcumSayisi: () => olcumSayisi,
    rectDegistir: (yeni: { left: number; top: number; width: number; height: number }) => {
      guncelRect = { ...yeni };
    },
    onPointerEnter: kart?.props?.onPointerEnter as (event: unknown) => void,
    onPointerMove: kart?.props?.onPointerMove as (event: unknown) => void,
    onPointerLeave: kart?.props?.onPointerLeave as () => void,
  };
}

function sahteOrtam() {
  const orijinalWindow = globalThis.window;
  const orijinalDocument = globalThis.document;
  const dinleyiciler = new Map<string, Array<(...args: unknown[]) => void>>();

  const dinlemeKabi = (hedef: string) => ({
    addEventListener: (tip: string, fn: (...args: unknown[]) => void) => {
      const anahtar = `${hedef}:${tip}`;
      dinleyiciler.set(anahtar, [...(dinleyiciler.get(anahtar) ?? []), fn]);
    },
    removeEventListener: (tip: string, fn: (...args: unknown[]) => void) => {
      const anahtar = `${hedef}:${tip}`;
      dinleyiciler.set(anahtar, (dinleyiciler.get(anahtar) ?? []).filter((kayitli) => kayitli !== fn));
    },
  });

  const sahteWindow = { ...dinlemeKabi("window"), matchMedia: () => ({ matches: false }) };
  const sahteDocument = { ...dinlemeKabi("document"), visibilityState: "visible" };

  Object.defineProperty(globalThis, "window", { configurable: true, value: sahteWindow });
  Object.defineProperty(globalThis, "document", { configurable: true, value: sahteDocument });

  return {
    dinleyiciler,
    sahteDocument,
    geriYukle: () => {
      Object.defineProperty(globalThis, "window", { configurable: true, value: orijinalWindow });
      Object.defineProperty(globalThis, "document", { configurable: true, value: orijinalDocument });
    },
  };
}

function sarmalayiciCiz() {
  renderToStaticMarkup(
    createElement(() =>
      LandingChatWrapper({
        profiller: [profil()],
        children: createElement("div", { "data-testid": "alt-icerik" }),
      }),
    ),
  );
  const efekt = efektKayitlari.find((kayit) => kayit.deps?.length === 0);
  if (!efekt) throw new Error("LandingChatWrapper efekti yakalanamadı");
  return efekt;
}

const bekle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  efektKayitlari.length = 0;
  seritDurumu.elIle = false;
  seritDurumu.sira = 0;
  seritDurumu.degerler = {};
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TiltCard — ölçü önbelleği ve kare birleştirme", () => {
  it("pointer enter ölçüyü bir kez okur; ardışık move'lar DOM'u yeniden ölçmez", () => {
    const pencere = pencereKur();
    try {
      const tilt = tiltKur();
      tilt.onPointerEnter({ pointerType: "mouse" });
      expect(tilt.olcumSayisi()).toBe(1);
      tilt.onPointerMove({ pointerType: "mouse", clientX: 110, clientY: 70 });
      tilt.onPointerMove({ pointerType: "mouse", clientX: 120, clientY: 80 });
      expect(tilt.olcumSayisi()).toBe(1);
    } finally {
      pencere.geriYukle();
    }
  });

  it("ardışık move'lar tek kareye birleşir ve kare çalışınca en son nokta uygulanır", () => {
    const pencere = pencereKur();
    try {
      const tilt = tiltKur();
      tilt.onPointerEnter({ pointerType: "mouse" });
      tilt.onPointerMove({ pointerType: "mouse", clientX: 110, clientY: 70 });
      tilt.onPointerMove({ pointerType: "mouse", clientX: 210, clientY: 120 });

      expect(pencere.kareler.size).toBe(1);
      expect(tilt.kartDugumu.style.transform).toBe("");

      const kare = [...pencere.kareler.values()][0];
      kare(16);

      expect(pencere.kareler.size).toBe(0);
      expect(tilt.kartDugumu.style.transform).toBe(
        "rotateX(-4.50deg) rotateY(5.00deg) translateY(-4px)",
      );
      expect(tilt.pariltiDugumu.style.background).toContain("radial-gradient");
      expect(tilt.pariltiDugumu.style.background).toContain("at 100.0% 100.0%");
    } finally {
      pencere.geriYukle();
    }
  });

  it("negatif: dokunmatik pointer hiç ölçmez ve kare planlamaz", () => {
    const pencere = pencereKur();
    try {
      const tilt = tiltKur();
      tilt.onPointerEnter({ pointerType: "touch" });
      tilt.onPointerMove({ pointerType: "touch", clientX: 5, clientY: 5 });
      expect(tilt.olcumSayisi()).toBe(0);
      expect(pencere.kareler.size).toBe(0);
      expect(tilt.kartDugumu.style.transform).toBe("");
    } finally {
      pencere.geriYukle();
    }
  });

  it("negatif: prefers-reduced-motion açıkken kare planlanmaz", () => {
    const pencere = pencereKur({ reducedMotion: true });
    try {
      const tilt = tiltKur();
      tilt.onPointerEnter({ pointerType: "mouse" });
      tilt.onPointerMove({ pointerType: "mouse", clientX: 110, clientY: 70 });
      expect(pencere.kareler.size).toBe(0);
      expect(tilt.olcumSayisi()).toBe(0);
      expect(tilt.kartDugumu.style.willChange).toBe("");
      expect(tilt.kartDugumu.style.transform).toBe("");
    } finally {
      pencere.geriYukle();
    }
  });

  it("scroll sonrası ölçü geçersizleşir; sonraki move yeni konumla yeniden ölçer ve doğru tilt üretir", () => {
    const pencere = pencereKur();
    try {
      const tilt = tiltKur();
      tilt.onPointerEnter({ pointerType: "mouse" });
      tilt.onPointerMove({ pointerType: "mouse", clientX: 110, clientY: 70 });
      expect(tilt.olcumSayisi()).toBe(1);
      expect(pencere.dinleyiciSayisi("scroll")).toBe(1);
      expect(pencere.dinleyiciSayisi("resize")).toBe(1);

      const ilkKare = [...pencere.kareler.values()][0];
      ilkKare(16);
      expect(tilt.kartDugumu.style.transform).toBe(
        "rotateX(0.00deg) rotateY(0.00deg) translateY(-4px)",
      );

      tilt.rectDegistir({ left: 110, top: 220, width: 200, height: 100 });
      pencere.olayGonder("scroll");
      tilt.onPointerMove({ pointerType: "mouse", clientX: 260, clientY: 320 });
      expect(tilt.olcumSayisi()).toBe(2);
      expect(tilt.kartDugumu.style.willChange).toBe("transform");

      const kare = [...pencere.kareler.values()][0];
      kare(16);
      expect(tilt.kartDugumu.style.transform).toBe(
        "rotateX(-4.50deg) rotateY(2.50deg) translateY(-4px)",
      );

      tilt.onPointerLeave();
      expect(pencere.dinleyiciSayisi("scroll")).toBe(0);
      expect(pencere.dinleyiciSayisi("resize")).toBe(0);
    } finally {
      pencere.geriYukle();
    }
  });

  it("leave bekleyen kareyi iptal eder; iptal edilen geri çağrı sonradan transform yazamaz", () => {
    const pencere = pencereKur();
    try {
      const tilt = tiltKur();
      tilt.onPointerEnter({ pointerType: "mouse" });
      tilt.onPointerMove({ pointerType: "mouse", clientX: 110, clientY: 70 });
      const [kareId, kare] = [...pencere.kareler.entries()][0];

      tilt.onPointerLeave();
      expect(pencere.iptalEdilenler).toEqual([kareId]);
      expect(tilt.kartDugumu.style.transform).toBe("");
      expect(tilt.kartDugumu.style.willChange).toBe("");

      kare(16);
      expect(tilt.kartDugumu.style.transform).toBe("");
    } finally {
      pencere.geriYukle();
    }
  });

  it("requestAnimationFrame olmayan ortamda güncelleme eşzamanlı uygulanır", () => {
    const pencere = pencereKur({ rafVar: false });
    try {
      const tilt = tiltKur();
      tilt.onPointerMove({ pointerType: "mouse", clientX: 110, clientY: 70 });
      expect(tilt.olcumSayisi()).toBe(1);
      expect(tilt.kartDugumu.style.transform).toContain("rotateX(");
      expect(tilt.kartDugumu.style.transform).toContain("rotateY(");
    } finally {
      pencere.geriYukle();
    }
  });
});

describe("PhoneMockupSlaytlari — sabit slayt kutusu ve tembel görseller", () => {
  it("kart ızgarasını sabit iki satıra kilitler ve tüm görselleri tembel/asenkron yükler", () => {
    const html = renderToStaticMarkup(
      createElement(PhoneMockupSlaytlari, { profiller: [profil()], aktif: 0 }),
    );

    expect(html).toContain("grid-rows-2");
    expect(html).toContain("min-h-[28px]");

    const imgEtiketleri = [...html.matchAll(/<img[^>]*>/g)].map((eslesme) => eslesme[0]);
    expect(imgEtiketleri).toHaveLength(2);
    for (const etiket of imgEtiketleri) {
      expect(etiket).toContain('loading="lazy"');
      expect(etiket).toContain('decoding="async"');
    }
  });

  it("negatif: görselsiz profilde img çizilmez, yedek yüzey kalır", () => {
    const yedek = profil({
      kapakUrl: null,
      vitrinKartlari: [{ baslik: "Kart", altBilgi: "Alt", gorselUrl: null }],
    });
    const html = renderToStaticMarkup(
      createElement(PhoneMockupSlaytlari, { profiller: [yedek], aktif: 0 }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("bg-gradient-to-br");
  });

  it("negatif: boş profil dizisi boş çıktı, sınır dışı indeks ilk profile düşer", () => {
    expect(
      renderToStaticMarkup(createElement(PhoneMockupSlaytlari, { profiller: [], aktif: 0 })),
    ).toBe("");

    const html = renderToStaticMarkup(
      createElement(PhoneMockupSlaytlari, { profiller: [profil()], aktif: 99 }),
    );
    expect(html).toContain("Test Butik");
  });
});

describe("LandingChatWrapper — çift istek koruması ve itmeyen şerit", () => {
  it("cihaz vitrini şeridi içeriği itmeyen sabit katmandır ve gerçek bağlantıları taşır", () => {
    const html = renderToStaticMarkup(
      createElement(CihazVitriniSeridi, { slug: "aymira giyim", name: "Aymira Giyim" }),
    );
    expect(html).toContain("fixed");
    expect(html).toContain('href="/app"');
    expect(html).toContain('href="/v/aymira%20giyim?editor=1"');
    expect(html).toContain("Vitrinin bu cihazda hazır:");
    expect(html).toContain("Aymira Giyim");
    expect(html).toContain("top-[74px]");
    expect(html).toContain('aria-label="Kapat"');
    expect(html).not.toContain("bottom-2");
  });

  it("Kapat düğmesine basınca şerit gizlenir", () => {
    seritDurumu.elIle = true;
    seritDurumu.sira = 0;
    seritDurumu.degerler = {};
    try {
      const ilk = bilesenAgaciYakala(() =>
        CihazVitriniSeridi({ slug: "aymira-giyim", name: "Aymira Giyim" }),
      );
      expect(ilk.tree).not.toBeNull();
      expect(ilk.html).toContain('aria-label="Kapat"');
      expect(ilk.html).toContain("top-[74px]");
      const dugme = elemanBul(
        ilk.tree as unknown,
        (el) => el.props?.["aria-label"] === "Kapat" && el.props?.type === "button",
      );
      expect(dugme).not.toBeNull();
      const tikla = dugme?.props?.onClick as (() => void) | undefined;
      expect(tikla).toBeTypeOf("function");
      tikla?.();
      expect(seritDurumu.degerler[0]).toBe(true);

      seritDurumu.sira = 0;
      const ikinci = bilesenAgaciYakala(() =>
        CihazVitriniSeridi({ slug: "aymira-giyim", name: "Aymira Giyim" }),
      );
      expect(ikinci.tree).toBeNull();
      expect(ikinci.html).toBe("");
    } finally {
      seritDurumu.elIle = false;
      seritDurumu.sira = 0;
      seritDurumu.degerler = {};
    }
  });

  it("ilk açılışta tek istek atar; ilk pageshow ve görünürlük olayı ikinci çağrı açmaz, gerçek dönüşte yeniler", async () => {
    const ortam = sahteOrtam();
    const fetchMock = vi.fn(async () => ({ ok: false, status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const efekt = sarmalayiciCiz();
      const temizle = efekt.fn() as (() => void) | undefined;
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await bekle();

      const pageshow = ortam.dinleyiciler.get("window:pageshow")?.[0];
      const gorunurluk = ortam.dinleyiciler.get("document:visibilitychange")?.[0];
      expect(pageshow).toBeTypeOf("function");
      expect(gorunurluk).toBeTypeOf("function");

      pageshow?.({ persisted: false });
      gorunurluk?.();
      await bekle();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      pageshow?.({ persisted: true });
      await bekle();
      expect(fetchMock).toHaveBeenCalledTimes(2);

      ortam.sahteDocument.visibilityState = "hidden";
      gorunurluk?.();
      ortam.sahteDocument.visibilityState = "visible";
      gorunurluk?.();
      await bekle();
      expect(fetchMock).toHaveBeenCalledTimes(3);

      temizle?.();
    } finally {
      ortam.geriYukle();
    }
  });

  it("negatif: istek uçuşta iken gelen geri dönüş isteği ikinci ağ çağrısı açmaz", async () => {
    const ortam = sahteOrtam();
    let coz: (deger: unknown) => void = () => {};
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          coz = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const efekt = sarmalayiciCiz();
      const temizle = efekt.fn() as (() => void) | undefined;
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const pageshow = ortam.dinleyiciler.get("window:pageshow")?.[0];
      pageshow?.({ persisted: true });
      expect(fetchMock).toHaveBeenCalledTimes(1);

      temizle?.();
      coz({ ok: false, status: 404 });
      await bekle();
    } finally {
      ortam.geriYukle();
    }
  });

  it("negatif: ilk fetch ağ hatasında takılı kalmaz; pageshow persisted sonrası yeniden istek atar", async () => {
    const ortam = sahteOrtam();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("ağ hatası"))
      .mockResolvedValue({ ok: false, status: 404 });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const efekt = sarmalayiciCiz();
      const temizle = efekt.fn() as (() => void) | undefined;
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await bekle();

      const pageshow = ortam.dinleyiciler.get("window:pageshow")?.[0];
      expect(pageshow).toBeTypeOf("function");
      pageshow?.({ persisted: true });
      await bekle();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        "/api/owner-workspace/current",
        expect.objectContaining({ cache: "no-store" }),
      );

      temizle?.();
    } finally {
      ortam.geriYukle();
    }
  });
});
