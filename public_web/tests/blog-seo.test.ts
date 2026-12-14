import { describe, expect, it } from "vitest";
import {
  blogKelimeSayisi,
  blogSeoAnalizi,
  duzMetinCikar,
} from "@/lib/blogSeo";

describe("Flutter ve web ortak blog SEO ölçütleri", () => {
  it("tam içerik için Flutter ile aynı 95 puanı üretir", () => {
    const content = `İstanbul saç bakımı ${"faydalı içerik ".repeat(300)}`;
    const result = blogSeoAnalizi({
      title: "İstanbul saç bakımı için kapsamlı rehber",
      summary:
        "İstanbul'da saç bakımı yaptırmadan önce bilmeniz gereken temel noktaları bu rehberde topladık.",
      content,
      topic: "saç bakımı",
      city: "İstanbul",
      hasCover: true,
    });

    expect(result).toEqual({ score: 95, recommendations: [] });
  });

  it("boş yazıda puan vermez ve eksikleri açıkça söyler", () => {
    const result = blogSeoAnalizi({
      title: "",
      summary: "",
      content: "",
      topic: "",
      city: "",
      hasCover: false,
    });

    expect(result.score).toBe(0);
    expect(result.recommendations).toHaveLength(5);
  });
});

describe("duzMetinCikar ve HTML-arındırılmış kelime sayımı", () => {
  it("yoğun HTML etiketleri ve link öznitelikleri kelime sayısını şişirmez", () => {
    const html =
      '<h2>Başlık</h2><p>İlk <a href="https://vixrex.com/urun/uzun-slug-kelimeler" title="extra">ikinci</a> kelime</p><ul><li>üçüncü</li><li>dördüncü</li></ul>';
    expect(duzMetinCikar(html)).toBe("Başlık İlk ikinci kelime üçüncü dördüncü");
    expect(blogKelimeSayisi(html)).toBe(6);
  });

  it("kapanmayan küçüktür işaretinde metni yutmaz", () => {
    expect(duzMetinCikar("5 < 10 oranı")).toBe("5 < 10 oranı");
    expect(blogKelimeSayisi("5 < 10 oranı")).toBe(4);
    expect(duzMetinCikar("5 < 10 ve 20 > 15 sonucu")).toBe(
      "5 < 10 ve 20 > 15 sonucu"
    );
    expect(duzMetinCikar("5<x <p>devam</p>")).toBe("5<x devam");
  });

  it("temel HTML entity karakterlerini çözer", () => {
    expect(
      duzMetinCikar(
        "<p>Ali&nbsp;Veli &amp; &quot;Test&quot; &#39;A&#39; &#x27;B&#x27;</p>"
      )
    ).toBe(`Ali Veli & "Test" 'A' 'B'`);
  });

  it("karşılaştırma ifadelerini, style/script bloklarını ve iç içe yorumları doğru işler", () => {
    expect(duzMetinCikar("<p>Değer x<y olduğu durumda z>w olur</p>")).toBe(
      "Değer x<y olduğu durumda z>w olur"
    );
    expect(
      duzMetinCikar("<p>Merhaba</p><style>body{color:red}</style><p>Dünya</p>")
    ).toBe("Merhaba Dünya");
    expect(
      duzMetinCikar("<p>Bir</p><script>alert('gizli')</script><p>İki</p>")
    ).toBe("Bir İki");
    expect(duzMetinCikar("<!-- gizli yorum <p>saklı</p> -->Gerçek metin")).toBe(
      "Gerçek metin"
    );
  });

  it("URL özniteliği içindeki hedef kelimeyi içerik eşleşmesi saymaz", () => {
    const result = blogSeoAnalizi({
      title: "Kadın giyim modelleri ve yeni sezon rehberi",
      summary:
        "Kadın giyim koleksiyonunda kumaş seçimi ve bakım önerilerini bu rehberde bulabilirsiniz.",
      content: `<p>${"kaliteli kumaş seçimi ".repeat(160)}<a href="https://vixrex.com/sac-bakimi">buraya tıklayın</a></p>`,
      topic: "saç bakımı",
      city: "",
      hasCover: true,
    });

    expect(result.recommendations).toContain(
      "Hedef kelimeyi (“saç bakımı”) başlıkta veya içerikte kullanın."
    );
  });
});
