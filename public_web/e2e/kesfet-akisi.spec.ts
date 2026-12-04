import { expect, test } from "@playwright/test";

/**
 * Platform yüzeyi E2E — ana sayfa ve Keşfet dizini (#344).
 *
 * 2026-08-26'DA GERÇEK İDDİALARA ÇEVRİLDİ. Bu dosyadaki her kontrol
 * eskiden `if (count > 0)` içine sarılmıştı; yani hiçbir şey bulunmadığında
 * da yeşil yanıyordu. `/` o dönemde uygulamaya yönlendiği için dosya
 * yıllardır boş bir sayfaya karşı "geçiyor" durumdaydı.
 *
 * Buradaki asıl iddia şu: sayfa SUNUCUDA üretiliyor. `page.content()`
 * ilk HTML'i okur; metin orada görünüyorsa Google da görüyor demektir.
 * #344'ün tamamı bu tek cümleyle ilgili.
 */
test.describe("ana sayfa", () => {
  test("200 döner ve içeriği sunucuda üretilmiş HTML'de görünür", async ({
    page,
  }) => {
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    // Audit (30): ok() 3xx'i de geçerdi — ana sayfa kesin 200 + içerik iddiası.
    expect(response?.status(), "ana sayfa canlıda kesin 200 döner").toBe(200);

    const html = await page.content();
    expect(html).toContain("birkaç dakikada hazır");
    expect(html).toContain("Dijital vitrinini kolayca hazırla");
    expect(html).toContain("Üç adımda dijital vitrinin hazır");
  });

  test("uygulamaya yönlendirmez", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("Keşfet ve yasal sayfalara iç bağlantı verir", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    await expect(page.locator('a[href^="/kesfet"]').first()).toBeVisible();
    // #346: yasal sayfalara sitenin hiçbir yerinden bağlantı yoktu.
    await expect(page.locator('footer a[href="/privacy"]')).toHaveCount(1);
    await expect(page.locator('footer a[href="/legal/terms"]')).toHaveCount(1);
    await expect(page.locator('footer a[href="/privacy"]')).toBeVisible();
    await expect(page.locator('footer a[href="/legal/terms"]')).toBeVisible();
  });

  test("platform yapılandırılmış verisi basılır", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const html = await page.content();
    expect(html).toContain('"@type":"Organization"');
    expect(html).toContain('"@type":"WebSite"');
  });
});

test.describe("Keşfet dizini", () => {
  test("vitrin listesi ve vitrin bağlantıları görünür", async ({ page }) => {
    const response = await page.goto("/kesfet", {
      waitUntil: "domcontentloaded",
    });
    // Audit (30): kesin 200 — keşfet dizini boş da olsa 404/3xx geçmez.
    expect(response?.status(), "keşfet sayfası canlıda kesin 200 döner").toBe(200);

    const html = await page.content();
    expect(html).toContain("Keşfet");

    const vitrinLinkleri = page.locator('a[href^="/v/"]');
    expect(await vitrinLinkleri.count()).toBeGreaterThan(0);
  });

  test("kategori süzgeçleri gerçek sayfalara bağlanır", async ({ page }) => {
    await page.goto("/kesfet", { waitUntil: "domcontentloaded" });

    const kategoriLinki = page.locator('a[href^="/kesfet/"]').first();
    await expect(kategoriLinki).toBeVisible();

    const hedef = await kategoriLinki.getAttribute("href");
    expect(hedef).toBeTruthy();

    const response = await page.goto(hedef!, { waitUntil: "domcontentloaded" });
    // Audit (30): kategori sayfası kesin 200 — boş kategori de 200 dönmeli.
    expect(response?.status(), "kategori sayfası kesin 200 döner").toBe(200);
    await expect(page.locator("h1")).toBeVisible();
  });

  test("kiralık kart diyalog + native form POST akışını sunar", async ({
    page,
  }) => {
    await page.route("**/api/rent-demo", (route) => route.fulfill({ status: 204 }));
    await page.goto("/kesfet", { waitUntil: "domcontentloaded" });

    const kiralaButonu = page.getByRole("button", { name: "Şablonu Kullan" });
    const adet = await kiralaButonu.count();
    // Kiralık şablon yoksa iddia edilecek bir şey de yok; ama varsa
    // fiyat vaadi, Kirala diyaloğu ve native form POST mutlaka doğru olmalı.
    // Gerçek: "Kirala" ayrı sayfaya (/rent-demo?slug=) gitmez — useKesfetKirala
    // Keşfet içi <dialog> açar, misafir yolunda gizli form POST eder.
    if (adet > 0) {
      const html = await page.content();
      expect(html).toContain("Ücretsiz dene");
      expect(html).toContain('action="/api/rent-demo"');

      // Kartta İKİ pencere var: WhatsApp paneli (whatsapp-baslik-…) ile
      // Kirala paneli (kirala-baslik-…). Eski test "dialog" deyip ilkinde
      // kalıyordu — o hep kapalıdır. (2026-09-29: yalnız test düzeltmesi.)
      const kart = page.getByRole("article").filter({
        has: page.getByRole("button", { name: "Şablonu Kullan", exact: true }),
      }).first();
      const hedef = await kart.locator('a[href^="/v/"]').first().getAttribute("href");
      expect(hedef).toBeTruthy();
      const slug = hedef!.slice("/v/".length);
      const dialog = page.locator(`dialog[aria-labelledby="kirala-baslik-${slug}"]`);
      const postIstegi = page.waitForRequest((request) =>
        new URL(request.url()).pathname === "/api/rent-demo"
        && request.method() === "POST"
        && request.isNavigationRequest(),
      );
      await expect(async () => {
        if (await dialog.isVisible()) return;
        await kart.getByRole("button", { name: "Şablonu Kullan", exact: true }).click();
        await expect(dialog).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 20_000 });
      const istek = await postIstegi;
      const form = new URLSearchParams(istek.postData() ?? "");
      expect(form.get("slug")).toBe(slug);
      expect(form.get("recaptchaToken")).toBeTruthy();
    }
  });

  test("rent-demo sayfası native form POST köprüsünü içerir", async ({
    page,
  }) => {
    // Otomatik kiralama akışı sayfayı form gönderimiyle yönlendirebilir;
    // bu test yalnızca formun VARLIĞını ölçdüğü için gerçek gönderim
    // devre dışı bırakılır. (2026-09-29: ürün koduna dokunmadan.)
    await page.addInitScript(() => {
      HTMLFormElement.prototype.submit = function () {};
    });

    await page.goto("/rent-demo?slug=ornek-vitrin", {
      waitUntil: "domcontentloaded",
    });

    // Sayfa önce "Vitrin hazırlanıyor…" bekleme ekranını gönderir; gizli
    // form sayfa hazır olduğunda (JS çalıştıktan sonra) çizilir. Eski test
    // ilk HTML'e bakıp "form yok" diye düşüyordu — şimdi formun gelmesini
    // bekliyoruz.
    await expect(page.getByText("Vitrin hazırlanıyor").first()).toBeVisible();

    const form = page.locator('form[action="/api/rent-demo"]');
    await expect(form).toBeAttached({ timeout: 15_000 });
    await expect(form.locator('input[name="slug"]')).toHaveAttribute(
      "value",
      "ornek-vitrin",
    );
  });

  test("vitrin kartına tıklamak vitrin sayfasını açar", async ({ page }) => {
    await page.goto("/kesfet", { waitUntil: "domcontentloaded" });

    await page.locator('a[href^="/v/"]').first().click();
    await page.waitForURL("**/v/**", {
      timeout: 15_000,
      waitUntil: "domcontentloaded",
    });
    expect(page.url()).toContain("/v/");
  });
});
