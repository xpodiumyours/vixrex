import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "../src");
const oku = (yol: string) => readFileSync(resolve(SRC, yol), "utf-8");

describe("fatura ile vitrin oluştur — mevcut ekranlar arası akış ve 4 teknik kilit", () => {
  it("karşılama ekranında Bakınıyorum arkasında Fatura ile Vitrin Oluştur butonu bulunur ve /app/urunler?fatura=1 açar", () => {
    const akis = oku("lib/landingAsistanAkisi.ts");
    const sohbet = oku("components/landing/LandingAsistanSohbeti.tsx");

    expect(akis).toContain('faturaIleBaslik: "Fatura ile Vitrin Oluştur"');
    const bakIdx = sohbet.indexOf('hizliSecenekEtiketi("bakiniyorum")');
    const faturaIdx = sohbet.indexOf("ASISTAN_SAHNE_METINLERI.faturaIleBaslik");
    expect(bakIdx).toBeGreaterThan(-1);
    expect(faturaIdx).toBeGreaterThan(bakIdx);
    expect(sohbet).toContain('fetch("/api/create-draft-store"');
    expect(sohbet).toContain('router.push("/app/urunler?fatura=1")');
  });

  it("create-draft-store idempotent çalışır, IP HMAC kotası uygular ve taslak vitrin + çalışma taslağı kurar", () => {
    const kaynak = oku("app/api/create-draft-store/route.ts");

    expect(kaynak).toContain("renewOwnerSessionFromGuestDevice");
    expect(kaynak).toContain("fingerprintClient(getClientIp(request))");
    expect(kaynak).toContain("consume_assistant_request");
    expect(kaynak).toContain('"create_store_with_token"');
    expect(kaynak).toContain('"get_or_create_working_draft"');
    expect(kaynak).toContain("setOwnerSessionCookie");
    expect(kaynak).toContain("setGuestDeviceCookie");
    expect(kaynak).toContain("is_published: false");
  });

  it("fatura-oku dosya ve tekrar parmak izi kontrolünü kota öncesinde yapar, yayınlanmamış taslakta maks 2 fatura + IP/genel tavan uygular", () => {
    const kaynak = oku("app/api/fatura-oku/route.ts");

    const parmakIziIdx = kaynak.indexOf("belgeParmakIzi(");
    const maksFaturaIdx = kaynak.indexOf("TASLAK_MAKS_FARKLI_FATURA");
    const ipKotaIdx = kaynak.indexOf("fatura_oku_ip:");
    const genelKotaIdx = kaynak.indexOf("fatura_oku_misafir_genel");

    expect(parmakIziIdx).toBeGreaterThan(-1);
    expect(maksFaturaIdx).toBeGreaterThan(-1);
    expect(ipKotaIdx).toBeGreaterThan(parmakIziIdx);
    expect(genelKotaIdx).toBeGreaterThan(parmakIziIdx);
    expect(kaynak).toContain("sahipYetkisi(slug, editToken)");
    expect(kaynak).toContain("oturumCereziniEkle(");
  });

  it("hesaba bağlanmış (user_id dolu) vitrinde eski misafir cihaz çerezi yeni oturum üretemez", () => {
    const kaynak = oku("lib/guestDeviceSession.ts");
    expect(kaynak).toContain('.select("user_id")');
    expect(kaynak).toContain("if (magaza && magaza.user_id)");
  });

  it("tüm fatura ve sahip yayın/yasal/taslak uçları 14 günlük misafir cihaz oturumu yenilemesini destekler", () => {
    for (const yol of [
      "lib/faturaYetki.ts",
      "app/api/fatura-yayinla/route.ts",
      "app/api/products/batch/route.ts",
      "app/api/owner-publish/route.ts",
      "app/api/owner-accept-legal/route.ts",
      "app/api/owner-draft/route.ts",
    ]) {
      expect(oku(yol), yol).toContain("renewOwnerSessionFromGuestDevice");
    }
    expect(oku("app/api/fatura-alisveris-teyit/route.ts")).toContain("sahipYetkisi(");
  });

  it("owner-publish ilk yayında geçici taslak-* slug'ı işletme adına çevirir, esnaf ürün fotoğraflarını eşitler ve çerezleri yeniler", () => {
    const publish = oku("app/api/owner-publish/route.ts");
    const slugYardimci = oku("lib/taslakSlugYenile.ts");

    expect(slugYardimci).toContain('if (!eskiSlug.startsWith("taslak-")) return null');
    expect(slugYardimci).toContain("deleted_store_slugs");
    expect(slugYardimci).toContain('.from("shelf-images")');
    expect(publish).toContain("taslakSluginiYenileVeGorselEsitle");
    expect(publish).toContain("signOwnerSession(");
    expect(publish).toContain("signGuestDeviceBinding(");
    expect(publish).toContain("setOwnerSessionCookie(response");
    expect(publish).toContain("setGuestDeviceCookie(response");
  });

  it("yayınlanmamış vitrinde /app/urunler?fatura=1 otomatik taslak açar ve FaturaIslemSonucu /app paneline aktarır", () => {
    const urunler = oku("app/app/urunler/page.tsx");
    const sonuc = oku("components/owner/FaturaIslemSonucu.tsx");
    const editor = oku("components/owner/VitrinimEditor.tsx");

    expect(urunler).toContain('fetch("/api/create-draft-store"');
    expect(urunler).toContain("storePublished={store.is_published !== false}");
    expect(sonuc).toContain("Vitrini Tamamla ve Yayınla →");
    expect(sonuc).toContain('href="/app/vixrex"');
    expect(editor).toContain("router.push(`/v/${encodeURIComponent(body.slug)}?editor=1`)");
  });
});
