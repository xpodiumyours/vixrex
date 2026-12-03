import { expect, it, vi } from "vitest";
import { kaynakGorselleriniHazirla } from "@/lib/faturaGorsel";
import { gorselAdaylariniSuz } from "@/lib/faturaUrunHazirlama";

const depo = {
  storage: {
    from: () => ({
      upload: async () => ({ error: null }),
      getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://depo.example/${yol}` } }),
    }),
  },
};

it("üretici alan adı dışındaki görsel kaynak-uyumsuz diye reddedilir", async () => {
  const fetcher = vi.fn();
  const sonuc = await kaynakGorselleriniHazirla({
    admin: depo as never,
    slug: "deneme",
    kaynakSayfa: "https://uretici.example/urun",
    adaylar: ["https://pazaryeri.example/urun.jpg"],
    izinliAlanAdlari: ["uretici.example"],
    bagimliliklar: { fetcher: fetcher as never },
  });
  expect(sonuc.reddedilenler).toEqual([
    { kaynakGorsel: "https://pazaryeri.example/urun.jpg", sebep: "kaynak-uyumsuz" },
  ]);
  expect(fetcher).not.toHaveBeenCalled();
});

it("resmiSayfaDogrulandi true oldugunda ozel uretici CDN kabul edilir, dsmcdn.com pazaryeri reddedilir", () => {
  const suzulen = gorselAdaylariniSuz({
    adaylar: [
      "https://cdn.ozel-uretici.com/urun.webp",
      "https://cdn.dsmcdn.com/mnresize/1200/1800/urun.jpg",
    ],
    tespitEdilenAlan: "ozel-uretici.com.tr",
    resmiSayfaDogrulandi: true,
  });
  expect(suzulen).toEqual(["https://cdn.ozel-uretici.com/urun.webp"]);
});

it("alt alan adı üretici alanına aitse reddedilmez, indirilmeye çalışılır", async () => {
  const fetcher = vi.fn(async () => new Response("yok", { status: 500 }));
  const sonuc = await kaynakGorselleriniHazirla({
    admin: depo as never,
    slug: "deneme",
    kaynakSayfa: "https://uretici.example/urun",
    adaylar: ["https://cdn.uretici.example/urun.jpg"],
    izinliAlanAdlari: ["uretici.example"],
    bagimliliklar: { fetcher: fetcher as never },
  });
  expect(fetcher).toHaveBeenCalled();
  expect(sonuc.reddedilenler[0]?.sebep).toBe("erisilemedi");
});
