import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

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
  cozMobilAsistanKapatEylemi,
  hesaplaMobilAsistanPeekDurumu,
} from "@/app/v/[slug]/OwnerAssistantPanel";
import { FieldInputArea } from "@/app/v/[slug]/components/FieldInputArea";
import { ImagePickerPanel } from "@/app/v/[slug]/components/ImagePickerPanel";
import {
  cozAktifAlanHazirGorselleri,
  hazirGorselleriIptalEt,
  hazirGorselleriYukle,
  type HazirGorsel,
  type HazirGorselKontrolDurumu,
} from "@/app/v/[slug]/hooks/useOwnerActions";
import { FIELD_BY_KEY } from "@/lib/vitrinFieldSchema";

function collectElements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(collectElements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...collectElements(node.props.children as ReactNode)];
}

const ORNEK_GORSELLER: HazirGorsel[] = [
  { image_url: "https://cdn.vixrex.com/hazir-1.webp", title: "Birinci Hazır" },
  { image_url: "https://cdn.vixrex.com/hazir-2.webp", title: "İkinci Hazır" },
];

describe("mobil asistan hazır görsel seçici davranışı", () => {
  it("görsel alanı seçili ama galeri kapalıyken mobilPeekModu ve mobilKompaktOdak true, gorselGaleriAcik false kalır", () => {
    const sonuc = hesaplaMobilAsistanPeekDurumu({
      masaustu: false,
      genisEkran: false,
      mobilTamAcik: false,
      haritaAcik: false,
      disOnayAcik: false,
      seciliAlanTipi: "gorsel",
      hazirYukleniyor: false,
      hazirGorselSayisi: 0,
    });

    expect(sonuc).toEqual({
      gorselGaleriAcik: false,
      mobilKompaktOdak: true,
      mobilPeekModu: true,
    });

    const panelHtml = renderToStaticMarkup(
      createElement(OwnerAssistantPanel, {
        slug: "taslak-vitrin",
        draftData: {},
        isPublished: false,
        faturaKurulumModu: true,
        productCount: 4,
      }),
    );
    expect(panelHtml).toContain('data-vixrex-mobile-peek="true"');
    expect(panelHtml).toContain('data-vixrex-mobile-image-picker="false"');
    expect(panelHtml).toContain("shrink-0 border-t border-white/10 px-3 py-2 sm:py-2.5");
    expect(panelHtml).not.toContain("max-h-[min(64dvh,460px)]");
  });

  it("galeri açıkken çekmece 80dvh büyürken mobilKompaktOdak true kalır, metin ve masaüstünde doğru ayrılır", () => {
    const yuklenirken = hesaplaMobilAsistanPeekDurumu({
      masaustu: false,
      genisEkran: false,
      mobilTamAcik: false,
      haritaAcik: false,
      disOnayAcik: false,
      seciliAlanTipi: "gorsel",
      hazirYukleniyor: true,
      hazirGorselSayisi: 0,
    });
    expect(yuklenirken).toEqual({
      gorselGaleriAcik: true,
      mobilKompaktOdak: true,
      mobilPeekModu: false,
    });

    const acikken = hesaplaMobilAsistanPeekDurumu({
      masaustu: false,
      genisEkran: false,
      mobilTamAcik: false,
      haritaAcik: false,
      disOnayAcik: false,
      seciliAlanTipi: "gorsel",
      hazirYukleniyor: false,
      hazirGorselSayisi: 2,
    });
    expect(acikken).toEqual({
      gorselGaleriAcik: true,
      mobilKompaktOdak: true,
      mobilPeekModu: false,
    });

    const metinAlani = hesaplaMobilAsistanPeekDurumu({
      masaustu: false,
      genisEkran: false,
      mobilTamAcik: false,
      haritaAcik: false,
      disOnayAcik: false,
      seciliAlanTipi: "metin",
      hazirYukleniyor: true,
      hazirGorselSayisi: 2,
    });
    expect(metinAlani).toEqual({
      gorselGaleriAcik: false,
      mobilKompaktOdak: true,
      mobilPeekModu: true,
    });

    const masaustu = hesaplaMobilAsistanPeekDurumu({
      masaustu: true,
      genisEkran: true,
      mobilTamAcik: false,
      haritaAcik: false,
      disOnayAcik: false,
      seciliAlanTipi: "gorsel",
      hazirYukleniyor: false,
      hazirGorselSayisi: 0,
    });
    expect(masaustu).toEqual({
      gorselGaleriAcik: false,
      mobilKompaktOdak: false,
      mobilPeekModu: false,
    });
  });

  it("cozMobilAsistanKapatEylemi masaüstü, yalnız galeri, tam görünüm ve normal kapatma dallarını doğru seçer", () => {
    expect(
      cozMobilAsistanKapatEylemi({
        masaustu: true,
        gorselGaleriAcik: true,
        mobilTamAcik: false,
        haritaAcik: false,
        disOnayAcik: false,
      }),
    ).toBe("yok");

    expect(
      cozMobilAsistanKapatEylemi({
        masaustu: false,
        gorselGaleriAcik: true,
        mobilTamAcik: false,
        haritaAcik: false,
        disOnayAcik: false,
      }),
    ).toBe("yalniz_galeri_kapat");

    expect(
      cozMobilAsistanKapatEylemi({
        masaustu: false,
        gorselGaleriAcik: true,
        mobilTamAcik: true,
        haritaAcik: false,
        disOnayAcik: false,
      }),
    ).toBe("tam_gorunumu_daralt");

    expect(
      cozMobilAsistanKapatEylemi({
        masaustu: false,
        gorselGaleriAcik: false,
        mobilTamAcik: false,
        haritaAcik: true,
        disOnayAcik: false,
      }),
    ).toBe("tam_gorunumu_daralt");

    expect(
      cozMobilAsistanKapatEylemi({
        masaustu: false,
        gorselGaleriAcik: false,
        mobilTamAcik: false,
        haritaAcik: false,
        disOnayAcik: true,
      }),
    ).toBe("tam_gorunumu_daralt");

    expect(
      cozMobilAsistanKapatEylemi({
        masaustu: false,
        gorselGaleriAcik: false,
        mobilTamAcik: false,
        haritaAcik: false,
        disOnayAcik: false,
      }),
    ).toBe("paneli_kapat");
  });

  it("ImagePickerPanel ve FieldInputArea kapalı, 2 sütun yatay ve 3 sütun kare galeri düzenlerini doğru çizer", () => {
    const baseFieldProps = {
      compact: true,
      isPublished: true,
      giris: "",
      girisRef: { current: null },
      kaydediliyor: false,
      geriAliniyor: false,
      hazirYukleniyor: false,
      setGiris: vi.fn(),
      gorselYukle: vi.fn(async () => {}),
      hazirGorselleriAc: vi.fn(async () => {}),
      hazirGorselSec: vi.fn(async () => {}),
      hazirGorselleriKapat: vi.fn(),
      gonder: vi.fn(async () => {}),
      alanAtla: vi.fn(async () => {}),
      canliyaDondur: vi.fn(async () => {}),
    };

    const kapaliHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseFieldProps,
        seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
        hazirGorseller: [],
      }),
    );
    expect(kapaliHtml).toContain("Hazır görsellerden seç");
    expect(kapaliHtml).not.toContain("data-vixrex-image-picker-card");

    const taslakHtml = renderToStaticMarkup(
      createElement(FieldInputArea, {
        ...baseFieldProps,
        isPublished: false,
        seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
        hazirGorseller: [],
      }),
    );
    expect(taslakHtml).toContain("Hazır görsellerden seç");
    expect(taslakHtml).toContain("Cihazından Fotoğraf Yükle");

    for (const anahtar of ["kapakGorseli", "hakkindaGorsel"] as const) {
      const acikHtml = renderToStaticMarkup(
        createElement(FieldInputArea, {
          ...baseFieldProps,
          seciliAlan: FIELD_BY_KEY.get(anahtar) ?? null,
          hazirGorseller: ORNEK_GORSELLER,
        }),
      );
      expect(acikHtml).toContain('data-vixrex-image-picker-card="true"');
      expect(acikHtml).toContain('data-vixrex-gallery-grid="2-col"');
      expect(acikHtml).toContain("aspect-[16/10]");
      expect(acikHtml).toContain('data-vixrex-gallery-scroll="true"');
      expect(acikHtml).toContain("max-h-44");
      expect(acikHtml).toContain("Kapat ✕");
      expect(acikHtml).toContain("Hazır görsellerden seç (2)");
    }

    const logoHtml = renderToStaticMarkup(
      createElement(ImagePickerPanel, {
        hazirGorseller: ORNEK_GORSELLER,
        hazirYukleniyor: false,
        kaydediliyor: false,
        hazirGorselleriAc: vi.fn(async () => {}),
        hazirGorselSec: vi.fn(async () => {}),
        alanAnahtari: "logo",
        hazirGorselleriKapat: vi.fn(),
      }),
    );
    expect(logoHtml).toContain('data-vixrex-gallery-grid="3-col"');
    expect(logoHtml).toContain("aspect-square");
    expect(logoHtml).not.toContain("aspect-[16/10]");
  });

  it("yayınlanmamış kurulumda da kategori görseli getirir", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ images: { cover: ORNEK_GORSELLER } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ) as unknown as typeof fetch;
    const mesajEkle = vi.fn();
    let paket: { alanAnahtari: string; liste: HazirGorsel[] } | null = null;
    await hazirGorselleriYukle({
      durum: { istekNo: 0, abortController: null },
      seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
      mevcutHazirGorseller: [],
      yerelTaslak: { kategori: "Giyim" },
      mesajEkle,
      setHazirGorselPaketi: (yeni) => {
        paket = yeni;
      },
      setHazirYuklenenAlan: vi.fn(),
      fetcher,
      isPublished: false,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const istenenUrl = String(
      (fetcher as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0] ?? "",
    );
    expect(istenenUrl).toContain("category=");
    expect(istenenUrl).not.toContain("category=diger");
    expect(paket).toEqual({ alanAnahtari: "kapakGorseli", liste: ORNEK_GORSELLER });
    expect(mesajEkle).not.toHaveBeenCalled();
  });

  it("tüm sektör kapakları istendiğinde açık galeri kapanmaz, category=diger istenir", async () => {
    const digerListe: HazirGorsel[] = [
      { image_url: "https://cdn.vixrex.com/diger-1.webp", title: "Diğer Sektör" },
    ];
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ images: { cover: digerListe } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ) as unknown as typeof fetch;
    let paket: { alanAnahtari: string; liste: HazirGorsel[] } | null = null;
    await hazirGorselleriYukle({
      durum: { istekNo: 0, abortController: null },
      seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
      mevcutHazirGorseller: ORNEK_GORSELLER,
      yerelTaslak: { kategori: "Giyim" },
      mesajEkle: vi.fn(),
      setHazirGorselPaketi: (yeni) => {
        paket = yeni;
      },
      setHazirYuklenenAlan: vi.fn(),
      fetcher,
      tumSektorKapaklari: true,
    });
    const istenenUrl = String(
      (fetcher as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0] ?? "",
    );
    expect(istenenUrl).toContain("category=diger");
    expect(paket).toEqual({ alanAnahtari: "kapakGorseli", liste: digerListe });
  });

  it("istek yoldayken hazirGorselleriIptalEt çağrılırsa gecikmeli fetch çözülse bile galeri tekrar açılmaz", async () => {
    const durum: HazirGorselKontrolDurumu = { istekNo: 0, abortController: null };
    let paket: { alanAnahtari: string; liste: HazirGorsel[] } | null = null;
    let yuklenenAlan: string | null = null;
    const mesajEkle = vi.fn();

    let yanitCoz!: (v: Response) => void;
    let yakalananSignal: AbortSignal | null | undefined;
    const fetcher = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve) => {
          yakalananSignal = init?.signal;
          yanitCoz = resolve;
        }),
    ) as unknown as typeof fetch;

    const acPromise = hazirGorselleriYukle({
      durum,
      seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
      mevcutHazirGorseller: [],
      yerelTaslak: { kategori: "Giyim" },
      mesajEkle,
      setHazirGorselPaketi: (yeni) => {
        paket = yeni;
      },
      setHazirYuklenenAlan: (alan) => {
        yuklenenAlan = alan;
      },
      fetcher,
    });

    expect(yuklenenAlan).toBe("kapakGorseli");
    expect(yakalananSignal?.aborted).toBe(false);

    hazirGorselleriIptalEt(
      durum,
      (yeni) => {
        paket = yeni;
      },
      (alan) => {
        yuklenenAlan = alan;
      },
    );

    expect(yakalananSignal?.aborted).toBe(true);
    expect(paket).toBeNull();
    expect(yuklenenAlan).toBeNull();

    yanitCoz(
      new Response(JSON.stringify({ images: { cover: ORNEK_GORSELLER } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await acPromise;

    expect(paket).toBeNull();
    expect(cozAktifAlanHazirGorselleri(paket, "kapakGorseli")).toEqual([]);
    expect(yuklenenAlan).toBeNull();
    expect(mesajEkle).not.toHaveBeenCalled();
  });

  it("istek yoldayken alan değiştiğinde yeni alanda yükleniyor false olur ve gecikmeli kapak yanıtı logo veya işletme adına sızmaz", async () => {
    const durum: HazirGorselKontrolDurumu = { istekNo: 0, abortController: null };
    let paket: { alanAnahtari: string; liste: HazirGorsel[] } | null = null;
    let yuklenenAlan: string | null = null;

    let yanitCoz!: (v: Response) => void;
    const fetcher = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          yanitCoz = resolve;
        }),
    ) as unknown as typeof fetch;

    const acPromise = hazirGorselleriYukle({
      durum,
      seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
      mevcutHazirGorseller: [],
      yerelTaslak: { kategori: "Giyim" },
      mesajEkle: vi.fn(),
      setHazirGorselPaketi: (yeni) => {
        paket = yeni;
      },
      setHazirYuklenenAlan: (alan) => {
        yuklenenAlan = alan;
      },
      fetcher,
    });

    const aktifAlanLogo = "logo";
    const aktifAlanIsletmeAdi = "isletmeAdi";
    expect(yuklenenAlan === aktifAlanLogo).toBe(false);
    expect(yuklenenAlan === aktifAlanIsletmeAdi).toBe(false);

    yanitCoz(
      new Response(JSON.stringify({ images: { cover: ORNEK_GORSELLER } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await acPromise;

    expect(yuklenenAlan).toBeNull();
    expect(cozAktifAlanHazirGorselleri(paket, "logo")).toEqual([]);
    expect(cozAktifAlanHazirGorselleri(paket, "isletmeAdi")).toEqual([]);
    expect(cozAktifAlanHazirGorselleri(paket, null)).toEqual([]);
    expect(cozAktifAlanHazirGorselleri(paket, "kapakGorseli")).toEqual(ORNEK_GORSELLER);
  });

  it("HTTP 500 yanıtında hazır görsel bulunamadı yerine hata mesajı verir ve yükleniyor false döner", async () => {
    const durum: HazirGorselKontrolDurumu = { istekNo: 0, abortController: null };
    let paket: { alanAnahtari: string; liste: HazirGorsel[] } | null = null;
    let yuklenenAlan: string | null = null;
    const mesajEkle = vi.fn();

    const fetcher = vi.fn(async () =>
      new Response(JSON.stringify({ images: { cover: [] } }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    ) as unknown as typeof fetch;

    await hazirGorselleriYukle({
      durum,
      seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
      mevcutHazirGorseller: [],
      yerelTaslak: { kategori: "Giyim" },
      mesajEkle,
      setHazirGorselPaketi: (yeni) => {
        paket = yeni;
      },
      setHazirYuklenenAlan: (alan) => {
        yuklenenAlan = alan;
      },
      fetcher,
    });

    expect(paket).toBeNull();
    expect(yuklenenAlan).toBeNull();
    expect(mesajEkle).toHaveBeenCalledTimes(1);
    expect(mesajEkle).toHaveBeenCalledWith(
      "asistan",
      "Hazır görseller getirilemedi. Tekrar dene.",
    );
    expect(mesajEkle.mock.calls[0]?.[1]).not.toContain("hazır görsel bulunamadı");
  });

  it("boş liste yanıtında çekmece 48dvh peek modunda kalır ve bilgilendirme mesajı verir", async () => {
    const durum: HazirGorselKontrolDurumu = { istekNo: 0, abortController: null };
    let paket: { alanAnahtari: string; liste: HazirGorsel[] } | null = null;
    let yuklenenAlan: string | null = null;
    const mesajEkle = vi.fn();

    const fetcher = vi.fn(async () =>
      new Response(JSON.stringify({ images: { cover: [] } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ) as unknown as typeof fetch;

    await hazirGorselleriYukle({
      durum,
      seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
      mevcutHazirGorseller: [],
      yerelTaslak: { kategori: "Giyim" },
      mesajEkle,
      setHazirGorselPaketi: (yeni) => {
        paket = yeni;
      },
      setHazirYuklenenAlan: (alan) => {
        yuklenenAlan = alan;
      },
      fetcher,
    });

    const aktifListe = cozAktifAlanHazirGorselleri(paket, "kapakGorseli");
    expect(aktifListe).toEqual([]);
    expect(yuklenenAlan).toBeNull();
    expect(mesajEkle).toHaveBeenCalledTimes(1);
    expect(mesajEkle.mock.calls[0]?.[1]).toContain("kategorisi için hazır görsel bulunamadı.");

    const peek = hesaplaMobilAsistanPeekDurumu({
      masaustu: false,
      genisEkran: false,
      mobilTamAcik: false,
      haritaAcik: false,
      disOnayAcik: false,
      seciliAlanTipi: "gorsel",
      hazirYukleniyor: Boolean(yuklenenAlan),
      hazirGorselSayisi: aktifListe.length,
    });
    expect(peek).toEqual({
      gorselGaleriAcik: false,
      mobilKompaktOdak: true,
      mobilPeekModu: true,
    });
  });

  it("Kapat ✕ ve görsel kartı tıklamaları doğrudan hazirGorselleriKapat ve hazirGorselSec(url) çağırır", () => {
    const hazirGorselleriAc = vi.fn(async () => {});
    const hazirGorselSec = vi.fn(async () => {});
    const hazirGorselleriKapat = vi.fn();

    const tree = FieldInputArea({
      compact: true,
      isPublished: true,
      seciliAlan: FIELD_BY_KEY.get("kapakGorseli") ?? null,
      giris: "",
      girisRef: { current: null },
      kaydediliyor: false,
      geriAliniyor: false,
      hazirGorseller: ORNEK_GORSELLER,
      hazirYukleniyor: false,
      setGiris: vi.fn(),
      gorselYukle: vi.fn(async () => {}),
      hazirGorselleriAc,
      hazirGorselSec,
      hazirGorselleriKapat,
      gonder: vi.fn(async () => {}),
      alanAtla: vi.fn(async () => {}),
      canliyaDondur: vi.fn(async () => {}),
    });

    const fieldElements = collectElements(tree);
    const pickerEl = fieldElements.find((el) => el.type === ImagePickerPanel);
    expect(pickerEl).toBeDefined();
    const pickerTree = ImagePickerPanel(
      pickerEl!.props as unknown as Parameters<typeof ImagePickerPanel>[0],
    );
    const elements = collectElements(pickerTree);
    const kapatBtn = elements.find(
      (el) => el.type === "button" && el.props["aria-label"] === "Hazır görselleri kapat",
    );
    expect(kapatBtn).toBeDefined();
    (kapatBtn!.props.onClick as () => void)();
    expect(hazirGorselleriKapat).toHaveBeenCalledTimes(1);
    expect(hazirGorselleriAc).not.toHaveBeenCalled();

    const ilkKartBtn = elements.find(
      (el) => el.type === "button" && el.props.title === "Birinci Hazır",
    );
    expect(ilkKartBtn).toBeDefined();
    (ilkKartBtn!.props.onClick as () => void)();
    expect(hazirGorselSec).toHaveBeenCalledWith("https://cdn.vixrex.com/hazir-1.webp");
  });
});
