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

describe("maliyet-egress-bekcisi", { timeout: 20_000 }, () => {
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

  it("faturaPriz veya faturaArkaPlanIslemi icinden 3. saniye onizleme ya da canli SSE adim akisi sokulurse non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const arkaTarget = path.join(tempRoot, "src", "lib", "faturaArkaPlanIslemi.ts");
    const original = fs.readFileSync(arkaTarget, "utf8");
    fs.writeFileSync(
      arkaTarget,
      original.replace(/googleFaturaHizliSatirOnizle\(/g, "void("),
      "utf8",
    );
    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("sokulemez");
  });

  it("faturaPriz icinde thinking_level medium yapilirsa veya 4 turlu canli devam kilidi bozulursa non-zero cikisla reddeder", () => {
    const tempRoot = createTempPublicWebCopy();
    const prizTarget = path.join(tempRoot, "src", "lib", "faturaPriz.ts");
    const original = fs.readFileSync(prizTarget, "utf8");
    fs.writeFileSync(
      prizTarget,
      original.replace('thinking_level: "low"', 'thinking_level: "medium"'),
      "utf8",
    );
    const result = runGuard(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("thinking_level");
  });
});
