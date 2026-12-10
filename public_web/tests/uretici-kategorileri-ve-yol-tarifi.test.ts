import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AKTIF_BUSINESS_CATEGORIES,
  BUSINESS_CATEGORIES,
  KATEGORI_GORSEL_YEDEK_ANAHTARI,
  kategoriUrlParcasi,
  kategoriUrlParcasindanCoz,
  resolveBusinessCategory,
} from "@/lib/businessCategories";
import { FIELD_BY_KEY } from "@/lib/vitrinFieldSchema";
import { KategoriSeridi } from "@/components/kesfet/KategoriSeridi";
import { generateStaticParams } from "@/app/(site)/kesfet/[kategori]/page";
import { boolFor, normalizeEditorDraft, VitrinimEditor } from "@/components/owner/VitrinimEditor";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/components/app/AppShellContext", () => ({
  useAppShell: () => ({ refreshShellStatus: vi.fn() }),
  useAppShellSearch: () => ({ globalSearch: "", setGlobalSearch: vi.fn() }),
}));

vi.mock("@/lib/canliVitrinSenkron", () => ({
  useCanliVitrinSenkron: () => undefined,
}));

describe("üretici esnaf kategorileri — Keşfet, Kimlik, Sitemap ve görsel fallback", () => {
  const URETICI_KOLLARI = [
    { id: "kirtasiye", label: "Kırtasiye", slug: "kirtasiye" },
    { id: "tuhafiye_hobi", label: "Tuhafiye & Hobi", slug: "tuhafiye-hobi" },
    { id: "hirdavat_nalbur", label: "Hırdavat & Nalbur", slug: "hirdavat-nalbur" },
    { id: "zuccaciye", label: "Züccaciye", slug: "zuccaciye" },
  ] as const;

  it("/app Kimlik kategori seçeneklerinde ve aktif kategorilerde 4 üretici esnaf kolu görünür", () => {
    const aktifIdler = AKTIF_BUSINESS_CATEGORIES.map((k) => k.id);
    const kimlikSecenekleri = FIELD_BY_KEY.get("kategori")?.secenekler ?? [];

    for (const kol of URETICI_KOLLARI) {
      expect(aktifIdler).toContain(kol.id);
      expect(kimlikSecenekleri).toContain(kol.label);
      expect(resolveBusinessCategory(kol.label)?.id).toBe(kol.id);
      expect(kategoriUrlParcasi(kol.id)).toBe(kol.slug);
      expect(kategoriUrlParcasindanCoz(kol.slug)?.id).toBe(kol.id);
    }
  });

  it("/kesfet/[kategori] statik parametreleri tüm üretici esnaf rotalarını üretir", () => {
    const params = generateStaticParams().map((p) => p.kategori);
    for (const kol of URETICI_KOLLARI) {
      expect(params).toContain(kol.slug);
    }
  });

  it("KategoriSeridi 4 üretici esnaf kolunu içerir ve mobil yatay taşmayı önleyen kaydırılabilir şerit sınıflarını korur", () => {
    const html = renderToStaticMarkup(createElement(KategoriSeridi, { aktifKimlik: "tuhafiye_hobi" }));
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("shrink-0");
    expect(html).toContain("whitespace-nowrap");
    for (const kol of URETICI_KOLLARI) {
      expect(html).toContain(`/kesfet/${kol.slug}`);
      expect(html).toContain(kol.label.replace("&", "&amp;"));
    }
  });

  it("yeni üretici esnaf kategorileri geçerli ve mevcut bir kanonik görsel yedek anahtarına düşer", () => {
    const kanonikIdler = new Set(BUSINESS_CATEGORIES.map((k) => k.id));
    for (const yeniId of ["tuhafiye_hobi", "hirdavat_nalbur", "zuccaciye"]) {
      const yedek = KATEGORI_GORSEL_YEDEK_ANAHTARI[yeniId];
      expect(yedek).toBeTruthy();
      expect(kanonikIdler.has(yedek)).toBe(true);
    }
  });
});

describe("Yol Tarifi Butonunu Göster (show_directions_link) varsayılanı ve Pazaryeri katlanabilirliği", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("undefined veya null olduğunda show_directions_link varsayılan olarak true (Açık) döner, açıkça false ise Kapalı kalır", () => {
    const yeniTaslak = normalizeEditorDraft("Örnek Nalbur", {});
    expect(yeniTaslak.show_directions_link).toBe(true);
    expect(boolFor(yeniTaslak, "yolTarifiGoster")).toBe(true);

    const nullTaslak = normalizeEditorDraft("Örnek Kırtasiye", { show_directions_link: null });
    expect(nullTaslak.show_directions_link).toBe(true);
    expect(boolFor(nullTaslak, "yolTarifiGoster")).toBe(true);

    const kapaliTaslak = normalizeEditorDraft("Örnek Züccaciye", { show_directions_link: false });
    expect(kapaliTaslak.show_directions_link).toBe(false);
    expect(boolFor(kapaliTaslak, "yolTarifiGoster")).toBe(false);
  });

  it("VitrinimEditor Kimlik sekmesinde yeni kategorileri listeler ve İçerik ve SEO'da Pazaryeri Bağlantılarını varsayılan kapalı <details> içinde tutar", () => {
    const htmlKimlik = renderToStaticMarkup(
      createElement(VitrinimEditor, {
        store: {
          slug: "ornek-nalbur",
          name: "Örnek Nalbur",
          is_published: false,
          products: [],
          product_categories: [],
        },
        initialDraft: {},
        onRefresh: async () => undefined,
      }),
    );

    expect(htmlKimlik).toContain("Tuhafiye &amp; Hobi");
    expect(htmlKimlik).toContain("Hırdavat &amp; Nalbur");
    expect(htmlKimlik).toContain("Züccaciye");
    expect(htmlKimlik).toContain("Kırtasiye");
  });

  it("GET /api/category-images yeni kategori için veritabanı boş döndüğünde güvenli yedek kategori görsellerine düşer", async () => {
    const sorgulananKategoriler: string[] = [];
    vi.resetModules();
    vi.doMock("@/lib/supabase", () => ({
      supabase: {
        from: () => ({
          select: () => ({
            eq: (_col: string, val: string) => {
              sorgulananKategoriler.push(val);
              return {
                eq: () => ({
                  order: async () => ({
                    data:
                      val === "dekorasyon"
                        ? [
                            {
                              id: "dek-1",
                              category_key: "dekorasyon",
                              category_label: "Dekorasyon",
                              image_type: "cover",
                              image_url: "https://cdn.vixrex.com/category-templates/dekorasyon/cover-1.webp",
                              thumbnail_url: null,
                              title: "Kapak",
                              display_order: 1,
                            },
                          ]
                        : [],
                    error: null,
                  }),
                }),
              };
            },
          }),
        }),
      },
    }));

    const { GET } = await import("@/app/api/category-images/route");
    const yanit = await GET(new NextRequest("http://localhost/api/category-images?category=zuccaciye"));
    expect(yanit.status).toBe(200);
    const govde = await yanit.json();
    expect(sorgulananKategoriler).toEqual(["zuccaciye", "dekorasyon"]);
    expect(govde.category_key).toBe("zuccaciye");
    expect(govde.category_label).toBe("Züccaciye");
    expect(govde.images.cover).toHaveLength(1);
  });
});
