import { describe, expect, it } from "vitest";
import { icBaglantiMi, literalKacislariMetneDonustur, sanitizeHtml } from "../src/lib/sanitize";

// Blog içeriğini esnaf yazıyor ve sayfaya dangerouslySetInnerHTML ile
// basılıyor. Girdi güvenilmez, çıktı herkese görünür — bu testler o
// sınırın bekçisi.

describe("sanitizeHtml — XSS", () => {
  it("script etiketini atar", () => {
    const c = sanitizeHtml('<p>merhaba</p><script>alert(1)</script>');
    expect(c).not.toContain("<script");
    expect(c).toContain("merhaba");
  });

  it("İÇ İÇE GEÇMİŞ script'i atar — eski regex sürümü burada düşüyordu", () => {
    // Regex tek geçişte içteki <script>'i silince geriye çalışan bir
    // <script> kalıyordu. Kütüphane ayrıştırarak çalıştığı için kalmaz.
    const c = sanitizeHtml("<scr<script>ipt>alert(1)</scr</script>ipt>");
    expect(c.toLowerCase()).not.toContain("<script");
  });

  it("satır içi olay yakalayıcıları atar", () => {
    for (const kotu of [
      '<img src=x onerror="alert(1)">',
      '<p onclick="alert(1)">metin</p>',
      "<p ONMOUSEOVER=alert(1)>metin</p>",
      '<a href="#" oNlOaD="alert(1)">bağlantı</a>',
    ]) {
      const c = sanitizeHtml(kotu);
      expect(c.toLowerCase(), kotu).not.toMatch(/on\w+\s*=/);
      expect(c.toLowerCase(), kotu).not.toContain("alert(1)");
    }
  });

  it("javascript: ve data: adreslerini atar", () => {
    for (const kotu of [
      '<a href="javascript:alert(1)">tıkla</a>',
      "<a href=javascript:alert(1)>tıkla</a>",
      '<a href="JaVaScRiPt:alert(1)">tıkla</a>',
      '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">tıkla</a>',
    ]) {
      const c = sanitizeHtml(kotu).toLowerCase();
      expect(c, kotu).not.toContain("javascript:");
      expect(c, kotu).not.toContain("data:text/html");
    }
  });

  it("iframe, object, embed, form ve style atılır", () => {
    const c = sanitizeHtml(
      '<iframe src="x"></iframe><object data="x"></object>' +
        '<embed src="x"><form><input name="a"></form><style>body{display:none}</style>'
    ).toLowerCase();
    for (const e of ["<iframe", "<object", "<embed", "<form", "<input", "<style"]) {
      expect(c, e).not.toContain(e);
    }
  });

  it("style ve id öznitelikleri düşer — sayfa düzeni ele geçirilemez", () => {
    const c = sanitizeHtml('<p style="position:fixed;inset:0" id="kapak">metin</p>');
    expect(c).not.toContain("style=");
    expect(c).not.toContain("id=");
    expect(c).toContain("metin");
  });
});

describe("sanitizeHtml — meşru içerik korunur", () => {
  it("temel biçimlendirme kalır", () => {
    const c = sanitizeHtml(
      "<p>Bir <strong>kalın</strong> ve <em>eğik</em> yazı.</p><ul><li>madde</li></ul>"
    );
    expect(c).toContain("<strong>kalın</strong>");
    expect(c).toContain("<em>eğik</em>");
    expect(c).toContain("<li>madde</li>");
  });

  it("dış bağlantı kalır ve nofollow ugc kazanır", () => {
    const c = sanitizeHtml('<a href="https://example.com">site</a>');
    expect(c).toContain('href="https://example.com"');
    expect(c).toContain('target="_blank"');
    expect(c).toContain("noopener");
    expect(c).toContain("noreferrer");
    expect(c).toContain("nofollow");
    expect(c).toContain("ugc");
  });

  it("iç bağlantılarda nofollow olmaz ve enjekte edilen rel=nofollow temizlenir", () => {
    const goreli = sanitizeHtml(
      '<a href="/v/aksakal-ic-giyim/urun/x" rel="nofollow">ürün</a>'
    );
    expect(goreli).toContain('href="/v/aksakal-ic-giyim/urun/x"');
    expect(goreli).not.toContain("nofollow");
    expect(goreli).not.toContain('target="_blank"');

    const yerel = sanitizeHtml(
      '<a href="/kesfet/yerel/umraniye/ceylanoglu" rel="noopener nofollow">rehber</a>'
    );
    expect(yerel).toContain('href="/kesfet/yerel/umraniye/ceylanoglu"');
    expect(yerel).not.toContain("nofollow");

    const mutlakIc = sanitizeHtml(
      '<a href="https://vixrex.com/v/x" rel="nofollow ugc">vitrin</a>'
    );
    expect(mutlakIc).toContain('href="https://vixrex.com/v/x"');
    expect(mutlakIc).not.toContain("nofollow");
    expect(mutlakIc).not.toContain("ugc");
  });

  it("protocol-relative //evil.com ve boş href span olarak düşer", () => {
    const proto = sanitizeHtml('<a href="//evil.com/phish">tıkla</a>');
    expect(proto).not.toContain("<a");
    expect(proto).not.toContain("href");
    expect(proto).not.toContain("evil.com");
    expect(proto).toContain("tıkla");

    const bos = sanitizeHtml('<a href="   ">boş</a>');
    expect(bos).not.toContain("<a");
    expect(bos).not.toContain("href");
    expect(bos).toContain("boş");
  });

  it("icBaglantiMi iç ve dış adresleri doğru ayırır", () => {
    expect(icBaglantiMi("/v/aksakal-ic-giyim/urun/x")).toBe(true);
    expect(icBaglantiMi("/kesfet/yerel/umraniye/ceylanoglu")).toBe(true);
    expect(icBaglantiMi("#iletisim")).toBe(true);
    expect(icBaglantiMi("https://vixrex.com/v/x")).toBe(true);
    expect(icBaglantiMi("https://www.vixrex.com/v/x")).toBe(true);
    expect(icBaglantiMi("http://localhost/v/x")).toBe(true);
    expect(icBaglantiMi("//evil.com")).toBe(false);
    expect(icBaglantiMi("/\\evil.com")).toBe(false);
    expect(icBaglantiMi("/\\/evil.com")).toBe(false);
    expect(icBaglantiMi("\\/evil.com")).toBe(false);
    expect(icBaglantiMi("")).toBe(false);
    expect(icBaglantiMi("https://user:pass@vixrex.com/v/x")).toBe(false);
    expect(icBaglantiMi("https://vixrex.com.evil.com/x")).toBe(false);
    expect(icBaglantiMi("https://evilvixrex.com/x")).toBe(false);
    expect(icBaglantiMi("https://example.com")).toBe(false);
    expect(icBaglantiMi("javascript:alert(1)")).toBe(false);
    expect(icBaglantiMi("java\tscript:alert(1)")).toBe(false);
  });

  it("ters-slash ve kontrol karakterli şemalar nofollowsuz <a> veya boş <a> bırakmaz", () => {
    for (const kotuHref of [
      "/\\evil.com",
      "/\\/evil.com",
      "\\/evil.com",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
    ]) {
      const c = sanitizeHtml(`<a href="${kotuHref}">tıkla</a>`);
      expect(c, kotuHref).not.toContain("<a");
      expect(c, kotuHref).not.toContain("href");
      expect(c, kotuHref).toContain("tıkla");
    }
  });

  it("vixrex.com benzeri sahte alan adları dış bağlantı olarak nofollow ugc alır", () => {
    for (const sahte of [
      "https://vixrex.com.evil.com/x",
      "https://evilvixrex.com/x",
    ]) {
      const c = sanitizeHtml(`<a href="${sahte}">bak</a>`);
      expect(c, sahte).toContain(`href="${sahte}"`);
      expect(c, sahte).toContain('target="_blank"');
      expect(c, sahte).toContain('rel="noopener noreferrer nofollow ugc"');
    }
  });

  it("mailto ve tel bağlantıları kalır", () => {
    expect(sanitizeHtml('<a href="mailto:a@b.com">yaz</a>')).toContain("mailto:");
    expect(sanitizeHtml('<a href="tel:+905551234567">ara</a>')).toContain("tel:");
  });

  it("izinsiz etiketin içindeki yazı kaybolmaz", () => {
    const c = sanitizeHtml("<div><span>görünmeli</span></div>");
    expect(c).toContain("görünmeli");
  });

  it("boş girdi boş döner", () => {
    expect(sanitizeHtml("")).toBe("");
  });
});

describe("literalKacislariMetneDonustur", () => {
  it("literal \\n dizilerini gercek satir sonuna cevirir", () => {
    expect(literalKacislariMetneDonustur("merhaba\\n\\ndunya")).toBe("merhaba\n\ndunya");
  });

  it("literal \\r\\n dizilerini gercek satir sonuna cevirir", () => {
    expect(literalKacislariMetneDonustur("satir1\\r\\nsatir2")).toBe("satir1\nsatir2");
  });

  it("literal \\t dizisini bosluga cevirir", () => {
    expect(literalKacislariMetneDonustur("kolon\\tdeger")).toBe("kolon deger");
  });

  it("gercek satir sonlarini bozmaz", () => {
    expect(literalKacislariMetneDonustur("a\n\nb")).toBe("a\n\nb");
  });

  it("normal metni degistirmez", () => {
    expect(literalKacislariMetneDonustur("Aymira Tuhafiye")).toBe("Aymira Tuhafiye");
  });

  it("bos metinde bos doner", () => {
    expect(literalKacislariMetneDonustur("")).toBe("");
  });

  it("karisik literal kacislari temizler", () => {
    expect(literalKacislariMetneDonustur("bir\\n\\nikinci\\r\\nucuncu")).toBe("bir\n\nikinci\nucuncu");
  });
});
