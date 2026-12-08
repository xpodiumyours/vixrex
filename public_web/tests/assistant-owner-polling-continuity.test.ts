import { describe, expect, it } from "vitest";
import {
  handoffAdimDevami,
  ownerChatInitialMessages,
  parseAssistantHandoff,
} from "@/lib/assistantHandoff";
import type { HazirlikRaporu } from "@/lib/vitrinReadiness";

const rapor: HazirlikRaporu = {
  temelTamam: false,
  yuzde: 40,
  doluSayisi: 4,
  toplamSayisi: 10,
  eksikler: [],
  sonrakiAdim: "Hakkımızda metni eklerseniz vitriniz daha güçlü görünür.",
};

const DUZENLEME_ISTEGI =
  "Değiştirmek istediğin yazıya vitrinde tıkla — buradan düzenleriz.";

describe("yarım kalan kurulum adımı sahip sohbetine taşınır", () => {
  it("akış adımı handoff diline çevrilir", () => {
    expect(handoffAdimDevami("location")).toContain("Konum bilgisi");
    expect(handoffAdimDevami("address")).toBe(handoffAdimDevami("location"));
    expect(handoffAdimDevami("publish")).toContain("Yayınlama");
    expect(handoffAdimDevami("share")).toBeNull();
    expect(handoffAdimDevami("bilinmeyen-adim")).toBeNull();
    expect(handoffAdimDevami(null)).toBeNull();
  });

  it("handoff yokken devam cümlesi selamlamanın ardına eklenir", () => {
    const mesajlar = ownerChatInitialMessages(rapor, null, "legal");
    const metinler = mesajlar.map((mesaj) => mesaj.metin);

    expect(metinler[0]).toContain("%40");
    expect(metinler).toContain(
      "Yasal onay adımından kaldığımız yerden devam edelim."
    );
    expect(metinler.at(-1)).toBe(DUZENLEME_ISTEGI);
  });

  it("gerçek handoff varken adım devamı ikinci kez eklenmez", () => {
    const handoff = parseAssistantHandoff({
      version: 1,
      completed_steps: ["name"],
      next_step: "category",
      messages: [
        { role: "assistant", text: "İşletme adını yazalım." },
        { role: "user", text: "Ada Kahve" },
      ],
    });

    const metinler = ownerChatInitialMessages(rapor, handoff, "legal").map(
      (mesaj) => mesaj.metin
    );

    expect(metinler).not.toContain(
      "Yasal onay adımından kaldığımız yerden devam edelim."
    );
    expect(metinler.at(-1)).toBe(DUZENLEME_ISTEGI);
  });
});
