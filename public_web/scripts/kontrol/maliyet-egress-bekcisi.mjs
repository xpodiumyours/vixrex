import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.argv[2] ?? process.cwd());
const SRC = path.join(ROOT, "src");
const CONFIG = path.join(ROOT, "next.config.ts");
const CODE_FILE_RE = /\.(ts|tsx|js|mjs|jsx)$/;
const SELECT_STAR_RE = /\.select\(\s*["'`]\s*\*(?:\s*,|\s*["'`])/;
const DIRECT_STORAGE_UPLOAD_RE = /\.storage\s*\.from\([\s\S]{0,120}?\)\s*\.upload\s*\(/;
const CACHE_SECONDS_RE = /\bONBELLEK_SANIYE\s*=\s*["']31536000["']/;
const PAID_GOOGLE_MAPS_API_HOSTS = [
  "maps.googleapis.com/maps/api/js",
  "maps.googleapis.com/maps/api/place",
  "maps.googleapis.com/maps/api/geocode",
  "places.googleapis.com/v1",
];
const EXTERNAL_GOOGLE_BUSINESS_API_HOSTS = [
  "mybusinessaccountmanagement.googleapis.com",
  "mybusinessbusinessinformation.googleapis.com",
  "businessprofileperformance.googleapis.com",
  "mybusinessplaceactions.googleapis.com",
  "merchantapi.googleapis.com",
];
const ZOMBIE_RE = /\b(?:openrouter|OPENROUTER_[A-Z0-9_]*|invoice_provider_ready|faturaKumeleri|kumelereBol|faturaAlisveris|siteAdayiniKoru|useResmiGorselZemini|urunGorselZemini|kosePiksellerindenZeminRengiCoz|gorselZeminRenginiOku|kucultmeParametresizTamBoyUrl|mevcutUrunCorsFallbackZemini|image_surface_color|imageSurfaceColor|gorselZeminRengi|siteGorselZeminRengi)\b/i;
const IMAGE_PIXEL_OR_CORS_PATCH_RE = /\bgetImageData\s*\(|\bcrossorigin\s*[:=]\s*["'`]anonymous["'`]|\bsetAttribute\s*\(\s*["'`]crossorigin["'`]\s*,\s*["'`]anonymous["'`]\s*\)/i;
const RETRY_STRATEGY_NONE_RE = /\bretries\s*:\s*\{[^}]*\bstrategy\s*:\s*["'`]none["'`]/;
const SCRAPER_LIB_RE = /\b(?:cheerio|puppeteer|playwright|tesseract)\b/;
const FATURA_DOM_OR_REDIRECT_RE = /\bnew\s+DOMParser\b|property\s*=\s*["']og:image["']|redirect\s*:\s*["']manual["']/;
const TEST_FILE_RE = /\.(?:test|spec)\.(ts|tsx|js|mjs|jsx)$/;
const RAW_FILE_READ_RE = /\b(?:readFileSync|readFile|readAsStringSync|readAsString)\s*\(/;
const APP_SOURCE_TARGET_RE = /(?:(?:["'`/]|\\{1,2})(?:src|lib)(?:\/|\\{1,2})|\.\.(?:\/|\\{1,2})(?:src|lib)(?:\/|\\{1,2}|["'`])|["'`](?:public_web(?:\/|\\{1,2})src|src|lib)["'`]|\.(?:tsx|dart)["'`])/;
const JS_IMPORT_LINE_RE = /^\s*import\s+(?:type\s+)?(?:[A-Za-z0-9_$\s{},*]+?\s+from\s+)?["'][^"']+["']\s*;?/gm;
const GUARD_SELF_TEST_ALLOWLIST = new Set([
  "tests/maliyet-egress-bekcisi.test.ts",
  "tests/baslangic-kontrol.test.ts",
]);
const LEGACY_WEB_TEXT_READ_ALLOWLIST = new Set([
  "tests/composio-kalan-aciklar.test.ts",
  "tests/create-store-anonim-sahiplik.test.ts",
  "tests/depo-temizleme.test.ts",
  "tests/fatura-izin-koprusu-ui.test.ts",
  "tests/fatura-katalog-master-sozlesme.test.ts",
  "tests/fatura-onizleme-gorseli.test.ts",
  "tests/gorsel-sikistirma.test.ts",
  "tests/hesap-baglama-cta-erisilebilir.test.ts",
  "tests/ikon-tek-kaynak.test.ts",
  "tests/kapak-gorseli-yayin-kapisi.test.ts",
  "tests/kiralik-vitrin-slug-ve-foto-sozlesmesi.test.ts",
  "tests/landing-demo-preview-contract.test.ts",
  "tests/misafir-cihaz-sahiplik-bagi.test.ts",
  "tests/mp-cer-preview-db-isolation.test.ts",
  "tests/notification-inbox-contract.test.ts",
  "tests/owner-assistant-real-undo-contract.test.ts",
  "tests/owner-draft-batch-contract.test.ts",
  "tests/owner-field-restore-contract.test.ts",
  "tests/owner-preview-baseline-contract.test.ts",
  "tests/owner-session-cookie-contract.test.ts",
  "tests/owner-workspace-shell-behavior.test.ts",
  "tests/premium-yayin-kapisi-contract.test.ts",
  "tests/product-core-slug-contract.test.ts",
  "tests/rent-demo-hesap-contract.test.ts",
  "tests/rent-demo-internal-test-bypass-contract.test.ts",
  "tests/serbest-metin-cikarim.test.ts",
  "tests/store-publish-readiness-contract.test.ts",
  "tests/taslak-cakismasi-soft-contract.test.ts",
  "tests/taslak-tazeleme.test.ts",
  "tests/tek-kaynak-baseline.test.ts",
  "tests/urun-ayirtma-rezervasyon.test.ts",
  "tests/urun-gorsel-yayin-kapisi-contract.test.ts",
  "tests/vitrin-field-schema.test.ts",
  "tests/vitrin-gorunum-kartela.test.ts",
  "tests/vitrin-siparis-ozet.test.ts",
  "tests/vixrex-46-alan-yayin-yasal-kapi.test.ts",
  "tests/vixrex-esnaf-dili-kabul.test.ts",
  "tests/vixrex-general-fallback-parity.test.ts",
  "tests/vixrex-validation-parity.test.ts",
  "tests/working-draft-isolation.test.ts",
  "tests/yol1-kalici-vitrin-ve-hiz.test.ts",
]);

function toPosix(filePath) {
  return filePath.split(path.sep).join("/");
}

function walkCodeFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkCodeFiles(fullPath));
    } else if (entry.isFile() && CODE_FILE_RE.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function readRequired(filePath, relLabel, errors) {
  if (!fs.existsSync(filePath)) {
    errors.push(`Eksik dosya: ${relLabel}`);
    return null;
  }
  return fs.readFileSync(filePath, "utf8");
}

function findCallRanges(content, pattern) {
  const ranges = [];
  let match;
  while ((match = pattern.exec(content))) {
    const start = match.index + match[0].length - 1;
    let depth = 0;
    let quote = null;
    let escaped = false;
    for (let i = start; i < content.length; i += 1) {
      const ch = content[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (quote) {
        if (ch === "\\") {
          escaped = true;
        } else if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
        continue;
      }
      if (ch === "(") {
        depth += 1;
      } else if (ch === ")") {
        depth -= 1;
        if (depth === 0) {
          ranges.push([match.index, i + 1]);
          break;
        }
      }
    }
  }
  return ranges;
}

function extractCallBlocks(content, fnName) {
  const pattern = new RegExp(`\\b${fnName}\\s*\\(`, "g");
  return findCallRanges(content, pattern).map(([start, end]) => content.slice(start, end));
}

function stripInteractionsDeleteCalls(content) {
  const ranges = findCallRanges(content, /\.interactions\.delete\s*\(/g);
  if (ranges.length === 0) return content;
  let result = "";
  let cursor = 0;
  for (const [start, end] of ranges) {
    result += content.slice(cursor, start);
    cursor = end;
  }
  result += content.slice(cursor);
  return result;
}

function checkSelectStar(errors) {
  const targetDirs = [
    path.join(SRC, "app", "v"),
    path.join(SRC, "app", "sitemap.xml"),
    path.join(SRC, "app", "(site)", "kesfet"),
  ];
  for (const dir of targetDirs) {
    for (const file of walkCodeFiles(dir)) {
      const content = fs.readFileSync(file, "utf8");
      if (SELECT_STAR_RE.test(content)) {
        errors.push(`Yasak select("*") kullanimi: ${toPosix(path.relative(ROOT, file))}`);
      }
    }
  }
}

function checkUnstableCacheRevalidate(content, relLabel, minSeconds, errors) {
  const blocks = extractCallBlocks(content, "unstable_cache");
  if (blocks.length === 0) {
    errors.push(`${relLabel} icinde unstable_cache bulunamadi.`);
    return;
  }
  for (const block of blocks) {
    const match = /\brevalidate\s*:\s*(\d+)/.exec(block);
    if (!match) {
      errors.push(`${relLabel} unstable_cache icinde revalidate degeri eksik.`);
      continue;
    }
    const seconds = Number(match[1]);
    if (!Number.isFinite(seconds) || seconds < minSeconds) {
      errors.push(`${relLabel} unstable_cache revalidate=${seconds} < ${minSeconds}.`);
    }
  }
}

function checkExportRevalidate(content, relLabel, minSeconds, errors) {
  const match = /\bexport\s+const\s+revalidate\s*=\s*(\d+)/.exec(content);
  if (!match) {
    errors.push(`${relLabel} icinde export const revalidate eksik.`);
    return;
  }
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds < minSeconds) {
    errors.push(`${relLabel} revalidate=${seconds} < ${minSeconds}.`);
  }
}

function checkSitemapThresholds(errors) {
  const relLabel = "src/app/sitemap.xml/route.ts";
  const content = readRequired(path.join(SRC, "app", "sitemap.xml", "route.ts"), relLabel, errors);
  if (!content) return;

  checkExportRevalidate(content, relLabel, 3600, errors);
  if (extractCallBlocks(content, "unstable_cache").length > 0) {
    checkUnstableCacheRevalidate(content, relLabel, 3600, errors);
  }

  const maxAgeMatches = [...content.matchAll(/\bs-maxage\s*=\s*(\d+)/g)];
  if (maxAgeMatches.length === 0) {
    errors.push(`${relLabel} icinde s-maxage basligi eksik.`);
    return;
  }
  for (const match of maxAgeMatches) {
    const seconds = Number(match[1]);
    if (!Number.isFinite(seconds) || seconds < 3600) {
      errors.push(`${relLabel} s-maxage=${seconds} < 3600.`);
    }
  }
}

function checkPageThresholds(relSegments, minSeconds, checkExport, errors) {
  const relLabel = toPosix(path.join("src", ...relSegments));
  const content = readRequired(path.join(SRC, ...relSegments), relLabel, errors);
  if (!content) return;

  if (checkExport) {
    checkExportRevalidate(content, relLabel, minSeconds, errors);
  }
  checkUnstableCacheRevalidate(content, relLabel, minSeconds, errors);
}

function checkStorageAdapterLock(errors) {
  const allowedRel = "src/lib/gorselDepo.ts";
  const targetDirs = [path.join(SRC, "app", "api"), path.join(SRC, "lib")];
  for (const dir of targetDirs) {
    for (const file of walkCodeFiles(dir)) {
      const relPath = toPosix(path.relative(ROOT, file));
      if (relPath === allowedRel) continue;
      const content = fs.readFileSync(file, "utf8");
      if (DIRECT_STORAGE_UPLOAD_RE.test(content)) {
        errors.push(`Dogrudan storage.from(...).upload() yasak (${allowedRel} kullan): ${relPath}`);
      }
    }
  }
}

function checkCacheSecondsConstant(errors) {
  const relLabel = "src/lib/gorselSikistir.ts";
  const content = readRequired(path.join(SRC, "lib", "gorselSikistir.ts"), relLabel, errors);
  if (!content) return;
  if (!CACHE_SECONDS_RE.test(content)) {
    errors.push(`${relLabel} icinde ONBELLEK_SANIYE = "31536000" eksik.`);
  }
}

function checkPaidMapsAndExternalGoogleTimeout(errors) {
  for (const file of walkCodeFiles(SRC)) {
    const content = fs.readFileSync(file, "utf8");
    const relPath = toPosix(path.relative(ROOT, file));
    if (PAID_GOOGLE_MAPS_API_HOSTS.some((host) => content.includes(host))) {
      errors.push(`Yasak ucretli Google Maps/Places API kullanimi: ${relPath}`);
    }
  }

  const externalDirs = [path.join(SRC, "app", "api"), path.join(SRC, "lib")];
  const fetchCallRe = /\bfetch\s*\(/;
  const signalPropRe = /\bsignal\s*[,:]/;
  const timeoutPropRe = /\btimeout(?:Ms|_ms)?\s*:/;
  for (const dir of externalDirs) {
    for (const file of walkCodeFiles(dir)) {
      const content = fs.readFileSync(file, "utf8");
      const codeOnly = stripJsComments(content);
      const hasExternalHost = EXTERNAL_GOOGLE_BUSINESS_API_HOSTS.some((host) =>
        codeOnly.includes(host),
      );
      if (!hasExternalHost || !fetchCallRe.test(codeOnly)) continue;
      const hasTimeout =
        codeOnly.includes("AbortSignal.timeout(") ||
        signalPropRe.test(codeOnly) ||
        timeoutPropRe.test(codeOnly);
      if (!hasTimeout) {
        errors.push(
          `Dis Google API cagrisinda AbortSignal.timeout zorunludur: ${toPosix(path.relative(ROOT, file))}`,
        );
      }
    }
  }
}

function stripJsComments(content) {
  let out = "";
  let quote = null;
  let escaped = false;
  let i = 0;
  while (i < content.length) {
    const ch = content[i];
    const next = content[i + 1];
    if (quote) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < content.length && content[i] !== "\n") {
        i += 1;
      }
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < content.length && !(content[i] === "*" && content[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function checkTombstoneAndOfficialSdkLock(errors) {
  for (const file of walkCodeFiles(SRC)) {
    const relPath = toPosix(path.relative(ROOT, file));
    const content = fs.readFileSync(file, "utf8");
    const codeOnly = stripJsComments(content);
    const zombieMatch = ZOMBIE_RE.exec(content);
    if (zombieMatch) {
      errors.push(`Yasak zombi kod / sokulen yigin kalintisi (${zombieMatch[0]}): ${relPath}`);
    }
    if (RETRY_STRATEGY_NONE_RE.test(content) && RETRY_STRATEGY_NONE_RE.test(stripInteractionsDeleteCalls(content))) {
      errors.push(`@google/genai yerlesik retry motoru strategy: "none" ile kapatilamaz: ${relPath}`);
    }
    if (SCRAPER_LIB_RE.test(codeOnly)) {
      errors.push(`Yasak kaziyici/tarayici kutuphanesi kullanimi: ${relPath}`);
    }
    if (/(?:fatura|invoice)/i.test(relPath) && FATURA_DOM_OR_REDIRECT_RE.test(codeOnly)) {
      errors.push(`Fatura hattinda el yapimi kaziyici / yonlendirme cozucu yasak: ${relPath}`);
    }
    if (IMAGE_PIXEL_OR_CORS_PATCH_RE.test(codeOnly)) {
      errors.push(`Urun gorsellerine piksel/CORS okuma yamasi ile mudahale yasaktir: ${relPath}`);
    }
  }
}

function checkSourceTextTestFreeze(errors) {
  const testsDir = path.join(ROOT, "tests");
  const candidates = new Set([
    ...(fs.existsSync(testsDir) ? walkCodeFiles(testsDir) : []),
    ...walkCodeFiles(SRC).filter((file) => TEST_FILE_RE.test(file)),
  ]);
  for (const file of candidates) {
    const relPath = toPosix(path.relative(ROOT, file));
    if (GUARD_SELF_TEST_ALLOWLIST.has(relPath)) continue;
    const content = fs.readFileSync(file, "utf8");
    if (!RAW_FILE_READ_RE.test(content)) continue;
    const contentWithoutImports = content.replace(JS_IMPORT_LINE_RE, "").replace(/\bvi\.mock\s*\(\s*["'][^"']+["']/g, "");
    if (!APP_SOURCE_TARGET_RE.test(contentWithoutImports)) continue;
    if (!LEGACY_WEB_TEXT_READ_ALLOWLIST.has(relPath)) {
      errors.push(`Kural 30 ihlali — kaynak kodu metin olarak okuyan yeni sahte sozlesme testi yasaktir: ${relPath}`);
    }
  }
}

function checkInvoiceLiveStreamAndPreviewLock(errors) {
  const prizRel = "src/lib/faturaPriz.ts";
  const prizContent = readRequired(path.join(SRC, "lib", "faturaPriz.ts"), prizRel, errors);
  if (prizContent) {
    const prizCode = stripJsComments(prizContent);
    if (!/\bexport\s+async\s+function\s+googleFaturaHizliSatirOnizle\b/.test(prizCode)) {
      errors.push(`${prizRel} icinde 3. saniye hizli satir onizleme motoru (googleFaturaHizliSatirOnizle) sokulemez.`);
    }
    if (!/\bexport\s+async\s+function\s+googleFaturaCanliAkisBaslat\b/.test(prizCode) || !/\bexport\s+async\s+function\s+googleFaturaCanliDevamAkisBaslat\b/.test(prizCode) || !/\bstream\s*:\s*true\b/.test(prizCode) || !/\blast_event_id\b/.test(prizCode)) {
      errors.push(`${prizRel} icinde resmi SSE canli adim ve devam akisi (googleFaturaCanliAkisBaslat / googleFaturaCanliDevamAkisBaslat / stream: true / last_event_id) sokulemez.`);
    }
    if (!/\bthinking_level\s*:\s*["']low["']/.test(prizCode) || /\bthinking_level\s*:\s*["'](?:medium|high)["']/.test(prizCode)) {
      errors.push(`${prizRel} icinde gemini-4-hydrogen resmi dusuk gecikme ayari (thinking_level: "low") bozulamaz.`);
    }
  }

  const arkaRel = "src/lib/faturaArkaPlanIslemi.ts";
  const arkaContent = readRequired(path.join(SRC, "lib", "faturaArkaPlanIslemi.ts"), arkaRel, errors);
  if (arkaContent) {
    const arkaCode = stripJsComments(arkaContent);
    if (!/\bgoogleFaturaCanliAkisBaslat\s*\(/.test(arkaCode) || !/\bgoogleFaturaCanliDevamAkisBaslat\s*\(/.test(arkaCode) || !/\bgoogleFaturaHizliSatirOnizle\s*\(/.test(arkaCode)) {
      errors.push(`${arkaRel} icinde canli SSE adim/devam akisi ve 3. saniye satir onizleme baglantisi sokulemez.`);
    }
    if (!/\bgoogleOnizlemeSatirlar\b/.test(arkaCode) || !/\bgoogleCanliIzleme\b/.test(arkaCode) || !/\bgoogleDenenenDevamAnahtarlari\b/.test(arkaCode) || !/\bMAKS_FATURA_DEVAM_TUR_SAYISI\s*=\s*4\b/.test(arkaCode)) {
      errors.push(`${arkaRel} icinde discovery_state canli izleme, satir onizleme ve 4 turlu tekrarsiz devam kilidi sokulemez.`);
    }
  }

  const panelRel = "src/components/owner/FaturaCanliAkisPaneli.tsx";
  const panelContent = readRequired(path.join(SRC, "components", "owner", "FaturaCanliAkisPaneli.tsx"), panelRel, errors);
  if (panelContent) {
    const panelCode = stripJsComments(panelContent);
    if (!/\bgercekAdimToplami\b/.test(panelCode) || !/\bcanliKatalogOzetMetni\b/.test(panelCode)) {
      errors.push(`${panelRel} icinde eszamanli urun listesi ve canli katalog adim sayaci gosterimi sokulemez.`);
    }
  }
}

function main() {
  const errors = [];

  if (!fs.existsSync(SRC) || !fs.statSync(SRC).isDirectory()) {
    errors.push(`Eksik dizin: ${toPosix(path.relative(ROOT, SRC) || "src")}`);
  }
  if (!fs.existsSync(CONFIG) || !fs.statSync(CONFIG).isFile()) {
    errors.push("Eksik dosya: next.config.ts");
  }

  if (errors.length === 0) {
    checkSelectStar(errors);
    checkSitemapThresholds(errors);
    checkPageThresholds(["app", "v", "[slug]", "page.tsx"], 300, false, errors);
    checkPageThresholds(["app", "v", "[slug]", "urun", "[productSlug]", "page.tsx"], 900, true, errors);
    checkPageThresholds(["app", "v", "[slug]", "yazilar", "page.tsx"], 900, true, errors);
    checkPageThresholds(["app", "v", "[slug]", "yazilar", "[articleSlug]", "page.tsx"], 900, true, errors);
    checkStorageAdapterLock(errors);
    checkCacheSecondsConstant(errors);
    checkPaidMapsAndExternalGoogleTimeout(errors);
    checkTombstoneAndOfficialSdkLock(errors);
    checkInvoiceLiveStreamAndPreviewLock(errors);
    checkSourceTextTestFreeze(errors);
  }

  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`HATA: ${err}`);
    }
    process.exit(1);
  }

  console.log("OK: Maliyet ve egress bekcisi tum denetimlerden gecti.");
}

main();
