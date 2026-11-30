import { readFileSync } from "fs";
import { resolve } from "path";
import { describe, expect, it } from "vitest";

const oku = (p: string) => readFileSync(resolve(__dirname, p), "utf8");
const panel = oku("../src/app/v/[slug]/OwnerAssistantPanel.tsx");
const top = oku("../src/app/v/[slug]/components/ChatTopBar.tsx");
const balon = oku("../src/app/v/[slug]/components/SpotlightGuide.tsx");

describe("mobil sahiplik asistanı — sabit alt mesaj balonu yok, açılır sohbet + yüzen ikon var", () => {
  it("mobilde altta sürekli sabit duran mesaj balonu kaldırılmıştır", () => {
    expect(panel).not.toContain('data-vixrex-mobile-dock="true"');
    expect(panel).not.toContain("mobilTutamakBasla");
    expect(panel).toContain("!yuzey.telefonCubugu");
  });

  it("sohbet paneli kapalıyken sağ altta süzülen Vixrex asistan ikonu görünür ve tıklanınca sohbeti açar", () => {
    expect(panel).toContain('aria-label="Vixrex Asistanı Aç"');
    expect(panel).toContain('<VixrexAvatar size={72} variant="fab" decorative />');
    expect(panel).toContain("setMobilGecmisAcik(true)");
  });

  it("tıkla-düzenle uçuşan rehber (SpotlightGuide) köşe maskotu korunur", () => {
    expect(balon).toContain("<VixrexAvatar size={22} decorative />");
    expect(panel).toContain("<SpotlightGuide");
  });

  it("aşağı sürükleme açık sohbet panelini kapatır", () => {
    expect(top).toContain("olay.clientY - baslangic > 28");
    expect(top).toContain("onKapat()");
    expect(top).toContain('aria-label="Sohbet geçmişini küçültmek için aşağı çek"');
  });

  it("mobil geçmiş ayrı state'tir; masaüstü acik davranışı korunur", () => {
    expect(panel).toContain("mobilGecmisAcik");
    expect(panel).toContain("(masaustu ? acik : mobilGecmisAcik || haritaAcik)");
    expect(panel).toContain("vixrex-owner-assistant-shell fixed");
    expect(panel).toContain("lg:w-[var(--owner-rail-w)]");
  });

  it("mobil geçmiş ile masaüstü aynı tek gövdeyi kullanır", () => {
    expect(panel).toContain('data-vixrex-tek-govde="true"');
    expect(panel).not.toContain('data-vixrex-desktop-tabs="true"');
    expect(panel).not.toContain('data-vixrex-mobile-details="true" className=');
  });

  it("genişletilmiş mobil başlıkta canonical maskot sağdadır", () => {
    expect(top).toContain("order-4 relative shrink-0 sm:order-1");
    expect(top).toContain("<VixrexAvatar size={38} halo decorative />");
  });

  it("alan seçimi mobilde büyük geçmiş panelini zorla açmaz", () => {
    expect(panel).toContain("setMobilGecmisAcik(false)");
    expect(panel).toContain('window.matchMedia("(min-width: 640px)")');
  });
});

describe("mobil spotlight klavyeyi biliyor", () => {
  it("pencere değil görünen alan ölçülür", () => {
    expect(balon).toContain("window.visualViewport");
    expect(balon).toContain("gv?.offsetTop");
  });

  it("klavye açılıp kapanınca yeniden konumlanır", () => {
    expect(balon).toContain(
      'window.visualViewport?.addEventListener("resize", konumuGuncelle)',
    );
    expect(balon).toContain(
      'window.visualViewport?.removeEventListener("resize", konumuGuncelle)',
    );
  });

  it("yüksekliği tahmin etmez, gerçek boyunu ölçer", () => {
    expect(balon).toContain("balonRef");
    expect(balon).toContain("setBalonYukseklik");
  });

  it("altına/üstüne sığmıyorsa görünen bandın dibine sabitlenir", () => {
    expect(balon).toContain("const altaSigar");
    expect(balon).toContain("const usteSigar");
    expect(balon).toContain("balonUst = bandAlt - 8 - yukseklik");
  });

  it("balon görünen bandın üstünden taşmaz", () => {
    expect(balon).toContain("balonUst = Math.max(bandUst + 8, balonUst)");
  });

  it("dibe sabitlenmiş balonda ok çizilmez", () => {
    expect(balon).toContain('const okGorunur = balonYeri !== "sabit"');
    expect(balon).toContain("{okGorunur && (");
  });
});
