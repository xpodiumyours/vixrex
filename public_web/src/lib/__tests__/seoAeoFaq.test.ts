import { describe, expect, it } from "vitest";
import {
  buildFaqPageJsonLd,
  buildWebPageSpeakableJsonLd,
} from "../seoAeoFaq";

describe("seoAeoFaq JSON-LD builders", () => {
  it("FAQPage ve SpeakableSpecification alanlarini dogru kurar", () => {
    const faq = buildFaqPageJsonLd({
      pageUrl: "https://vixrex.com/yardim",
      pageName: "Vixrex Yardım",
      items: [{ question: "Soru?", answer: "Cevap." }],
    });
    const page = buildWebPageSpeakableJsonLd({
      pageUrl: "https://vixrex.com/yardim",
      name: "Vixrex Yardım",
      description: "Açıklama",
      speakableCssSelectors: ["h1", "#sss-baslik"],
    });

    expect(faq["@type"]).toBe("FAQPage");
    expect(faq.mainEntity).toEqual([
      {
        "@type": "Question",
        name: "Soru?",
        acceptedAnswer: { "@type": "Answer", text: "Cevap." },
      },
    ]);
    expect(page.speakable).toEqual({
      "@type": "SpeakableSpecification",
      cssSelector: ["h1", "#sss-baslik"],
    });
  });

  it("bos speakable secicilerinde speakable alani eklemez", () => {
    const page = buildWebPageSpeakableJsonLd({
      pageUrl: "https://vixrex.com/x",
      name: "X",
      description: "D",
      speakableCssSelectors: ["", "   "],
    });

    expect("speakable" in page).toBe(false);
  });

  it("faq sayfa kimligini ve dilini korur", () => {
    const faq = buildFaqPageJsonLd({
      pageUrl: "https://vixrex.com/blog/ornek",
      pageName: "Ornek",
      items: [],
    });

    expect(faq["@id"]).toBe("https://vixrex.com/blog/ornek#faq");
    expect(faq.inLanguage).toBe("tr-TR");
    expect(faq.mainEntity).toEqual([]);
  });
});
