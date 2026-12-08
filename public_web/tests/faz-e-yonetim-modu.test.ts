import { describe, expect, it } from "vitest";
import { yonetimOnerileriUret } from "@/lib/yonetimOnerileri";

describe("yonetimOnerileriUret — kural motoru", () => {
  it("her şey doluysa öneri yok", () => {
    const oneriler = yonetimOnerileriUret(
      { working_hours: "09:00-18:00", logo_url: "https://x.com/l.png" },
      0,
      0
    );
    expect(oneriler).toEqual([]);
  });

  it("fiyatsız ürün varsa uyarır", () => {
    const oneriler = yonetimOnerileriUret({}, 3, 0);
    expect(oneriler.find((o) => o.id === "urun_fiyat")?.mesaj).toContain("3 ürününde fiyat yok");
  });

  it("çalışma saatleri boşsa uyarır", () => {
    const oneriler = yonetimOnerileriUret({ working_hours: "" }, 0, 0);
    expect(oneriler.some((o) => o.id === "calisma_saatleri")).toBe(true);
  });

  it("logo boşsa uyarır", () => {
    const oneriler = yonetimOnerileriUret({ logo_url: null }, 0, 0);
    expect(oneriler.some((o) => o.id === "logo")).toBe(true);
  });

  it("açıklamasız ürün 3'ten azsa uyarmaz — gürültü yapmaz", () => {
    const oneriler = yonetimOnerileriUret({}, 0, 2);
    expect(oneriler.some((o) => o.id === "urun_aciklama")).toBe(false);
  });
});
