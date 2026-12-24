import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import HakkimizdaPage from "@/app/(site)/hakkimizda/page";
import { GET as kapakGet } from "@/app/(site)/blog/kapak/[slug]/route";
import {
  BLOG_KATEGORILERI,
  ilgiliYazilariBul,
  yayindakiYazilar,
  yaziyiBul,
} from "@/data/blogYazilari";
import { govdeyiBloklaraAyir } from "@/lib/blogIcerik";

const SLUG = "vixrex-muhendislik-ve-dogrulama-disiplini";

const YASAKLI_KELIMELER = [
  "vibe" + " coding",
  "Gem" + "ini",
  "Chat" + "GPT",
  "Open" + "AI",
  "Anth" + "ropic",
  "Cla" + "ude",
  "gpt-",
  "$",
  "U" + "SD",
  "V" + "KN",
  "C:\\Projects",
];

function yorumlariTemizle(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

function yasakliIceripIceremediginiDogrula(metin: string) {
  const kucuk = metin.toLocaleLowerCase("tr-TR");
  for (const yasakli of YASAKLI_KELIMELER) {
    expect(kucuk).not.toContain(yasakli.toLocaleLowerCase("tr-TR"));
  }
}

describe("muhendislik ve dogrulama disiplini sozlesmesi", () => {
  it("yeni blog yazisi yayinda, gecerli kategori ve tarihle bulunur", () => {
    const yazi = yaziyiBul(SLUG);

    expect(yazi).toBeDefined();
    expect(yazi?.yayinda).toBe(true);
    expect(yazi?.durum).toBe("yayinda");
    expect(yazi?.yayinTarihi).toBe("2026-12-24");
    expect(yazi?.guncellemeTarihi).toBe("2026-12-24");
    expect(yazi?.sonKontrolTarihi).toBe("2026-12-24");
    expect(BLOG_KATEGORILERI).toContain(yazi?.kategori);
    expect(yayindakiYazilar().map((aday) => aday.slug)).toContain(SLUG);
  });

  it("ilgili yazilar yalniz yayindaki ve farkli sluglara gider", () => {
    const yazi = yaziyiBul(SLUG);

    expect(yazi).toBeDefined();
    if (!yazi) return;

    const ilgili = ilgiliYazilariBul(yazi);
    expect(ilgili.length).toBeGreaterThan(0);
    expect(ilgili.length).toBeLessThanOrEqual(3);
    expect(new Set(yazi.ilgiliYazilar).size).toBe(yazi.ilgiliYazilar.length);
    expect(yazi.ilgiliYazilar).not.toContain(SLUG);
    for (const aday of ilgili) {
      expect(aday.yayinda).toBe(true);
      expect(aday.slug).not.toBe(SLUG);
    }
  });

  it("kapak rotasi yeni yaziya 200 ve gorsel icerik dondurur", async () => {
    const yanit = await kapakGet(
      new Request("http://localhost/blog/kapak/" + SLUG),
      { params: Promise.resolve({ slug: SLUG }) },
    );

    expect(yanit.status).toBe(200);
    expect(yanit.headers.get("content-type")).toContain("image");
  });

  it("bilinmeyen slug icin kapak rotasi 404 dondurur (negatif)", async () => {
    const yanit = await kapakGet(
      new Request("http://localhost/blog/kapak/olmayan-yazi-slug"),
      { params: Promise.resolve({ slug: "olmayan-yazi-slug" }) },
    );

    expect(yanit.status).toBe(404);
  });

  it("blog govdesi baslik bloklariyla ayrilir ve kilit ifadeleri tasir", () => {
    const yazi = yaziyiBul(SLUG);

    expect(yazi).toBeDefined();
    if (!yazi) return;

    const bloklar = govdeyiBloklaraAyir(yazi.govde);
    const basliklar = bloklar.flatMap((blok) =>
      blok.tur === "h2" ? [blok.metin] : [],
    );

    expect(basliklar.length).toBeGreaterThanOrEqual(3);
    expect(yazi.govde).toContain("dört sütunlu ticari sır koruması");
    expect(yazi.govde).toContain("48 saat");
    expect(yazi.govde).toContain("(GRANT)");
    expect(yazi.govde).toContain("görünmez yapay zekâ");
    expect(yazi.baslik).toContain("mühendislik ve doğrulama disiplini");
  });

  it("HakkimizdaPage dogrulama ifadesini ve yeni blog baglantisini render eder", () => {
    const html = yorumlariTemizle(
      renderToStaticMarkup(createElement(HakkimizdaPage)),
    );

    expect(html).toContain("Aksakal Ticaret kurucu ürün liderliğinde");
    expect(html).toContain("yazılım");
    expect(html).toContain("mühendisliği disiplini, otomatik testler ve bağımsız kalite");
    expect(html).toContain("doğrulama kapılarıyla geliştirilir");
    expect(html).toContain("güvenlik, veri gizliliği ve gerçek ekran");
    expect(html).toContain("Mühendislik ve doğrulama disiplinimizi okuyun");
    expect(html).toContain('href="/blog/' + SLUG + '"');
  });

  it("HakkimizdaPage ciktisi yasakli ifade ve gizli bilgi tasimaz (negatif)", () => {
    const html = yorumlariTemizle(
      renderToStaticMarkup(createElement(HakkimizdaPage)),
    );

    yasakliIceripIceremediginiDogrula(html);
  });

  it("yeni blog yazisi yasakli ifade ve gizli bilgi tasimaz (negatif)", () => {
    const yazi = yaziyiBul(SLUG);

    expect(yazi).toBeDefined();
    if (!yazi) return;

    yasakliIceripIceremediginiDogrula(
      [
        yazi.baslik,
        yazi.ozet,
        yazi.govde,
        yazi.cozduguSoru,
        yazi.urunDogrulamaOrtami ?? "",
        ...yazi.kaynaklar.map((kaynak) => kaynak.baslik + " " + kaynak.url),
        ...yazi.sikSorulanSorular.map((madde) => madde.soru + " " + madde.cevap),
      ].join("\n"),
    );
  });
});
