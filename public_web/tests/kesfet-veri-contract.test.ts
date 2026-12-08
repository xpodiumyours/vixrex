import { describe, expect, it } from "vitest";
import { EXPLORE_STORE_SELECT } from "@/lib/publicStoreSelect";
import {
  kategoriUrlParcasi,
  kategoriUrlParcasindanCoz,
  BUSINESS_CATEGORIES,
} from "@/lib/businessCategories";
import { kategoriVitrinleriniGetir } from "@/lib/explore";

describe("Kesfet veri katmani", () => {
  it("secim listesi acik listedir ve joker icermez", () => {
    expect(EXPLORE_STORE_SELECT).not.toContain("*");
    expect(EXPLORE_STORE_SELECT.split(",").length).toBeGreaterThan(5);
  });

  it("user_id, edit_token ve storefront_kind secim listesinde yer almaz", () => {
    const kolonlar = EXPLORE_STORE_SELECT.split(",").map((k) => k.trim());
    expect(kolonlar).not.toContain("user_id");
    expect(kolonlar).not.toContain("edit_token");
    expect(kolonlar).not.toContain("storefront_kind");
  });

  it("kart icin gereken kolonlar secim listesinde yer alir", () => {
    const kolonlar = EXPLORE_STORE_SELECT.split(",").map((k) => k.trim());
    for (const gerekli of [
      "slug",
      "name",
      "kategori",
      "shelf_image_url",
      "province_name",
      "district_name",
      "is_demo",
    ]) {
      expect(kolonlar).toContain(gerekli);
    }
  });
});

describe("kategori adres parcalari", () => {
  it("alt cizgi yerine tire uretir", () => {
    expect(kategoriUrlParcasi("kafe_lokanta")).toBe("kafe-lokanta");
    expect(kategoriUrlParcasi("butik")).toBe("butik");
  });

  it("19 kanonik kimligin tamami kayipsiz cozulur", () => {
    for (const kategori of BUSINESS_CATEGORIES) {
      const parca = kategoriUrlParcasi(kategori.id);
      expect(kategoriUrlParcasindanCoz(parca)?.id).toBe(kategori.id);
    }
  });

  it("bilinmeyen parca null doner", () => {
    expect(kategoriUrlParcasindanCoz("boyle-bir-kategori-yok")).toBeNull();
  });
});

describe("kategori sayfasi yayin dayanikliligi", () => {
  it("veri kaynagina ulasilamazsa bos liste doner", async () => {
    const sonuc = await kategoriVitrinleriniGetir("giyim", async () => {
      throw new Error("gecici baglanti hatasi");
    });

    expect(sonuc).toEqual([]);
  });
});
