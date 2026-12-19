import { describe, expect, it } from "vitest";
import { literalKacislariMetneDonustur } from "../src/lib/sanitize";

describe("literal kacis temizligi", () => {
  it("canli rapordaki cift satir kacisini gercek satir sonuna cevirir", () => {
    const kirli = "İğne oyası ve hırdavat için pek çok seri yer alır.\\n\\nMağazamıza gelerek inceleyebilirsiniz.";
    const temiz = literalKacislariMetneDonustur(kirli);
    expect(temiz).toBe("İğne oyası ve hırdavat için pek çok seri yer alır.\n\nMağazamıza gelerek inceleyebilirsiniz.");
    expect(temiz).not.toContain("\\n");
  });

  it("tek satir alanda literal kacis temizlenince bosluklu metin kalir", () => {
    const kirli = "Pek çok seri yer alır.\\n\\nMağazamıza gelin.";
    const tekSatir = literalKacislariMetneDonustur(kirli).replace(/\s+/g, " ").trim();
    expect(tekSatir).toBe("Pek çok seri yer alır. Mağazamıza gelin.");
  });

  it("veritabanindaki eski kirli metin paragraf olarak bolunebilir", () => {
    const kirli = "Ilk paragraf.\\n\\nIkinci paragraf.";
    const paragraflar = literalKacislariMetneDonustur(kirli)
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    expect(paragraflar).toEqual(["Ilk paragraf.", "Ikinci paragraf."]);
  });

  it("literal kacis olmayan metni degistirmez", () => {
    const temiz = "Temiz ve net bir aciklama.";
    expect(literalKacislariMetneDonustur(temiz)).toBe(temiz);
  });
});
