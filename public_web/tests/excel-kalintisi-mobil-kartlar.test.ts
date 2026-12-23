import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

vi.mock("@/lib/canliVitrinSenkron", () => ({
  useCanliVitrinSenkron: () => {},
}));

import CerezPolitikasiPage from "@/app/cerez-politikasi/page";
import BulkProductUpload, {
  BulkProductReviewList,
} from "@/components/owner/BulkProductUpload";
import { VitrinimEditor } from "@/components/owner/VitrinimEditor";
import type { OwnerProduct } from "@/components/owner/OwnerProductManager";

function elemanlariTopla(dugum: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(dugum)) return dugum.flatMap(elemanlariTopla);
  if (!isValidElement<Record<string, unknown>>(dugum)) return [];
  return [dugum, ...elemanlariTopla(dugum.props.children as ReactNode)];
}

const ONIZLEME_URUNLERI = [
  {
    name: "Cam Bardak",
    description: "El yapımı cam bardak",
    price_text: "120",
    category: "Mutfak",
    stockStatus: "Mevcut",
    imageUrls: [],
    _raw: {},
    _rowIndex: 2,
  },
  {
    name: "Hasır Sepet",
    description: "Doğal hasır sepet",
    price_text: "250",
    category: "Ev",
    stockStatus: "Son birkaç adet",
    imageUrls: [],
    _raw: {},
    _rowIndex: 3,
  },
];

const YAYINDA_URUN: OwnerProduct = {
  id: "urun-1",
  slug: "cam-bardak",
  name: "Cam Bardak",
  description: "El yapımı cam bardak",
  price_text: "120 TL",
  image_urls: null,
  category_id: null,
  stock_status: "Mevcut",
  stock_quantity: 3,
  is_active: true,
  is_visible: true,
  source_type: "manual",
};

const KVKK_CEREZ_ANAHTARLARI = [
  "Çerez ve Yerel Depolama Politikası",
  "vixrex_owner_session",
  "vixrex_guest_device",
  "vixrex_cookie_consent",
  "_ga, _ga_*, _gid, _gat",
  "OneSignalSDK*",
  "14 gün",
  "34762",
  "Çerez Tercihlerimi Düzenle",
] as const;

describe("Excel kalıntısı mobil kart dönüşümü", () => {
  it("çerez politikası mobil kart listesini üretir, border-collapse bırakmaz ve KVKK anahtarlarını korur", () => {
    const html = renderToStaticMarkup(createElement(CerezPolitikasiPage));

    expect(html).toContain("mt-4 space-y-3 sm:hidden");
    expect(html).toContain(
      "hidden overflow-x-auto rounded-2xl border border-lp-border bg-lp-surface sm:block",
    );
    expect(html).not.toContain("border-collapse");
    expect(html).not.toContain("min-w-[680px]");
    for (const anahtar of KVKK_CEREZ_ANAHTARLARI) {
      expect(html).toContain(anahtar);
    }
  });

  it("vitrin editörü Excel hücre ayracını bırakır ve ayrık kart ızgarası üretir", () => {
    const html = renderToStaticMarkup(
      createElement(VitrinimEditor, {
        store: {
          slug: "test-vitrin",
          name: "Test Vitrini",
          is_published: true,
          products: [YAYINDA_URUN],
          product_categories: [],
        },
        initialDraft: {},
        onRefresh: async () => {},
      }),
    );

    expect(html).not.toContain("nth-child(odd)");
    expect(html).toContain("grid gap-4 p-4 min-[901px]:grid-cols-2");
    expect(html).toContain(
      "rounded-2xl border border-lp-border bg-lp-surface p-5 transition hover:border-[#57B7FF]/40",
    );
    expect(html).toContain("Vitrinimi Ürünlerime Göre Yenile");
  });

  it("toplu ürün yükleme bileşeni hatasız render olur", () => {
    const html = renderToStaticMarkup(
      createElement(BulkProductUpload, {
        storeSlug: "test-vitrin",
        categories: [],
        onUploaded: async () => {},
      }),
    );

    expect(html).toContain("Toplu Ürün Yükleme");
  });

  it("önizleme listesi sm:hidden mobil kartları çizer ve karttaki ✕ düğmesi onRemove(index) tetikler", () => {
    const onRemove = vi.fn();
    const html = renderToStaticMarkup(
      createElement(BulkProductReviewList, {
        urunler: ONIZLEME_URUNLERI,
        onRemove,
      }),
    );
    expect(html).toContain("sm:hidden");
    expect(html).toContain("Cam Bardak");
    expect(html).toContain("Hasır Sepet");
    expect(html).toContain("Son birkaç adet");

    const agac = BulkProductReviewList({
      urunler: ONIZLEME_URUNLERI,
      onRemove,
    });
    const silDugmeleri = elemanlariTopla(agac).filter(
      (el) =>
        el.type === "button" &&
        el.props.children === "✕" &&
        el.props.title === "Kaldır",
    );
    expect(silDugmeleri).toHaveLength(4);
    const ikinciUrunDugmesi = silDugmeleri.find(
      (el) => el.props["aria-label"] === "Hasır Sepet ürününü kaldır",
    );
    expect(ikinciUrunDugmesi).toBeDefined();
    (ikinciUrunDugmesi?.props.onClick as () => void)();
    expect(onRemove).toHaveBeenCalledWith(1);
  });
});
