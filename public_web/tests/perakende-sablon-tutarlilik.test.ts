import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KategoriSablonu, SablonGorseli } from "@/lib/categoryTemplates";
import { AKTIF_BUSINESS_CATEGORIES, kategoriUrlParcasi } from "@/lib/businessCategories";

const mockSablonHaritasi = vi.hoisted(
  () => vi.fn<() => Promise<Map<string, KategoriSablonu>>>(),
);

vi.mock("@/lib/categoryTemplates", () => ({
  kategoriSablonHaritasi: mockSablonHaritasi,
}));

import { TemplateCatalog } from "@/components/landing/TemplateCatalog";
import { mockupProfilleriniGetir } from "@/components/landing/mockupProfilleri";

function gorsel(
  tur: SablonGorseli["tur"],
  url: string,
  baslik: string | null,
): SablonGorseli {
  return { id: url, url, kucukUrl: null, baslik, tur };
}

type SablonParcasi = Pick<KategoriSablonu, "kapaklar" | "galeri" | "urunler">;

function haritaKur(
  ayar?: (kategoriId: string) => Partial<SablonParcasi> | undefined,
): Map<string, KategoriSablonu> {
  const harita = new Map<string, KategoriSablonu>();
  for (const kategori of AKTIF_BUSINESS_CATEGORIES) {
    const ozel = ayar?.(kategori.id);
    const kapaklar = ozel?.kapaklar ?? [
      gorsel(
        "cover",
        `https://cdn.vixrex.com/category-templates/${kategori.id}/cover-1.webp`,
        null,
      ),
    ];
    const galeri = ozel?.galeri ?? [];
    const urunler = ozel?.urunler ?? [];
    harita.set(kategori.id, {
      kategoriKimligi: kategori.id,
      etiket: kategori.label,
      kapaklar,
      galeri,
      urunler,
      toplam: kapaklar.length + galeri.length + urunler.length,
    });
  }
  return harita;
}

describe("perakende şablon görsel-başlık tutarlılığı", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("şablondan gelen anlamlı başlık ve görsel kartta 1'e 1 korunur", async () => {
    mockSablonHaritasi.mockResolvedValue(
      haritaKur((id) =>
        id === "giyim"
          ? {
              urunler: [
                gorsel(
                  "product",
                  "https://cdn.vixrex.com/category-templates/giyim/product-1-68eaa9.jpg",
                  "Desenli Uzun Kollu Erkek Gömlek",
                ),
              ],
              galeri: [
                gorsel(
                  "gallery",
                  "https://cdn.vixrex.com/category-templates/giyim/gallery-1-5cf119.jpg",
                  "Yeni Sezon Kombinleri",
                ),
              ],
              kapaklar: [
                gorsel(
                  "cover",
                  "https://cdn.vixrex.com/category-templates/giyim/cover-1-aaa.jpg",
                  "Giyim Kapağı",
                ),
                gorsel(
                  "cover",
                  "https://cdn.vixrex.com/category-templates/giyim/cover-2-bbb.jpg",
                  "Butik Örnek Cover 4",
                ),
              ],
            }
          : undefined,
      ),
    );

    const profiller = await mockupProfilleriniGetir();
    const giyim = profiller.find((profil) => profil.kategoriKimligi === "giyim");
    expect(giyim).toBeDefined();

    expect(giyim?.vitrinKartlari[0]).toEqual({
      baslik: "Desenli Uzun Kollu Erkek Gömlek",
      altBilgi: "Koleksiyon",
      gorselUrl: "https://cdn.vixrex.com/category-templates/giyim/product-1-68eaa9.jpg",
    });
    expect(giyim?.vitrinKartlari[1]).toEqual({
      baslik: "Yeni Sezon Kombinleri",
      altBilgi: "Öne çıkanlar",
      gorselUrl: "https://cdn.vixrex.com/category-templates/giyim/gallery-1-5cf119.jpg",
    });
    expect(giyim?.vitrinKartlari[2]).toEqual({
      baslik: "Kombinler",
      altBilgi: "Vitrin seçimi",
      gorselUrl: "https://cdn.vixrex.com/category-templates/giyim/cover-2-bbb.jpg",
    });
    expect(giyim?.vitrinKartlari[3]).toEqual({
      baslik: "Giyim Kapağı",
      altBilgi: "Mağaza reyonu",
      gorselUrl: "https://cdn.vixrex.com/category-templates/giyim/cover-1-aaa.jpg",
    });
  });

  it("kirli Örnek Product başlığı yedek temiz başlığa düşer, görsel korunur", async () => {
    mockSablonHaritasi.mockResolvedValue(
      haritaKur((id) =>
        id === "giyim"
          ? {
              urunler: [
                gorsel(
                  "product",
                  "https://cdn.vixrex.com/category-templates/giyim/product-9-zzz.jpg",
                  "Butik Örnek Product 4",
                ),
                gorsel(
                  "product",
                  "https://cdn.vixrex.com/category-templates/giyim/product-10-yyy.jpg",
                  "   ",
                ),
              ],
            }
          : undefined,
      ),
    );

    const profiller = await mockupProfilleriniGetir();
    const kartlar = profiller[0].vitrinKartlari;

    expect(kartlar[0].baslik).toBe("Yeni Sezon");
    expect(kartlar[1].baslik).toBe("Butik Seçki");
    expect(kartlar[0].baslik).not.toMatch(/örnek\s*product/i);
    expect(kartlar[1].baslik).not.toMatch(/örnek\s*product/i);
    expect(kartlar[0].gorselUrl).toBe(
      "https://cdn.vixrex.com/category-templates/giyim/product-9-zzz.jpg",
    );
    expect(kartlar[1].gorselUrl).toBe(
      "https://cdn.vixrex.com/category-templates/giyim/product-10-yyy.jpg",
    );
  });

  it("aynı başlık iki ürüne gelse de dört vitrin kartı başlığı benzersiz ve temiz kalır", async () => {
    mockSablonHaritasi.mockResolvedValue(
      haritaKur((id) =>
        id === "giyim"
          ? {
              urunler: [
                gorsel(
                  "product",
                  "https://cdn.vixrex.com/category-templates/giyim/product-1.webp",
                  "Giyim Seçkisi",
                ),
                gorsel(
                  "product",
                  "https://cdn.vixrex.com/category-templates/giyim/product-2.webp",
                  "Giyim Seçkisi",
                ),
                gorsel(
                  "product",
                  "https://cdn.vixrex.com/category-templates/giyim/product-3.webp",
                  "Ornek Product 4",
                ),
                gorsel(
                  "product",
                  "https://cdn.vixrex.com/category-templates/giyim/product-4.webp",
                  "Örnek Ürün",
                ),
              ],
            }
          : undefined,
      ),
    );

    const profiller = await mockupProfilleriniGetir();
    const basliklar = profiller[0].vitrinKartlari.map((kart) => kart.baslik);

    expect(basliklar).toHaveLength(4);
    expect(new Set(basliklar).size).toBe(4);
    for (const baslik of basliklar) {
      expect(baslik.length).toBeGreaterThan(0);
      expect(baslik).not.toMatch(/(örnek|ornek|sample|placeholder)/i);
    }
  });

  it("boş şablon haritasında profiller kırılmaz ve tüm yüzeyler yedek başlıkla üretilir", async () => {
    mockSablonHaritasi.mockResolvedValue(new Map());

    const profiller = await mockupProfilleriniGetir();
    expect(profiller).toHaveLength(4);

    for (const profil of profiller) {
      expect(profil.kapakUrl).toBeNull();
      expect(profil.galeriUrlleri).toEqual([]);
      expect(profil.aksiyonHaplari).toHaveLength(4);
      expect(profil.aksiyonHaplari.map((hap) => hap.etiket)).toContain("Rafta Ayırt");
      expect(profil.vitrinKartlari).toHaveLength(4);
      for (const kart of profil.vitrinKartlari) {
        expect(kart.gorselUrl).toBeNull();
        expect(kart.baslik.length).toBeGreaterThan(0);
        expect(kart.baslik).not.toMatch(/örnek\s*(product|gallery|cover)/i);
      }
    }

    const metin = JSON.stringify(profiller);
    expect(metin).not.toContain("★");
    expect(metin).not.toMatch(/\b4\.[89]\b/);
    expect(metin.toLocaleLowerCase("tr-TR")).not.toContain("değerlendirme");
  });

  it("katalog kapağı anlamlı şablon başlığını alt metin olarak taşır", async () => {
    mockSablonHaritasi.mockResolvedValue(
      haritaKur((id) =>
        id === "giyim"
          ? {
              kapaklar: [
                gorsel(
                  "cover",
                  "https://cdn.vixrex.com/category-templates/giyim/cover-1.webp",
                  "Giyim Kapak Seçkisi",
                ),
              ],
            }
          : undefined,
      ),
    );

    const html = renderToStaticMarkup(await TemplateCatalog());

    expect(html).toContain('alt="Giyim Kapak Seçkisi"');
    expect(html).toContain('alt="Dekorasyon"');
    expect(html).toContain("Perakende şablonu →");
    expect(html).not.toContain("data:image/");
  });

  it("katalog kapağı kirli veya boş başlıkta alt metni temiz kategori etiketine düşürür", async () => {
    for (const baslik of ["Butik Örnek Cover 4", "   "]) {
      mockSablonHaritasi.mockResolvedValue(
        haritaKur((id) =>
          id === "butik"
            ? {
                kapaklar: [
                  gorsel(
                    "cover",
                    "https://cdn.vixrex.com/category-templates/butik/cover-1.webp",
                    baslik,
                  ),
                ],
              }
            : undefined,
        ),
      );

      const html = renderToStaticMarkup(await TemplateCatalog());
      expect(html).toContain('alt="Butik"');
    }
  });

  it("şablon haritası boşken katalog bağlantıları korunur ve görsel basmaz", async () => {
    mockSablonHaritasi.mockResolvedValue(new Map());

    const html = renderToStaticMarkup(await TemplateCatalog());

    expect(html).not.toContain("<img");
    for (const kategori of AKTIF_BUSINESS_CATEGORIES) {
      expect(html).toContain(`href="/kesfet/${kategoriUrlParcasi(kategori.id)}"`);
      expect(html).toContain(kategori.label);
    }
  });
});
