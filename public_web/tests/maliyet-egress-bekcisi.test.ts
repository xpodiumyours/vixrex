import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const PUBLIC_WEB_DIR = path.resolve(import.meta.dirname, "..");
const SCRIPT_PATH = path.join(PUBLIC_WEB_DIR, "scripts", "kontrol", "maliyet-egress-bekcisi.mjs");
const tempDirs: string[] = [];

function createTempPublicWebCopy(): string {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vixrex-maliyet-bekci-"));
  tempDirs.push(tempRoot);
  fs.cpSync(path.join(PUBLIC_WEB_DIR, "src"), path.join(tempRoot, "src"), { recursive: true });
  fs.copyFileSync(path.join(PUBLIC_WEB_DIR, "next.config.ts"), path.join(tempRoot, "next.config.ts"));
  return tempRoot;
}

function runGuard(targetRoot?: string): { status: number; stdout: string; stderr: string } {
  const args = targetRoot ? [SCRIPT_PATH, targetRoot] : [SCRIPT_PATH];
  try {
    const stdout = execFileSync(process.execPath, args, {
      cwd: PUBLIC_WEB_DIR,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, stdout, stderr: "" };
  } catch (error) {
    const err = error as { status?: number; stdout?: string; stderr?: string };
    return {
      status: err.status ?? 1,
      stdout: err.stdout ?? "",
      stderr: err.stderr ?? "",
    };
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("maliyet-egress-bekcisi", { timeout: 120_000 }, () => {
  it("mevcut public_web uzerinde exit 0 verir", () => {
    const result = runGuard();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("OK:");
  });

  it("v/[slug]/page.tsx icinde select(*) kullanilirsa non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const target = path.join(tempRoot, "src", "app", "v", "[slug]", "page.tsx");
    const original = fs.readFileSync(target, "utf8");
    fs.writeFileSync(target, original.replace('.select("slug")', '.select("*")'), "utf8");

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('select("*")');
  });

  it("kesfet icinde select('*,') kullanilirsa non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const target = path.join(tempRoot, "src", "app", "(site)", "kesfet", "page.tsx");
    const original = fs.readFileSync(target, "utf8");
    fs.writeFileSync(target, `${original}\nconst leak = supabase.from("stores").select('*, id');\n`, "utf8");

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('select("*")');
  });

  it("api/test/route.ts icinde dogrudan storage.from('shelf-images').upload( varsa reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const apiTestDir = path.join(tempRoot, "src", "app", "api", "test");
    fs.mkdirSync(apiTestDir, { recursive: true });
    fs.writeFileSync(
      path.join(apiTestDir, "route.ts"),
      'export async function POST(admin: any) { return admin.storage.from("shelf-images").upload("a.webp", new Uint8Array()); }\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("storage.from(...).upload()");
  });

  it("sitemap.xml/route.ts icinde s-maxage=60 yapilirsa non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const target = path.join(tempRoot, "src", "app", "sitemap.xml", "route.ts");
    const original = fs.readFileSync(target, "utf8");
    fs.writeFileSync(target, original.replace("s-maxage=3600", "s-maxage=60"), "utf8");

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("s-maxage=60");
  });

  it("v/[slug]/page.tsx unstable_cache revalidate esigi 300 altina duserse reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const target = path.join(tempRoot, "src", "app", "v", "[slug]", "page.tsx");
    const original = fs.readFileSync(target, "utf8");
    fs.writeFileSync(target, original.replace("revalidate: 300", "revalidate: 60"), "utf8");

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("revalidate=60");
  });

  it("gorselSikistir.ts ONBELLEK_SANIYE degeri dusurulurse reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const target = path.join(tempRoot, "src", "lib", "gorselSikistir.ts");
    const original = fs.readFileSync(target, "utf8");
    fs.writeFileSync(target, original.replace('ONBELLEK_SANIYE = "31536000"', 'ONBELLEK_SANIYE = "60"'), "utf8");

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("ONBELLEK_SANIYE");
  });

  it("src icinde ucretli Google Maps/Places API adresi kullanilirsa reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const target = path.join(tempRoot, "src", "lib", "paidMapsLeak.ts");
    fs.writeFileSync(
      target,
      'export const endpoint = "https://places.googleapis.com/v1/places:searchText";\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Yasak ucretli Google Maps/Places API kullanimi");
  });

  it("api rotasinda dis Google API cagrisinda AbortSignal.timeout yoksa reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const apiDir = path.join(tempRoot, "src", "app", "api", "gbp-test");
    fs.mkdirSync(apiDir, { recursive: true });
    fs.writeFileSync(
      path.join(apiDir, "route.ts"),
      'export async function GET() { return fetch("https://mybusinessbusinessinformation.googleapis.com/v1/accounts"); }\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("AbortSignal.timeout");
  });

  it("src icinde openrouter veya invoice_provider_ready zombi kodu yazilirsa non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tempRoot, "src", "lib", "zombieLeak.ts"),
      'export const provider = "openrouter";\nexport const readyKey = "invoice_provider_ready";\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Yasak zombi kod");
  });

  it("src icinde interactions.create cagrisinda retries strategy none kullanilirsa non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tempRoot, "src", "lib", "retryLeak.ts"),
      'export async function run(client: any) { return client.interactions.create({ model: "gemini" }, { retries: { strategy: "none" } }); }\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('strategy: "none"');
  });

  it("src icinde yalniz interactions.delete temizliginde retries strategy none kullanildiginda exit 0 verir", () => {
    const tempRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tempRoot, "src", "lib", "deleteCleanup.ts"),
      'export async function cleanup(client: any, id: string) { await client.interactions.delete(id, undefined, { timeout_ms: 10000, retries: { strategy: "none" } }); }\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("OK:");
  });

  it("tests altina src kodunu readFileSync ile okuyan yeni bir test dosyasi eklenirse non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const testsDir = path.join(tempRoot, "tests");
    fs.mkdirSync(testsDir, { recursive: true });
    fs.writeFileSync(
      path.join(testsDir, "sahte-sozlesme.test.ts"),
      'import fs from "node:fs";\nimport { describe, expect, it } from "vitest";\ndescribe("sahte", () => { it("okur", () => { const c = fs.readFileSync("src/lib/faturaPriz.ts", "utf8"); expect(c).toContain("x"); }); });\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Kural 30 ihlali");
  });

  it("tests altina supabase/migrations SQL dosyasini okuyan veya gercek fonksiyon import eden yeni bir test dosyasi eklendiginde exit 0 verir", () => {
    const tempRoot = createTempPublicWebCopy();
    const testsDir = path.join(tempRoot, "tests");
    fs.mkdirSync(testsDir, { recursive: true });
    fs.writeFileSync(
      path.join(testsDir, "migration-ve-gercek-mantik.test.ts"),
      'import fs from "node:fs";\nimport { kural32MetinTemizle } from "../src/lib/faturaUrunHazirlama";\nimport { describe, expect, it } from "vitest";\ndescribe("gercek", () => { it("calisir", () => { const sql = fs.readFileSync("../supabase/migrations/20260101_init.sql", "utf8"); expect(sql).toBeTypeOf("string"); expect(kural32MetinTemizle("abc")).toBe("abc"); }); });\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("OK:");
  });

  it("ayni dosyada hem interactions.delete hem interactions.create icinde retries strategy none varsa reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tempRoot, "src", "lib", "mixedRetryLeak.ts"),
      'export async function run(client: any, id: string) {\n  await client.interactions.delete(id, undefined, { retries: { strategy: "none" } });\n  return client.interactions.create({ model: "gemini" }, { retries: { attempts: 0, strategy: "none" } });\n}\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('strategy: "none"');
  });

  it("import { readFile } from node:fs/promises ve Windows public_web\\src yolu kullanan yeni testi reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const testsDir = path.join(tempRoot, "tests");
    fs.mkdirSync(testsDir, { recursive: true });
    fs.writeFileSync(
      path.join(testsDir, "promises-windows-sahte.test.ts"),
      'import { readFile } from "node:fs/promises";\nimport path from "node:path";\nimport { describe, expect, it } from "vitest";\ndescribe("sahte", () => { it("okur", async () => { const c = await readFile(path.join(process.cwd(), "public_web\\\\src", "app", "page.ts"), "utf8"); expect(c).toContain("x"); }); });\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Kural 30 ihlali");
  });

  it("fixture html okuyup src=https URL icerigini dogrulayan mesru testte exit 0 verir", () => {
    const tempRoot = createTempPublicWebCopy();
    const testsDir = path.join(tempRoot, "tests");
    fs.mkdirSync(testsDir, { recursive: true });
    fs.writeFileSync(
      path.join(testsDir, "mail-fixture.test.ts"),
      'import fs from "node:fs";\nimport { describe, expect, it } from "vitest";\ndescribe("mail", () => { it("html kontrolu", () => { const html = fs.readFileSync("tests/fixtures/mail.html", "utf8"); expect(html).toContain(\'src="https://cdn.vixrex.com/a.webp"\'); }); });\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("OK:");
  });

  it("src/lib icinde resmi Google API cagrisi AbortSignal.timeout ile yazildiginda ve rota tarafindan kullanildiginda exit 0 verir", () => {
    const tempRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tempRoot, "src", "lib", "merchantHelper.ts"),
      'export async function syncMerchant() { return fetch("https://merchantapi.googleapis.com/products/v1/accounts/1/productInputs:insert", { signal: AbortSignal.timeout(8000) }); }\n',
      "utf8",
    );
    const apiDir = path.join(tempRoot, "src", "app", "api", "merchant-test");
    fs.mkdirSync(apiDir, { recursive: true });
    fs.writeFileSync(
      path.join(apiDir, "route.ts"),
      'import { syncMerchant } from "@/lib/merchantHelper";\nexport const HOST = "merchantapi.googleapis.com";\nexport async function POST() { return syncMerchant(); }\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("OK:");
  });

  it("src/lib icinde dis Google API fetch cagrisinda zaman asimi yoksa reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tempRoot, "src", "lib", "merchantNoTimeout.ts"),
      'export async function badCall() { return fetch("https://merchantapi.googleapis.com/products/v1/accounts/1/productInputs:insert"); }\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("AbortSignal.timeout");
  });

  it("searchconsole.googleapis.com cagrisinda AbortSignal.timeout yoksa reddeder, varsa kabul eder", () => {
    const eksikRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(eksikRoot, "src", "lib", "searchConsoleNoTimeout.ts"),
      'export async function sorgula() { return fetch("https://searchconsole.googleapis.com/webmasters/v3/sites/x/searchAnalytics/query"); }\n',
      "utf8",
    );
    const eksikSonuc = runGuard(eksikRoot);
    expect(eksikSonuc.status).not.toBe(0);
    expect(eksikSonuc.stderr).toContain("AbortSignal.timeout");

    const tamRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tamRoot, "src", "lib", "searchConsoleTimeout.ts"),
      'export async function sorgula() { return fetch("https://searchconsole.googleapis.com/webmasters/v3/sites/x/searchAnalytics/query", { signal: AbortSignal.timeout(8000) }); }\n',
      "utf8",
    );
    const tamSonuc = runGuard(tamRoot);
    expect(tamSonuc.status).toBe(0);
    expect(tamSonuc.stdout).toContain("OK:");
  });

  it("src/lib/invoiceScraper.ts icinde cheerio veya og:image kullanildiginda reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tempRoot, "src", "lib", "invoiceScraper.ts"),
      'import * as cheerio from "cheerio";\nexport function parse(html: string) { const $ = cheerio.load(html); return $(\'meta[property="og:image"]\').attr("content"); }\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("invoiceScraper.ts");
  });

  it("src icinde useResmiGorselZemini veya image_surface_color yazilirsa non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tempRoot, "src", "lib", "surfacePatchLeak.ts"),
      'export const hook = "useResmiGorselZemini";\nexport const field = "image_surface_color";\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Yasak zombi kod");
  });

  it("src icinde getImageData veya crossOrigin anonymous kullanilirsa non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    fs.writeFileSync(
      path.join(tempRoot, "src", "lib", "pixelCorsLeak.tsx"),
      'export function Probe(ctx: CanvasRenderingContext2D, img: HTMLImageElement) { img.crossOrigin = "anonymous"; return ctx.getImageData(0, 0, 1, 1); }\n',
      "utf8",
    );

    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("piksel/CORS okuma yamasi");
  });

  it("src icinde crossorigin='Anonymous', { crossOrigin: 'anonymous' }, setAttribute('crossOrigin','anonymous') ve gorselZeminRengi kullanilirsa reddeder", () => {
    for (const [dosya, icerik, beklenenHata] of [
      ["crossOriginAttr.tsx", 'export function El() { return <img crossorigin="Anonymous" alt="" />; }\n', "piksel/CORS okuma yamasi"],
      ["crossOriginObj.ts", "export const opts = { crossOrigin: 'anonymous' };\n", "piksel/CORS okuma yamasi"],
      ["crossOriginSetAttr.ts", 'export function bind(img: HTMLImageElement) { img.setAttribute("crossOrigin", "anonymous"); }\n', "piksel/CORS okuma yamasi"],
      ["zeminField.ts", 'export const alan = { gorselZeminRengi: "#FFFFFF", siteGorselZeminRengi: "#FFFFFF" };\n', "Yasak zombi kod"],
    ] as const) {
      const tempRoot = createTempPublicWebCopy();
      fs.writeFileSync(path.join(tempRoot, "src", "lib", dosya), icerik, "utf8");
      const result = runGuard(tempRoot);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(beklenenHata);
    }
  });

  it("faturaPriz veya faturaArkaPlanIslemi satir limitini asarsa non-zero cikisla reddeder", () => {
    const prizTempRoot = createTempPublicWebCopy();
    const prizTarget = path.join(prizTempRoot, "src", "lib", "faturaPriz.ts");
    const prizOriginal = fs.readFileSync(prizTarget, "utf8");
    const prizEksikSatir = Math.max(1, 961 - prizOriginal.split(/\r?\n/).length);
    fs.writeFileSync(prizTarget, `${prizOriginal}${"\n".repeat(prizEksikSatir)}export const ekPriz = 1;\n`, "utf8");
    const prizResult = runGuard(prizTempRoot);
    expect(prizResult.status).not.toBe(0);
    expect(prizResult.stderr).toContain("satir limiti asildi");

    const arkaTempRoot = createTempPublicWebCopy();
    const arkaTarget = path.join(arkaTempRoot, "src", "lib", "faturaArkaPlanIslemi.ts");
    const arkaOriginal = fs.readFileSync(arkaTarget, "utf8");
    const arkaEksikSatir = Math.max(1, 891 - arkaOriginal.split(/\r?\n/).length);
    fs.writeFileSync(arkaTarget, `${arkaOriginal}${"\n".repeat(arkaEksikSatir)}export const ekArka = 1;\n`, "utf8");
    const arkaResult = runGuard(arkaTempRoot);
    expect(arkaResult.status).not.toBe(0);
    expect(arkaResult.stderr).toContain("satir limiti asildi");
  });

  it("faturaPriz icinde her turlu thinking_level override veya deprecated response_mime_type yazilirsa reddeder", () => {
    for (const [degisim, beklenen] of [
      ['generation_config: { thinking_level: "low", max_output_tokens: 262144 }', "thinking_level"],
      ['generation_config: { thinking_level: "minimal", max_output_tokens: 262144 }', "thinking_level"],
      ['generation_config: { thinking_level: `low`, max_output_tokens: 262144 }', "thinking_level"],
      ['generation_config: { "thinking_level": "medium", max_output_tokens: 262144 }', "thinking_level"],
      ["generation_config: { 'thinking_level': 'LOW', max_output_tokens: 262144 }", "thinking_level"],
      ['generation_config: { thinking_level: "high", max_output_tokens: 262144 }', "thinking_level"],
      ['response_mime_type: "application/json", generation_config: { max_output_tokens: 262144 }', "response_mime_type"],
    ] as const) {
      const tempRoot = createTempPublicWebCopy();
      const prizTarget = path.join(tempRoot, "src", "lib", "faturaPriz.ts");
      const original = fs.readFileSync(prizTarget, "utf8");
      fs.writeFileSync(
        prizTarget,
        original.replace("generation_config: { max_output_tokens: 262144 },", `${degisim},`),
        "utf8",
      );
      const result = runGuard(tempRoot);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(beklenen);
    }

    const regexBypassRoot = createTempPublicWebCopy();
    const prizTarget = path.join(regexBypassRoot, "src", "lib", "faturaPriz.ts");
    const original = fs.readFileSync(prizTarget, "utf8");
    fs.writeFileSync(
      prizTarget,
      `${original}\nconst _r = /a\\//; export const x = { thinking_level: "low" };\n`,
      "utf8",
    );
    const regexResult = runGuard(regexBypassRoot);
    expect(regexResult.status).not.toBe(0);
    expect(regexResult.stderr).toContain("thinking_level");
  }, 120000);

  it("faturaPriz icinde background true, max_output_tokens >= 131072 veya mime_type application/json googleFaturaInteractionBaslat icinde bozulursa reddeder", () => {
    for (const [eski, yeni, beklenen] of [
      ["background: true,", "background: false,", "background: true"],
      ["max_output_tokens: 262144", "max_output_tokens: 65536", "max_output_tokens >= 131072"],
      ['mime_type: "application/json"', 'mime_type: "text/plain"', 'mime_type: "application/json"'],
    ] as const) {
      const tempRoot = createTempPublicWebCopy();
      const prizTarget = path.join(tempRoot, "src", "lib", "faturaPriz.ts");
      const original = fs.readFileSync(prizTarget, "utf8");
      fs.writeFileSync(prizTarget, original.split(eski).join(yeni), "utf8");
      const result = runGuard(tempRoot);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(beklenen);
    }
  });

  it("faturaPriz veya faturaArkaPlanIslemi icine sokulen el yapimi semboller geri konursa reddeder", () => {
    const yasakSemboller = [
      "googleFaturaHizliSatirOnizle",
      "geminiFaturaOnizlemeModeli",
      "googleFaturaEksikDevamHedefleriSec",
      "googleFaturaEksikGorselDevamBaslat",
      "faturaCanliArkaPlanIzleyiciPlanla",
      "googleFaturaMetindenAraKartlariCikar",
      "GoogleCanliOlayBiriktirici",
      "ureticiKatalogBelgesiniFileSearchYukle",
      "file_search",
    ];
    for (const sembol of yasakSemboller) {
      const tempRoot = createTempPublicWebCopy();
      const target = path.join(tempRoot, "src", "lib", "faturaArkaPlanIslemi.ts");
      const original = fs.readFileSync(target, "utf8");
      fs.writeFileSync(target, `${original}\nexport const yasak = "${sembol}";\n`, "utf8");
      const result = runGuard(tempRoot);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(sembol);
    }
  }, 120000);

  it("Kural 38: yeni fatura yan dosyasi, izin disi yerel import, fazla interactions.create, site:< kelepcesi veya route after/stream sızıntısını reddeder", () => {
    const yanDosyaRoot = createTempPublicWebCopy();
    fs.writeFileSync(path.join(yanDosyaRoot, "src", "lib", "faturaYardimciMotor.ts"), "export const x = 1;\n", "utf8");
    const yanDosyaRes = runGuard(yanDosyaRoot);
    expect(yanDosyaRes.status).not.toBe(0);
    expect(yanDosyaRes.stderr).toContain("faturaYardimciMotor.ts");

    const importRoot = createTempPublicWebCopy();
    const prizTarget = path.join(importRoot, "src", "lib", "faturaPriz.ts");
    fs.writeFileSync(
      prizTarget,
      `import { x } from "@/lib/yardimciMotor";\n${fs.readFileSync(prizTarget, "utf8")}\nvoid x;\n`,
      "utf8",
    );
    const importRes = runGuard(importRoot);
    expect(importRes.status).not.toBe(0);
    expect(importRes.stderr).toContain("@/lib/yardimciMotor");

    const cokluCreateRoot = createTempPublicWebCopy();
    const prizCreateTarget = path.join(cokluCreateRoot, "src", "lib", "faturaPriz.ts");
    fs.writeFileSync(
      prizCreateTarget,
      `${fs.readFileSync(prizCreateTarget, "utf8")}\nexport async function e(c: any) { await c.interactions.create({}); await c.interactions.create({}); }\n`,
      "utf8",
    );
    const cokluCreateRes = runGuard(cokluCreateRoot);
    expect(cokluCreateRes.status).not.toBe(0);
    expect(cokluCreateRes.stderr).toContain("interactions.create");

    const siteClampRoot = createTempPublicWebCopy();
    const prizSiteTarget = path.join(siteClampRoot, "src", "lib", "faturaPriz.ts");
    fs.writeFileSync(
      prizSiteTarget,
      `${fs.readFileSync(prizSiteTarget, "utf8")}\nexport const s = "site:<official_domain>";\n`,
      "utf8",
    );
    const siteClampRes = runGuard(siteClampRoot);
    expect(siteClampRes.status).not.toBe(0);
    expect(siteClampRes.stderr).toContain("site:<official_domain>");

    const routeRoot = createTempPublicWebCopy();
    const okuRoute = path.join(routeRoot, "src", "app", "api", "fatura-oku", "route.ts");
    fs.writeFileSync(
      okuRoute,
      `import { after } from "next/server";\n${fs.readFileSync(okuRoute, "utf8")}\nexport function ek() { after(async () => {}); }\n`,
      "utf8",
    );
    const routeRes = runGuard(routeRoot);
    expect(routeRes.status).not.toBe(0);
    expect(routeRes.stderr).toContain("after()");

    const ayarRoot = createTempPublicWebCopy();
    const ayarTarget = path.join(ayarRoot, "src", "lib", "faturaPrizAyarlari.ts");
    fs.writeFileSync(ayarTarget, `${fs.readFileSync(ayarTarget, "utf8")}${"\n".repeat(30)}export const z = 1;\n`, "utf8");
    const ayarRes = runGuard(ayarRoot);
    expect(ayarRes.status).not.toBe(0);
    expect(ayarRes.stderr).toContain("satir limiti asildi");
  }, 120000);
});
