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
  "searchconsole.googleapis.com",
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

const REGEX_PREFIX_KEYWORDS = new Set([
  "return",
  "throw",
  "typeof",
  "case",
  "else",
  "in",
  "of",
  "await",
  "yield",
  "delete",
  "void",
  "new",
  "instanceof",
]);

function stripJsComments(content) {
  let out = "";
  let quote = null;
  let escaped = false;
  let inRegex = false;
  let inCharClass = false;
  let regexEscaped = false;
  let canStartRegex = true;
  let wordBuf = "";
  let i = 0;

  const flushWord = () => {
    if (!wordBuf) return;
    canStartRegex = REGEX_PREFIX_KEYWORDS.has(wordBuf);
    wordBuf = "";
  };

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
        canStartRegex = false;
      }
      i += 1;
      continue;
    }
    if (inRegex) {
      out += ch;
      if (regexEscaped) {
        regexEscaped = false;
      } else if (ch === "\\") {
        regexEscaped = true;
      } else if (inCharClass) {
        if (ch === "]") inCharClass = false;
      } else if (ch === "[") {
        inCharClass = true;
      } else if (ch === "/") {
        inRegex = false;
        canStartRegex = false;
      } else if (ch === "\n" || ch === "\r") {
        inRegex = false;
        canStartRegex = true;
      }
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      flushWord();
      i += 2;
      while (i < content.length && content[i] !== "\n") {
        i += 1;
      }
      continue;
    }
    if (ch === "/" && next === "*") {
      flushWord();
      i += 2;
      while (i < content.length && !(content[i] === "*" && content[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      flushWord();
      quote = ch;
      escaped = false;
      canStartRegex = false;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "/") {
      flushWord();
      if (canStartRegex) {
        inRegex = true;
        inCharClass = false;
        regexEscaped = false;
      } else {
        canStartRegex = true;
      }
      out += ch;
      i += 1;
      continue;
    }
    if (/[A-Za-z0-9_$]/.test(ch)) {
      wordBuf += ch;
    } else if (/\s/.test(ch)) {
      flushWord();
    } else {
      flushWord();
      canStartRegex = ch !== ")" && ch !== "]";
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

const FORBIDDEN_INVOICE_CUSTOM_RE =
  /\b(?:googleFaturaHizliSatirOnizle|geminiFaturaOnizlemeModeli|googleFaturaEksikDevamHedefleriSec|googleFaturaEksikGorselDevamBaslat|faturaCanliArkaPlanIzleyiciPlanla|googleFaturaMetindenAraKartlariCikar|GoogleCanliOlayBiriktirici|ureticiKatalogBelgesiniFileSearchYukle|file_search)\b/;

const FORBIDDEN_INVOICE_MANUAL_LOOP_RE =
  /\b(?:yedekTur|gorselTurSayisi|bekleyenGorselAktarimlariniTamamla|googleFaturaEksikGorselDevamBaslat)\b/;

const THINKING_LEVEL_OVERRIDE_RE = /["'`]?\bthinking_level\b["'`]?\s*:/i;

const ALLOWED_FATURA_LIB_FILES = new Set([
  "src/lib/faturaArkaPlanIslemi.ts",
  "src/lib/faturaEslestir.ts",
  "src/lib/faturaGorsel.ts",
  "src/lib/faturaIslemKaydi.ts",
  "src/lib/faturaIslemOku.ts",
  "src/lib/faturaKapiDenetimi.ts",
  "src/lib/faturaKartDurumu.ts",
  "src/lib/faturaKokModel.ts",
  "src/lib/faturaOnizlemeGorseli.ts",
  "src/lib/faturaOtomatikBekleme.ts",
  "src/lib/faturaOtomatikTaslakKaydi.ts",
  "src/lib/faturaOzeti.ts",
  "src/lib/faturaPriz.ts",
  "src/lib/faturaPrizAyarlari.ts",
  "src/lib/faturaSiteHaritasi.ts",
  "src/lib/faturaTaslagi.ts",
  "src/lib/faturaUrunBaglantisi.ts",
  "src/lib/faturaUrunHazirlama.ts",
  "src/lib/faturaUrunIcerigi.ts",
  "src/lib/faturaYayinKilidi.ts",
  "src/lib/faturaYetki.ts",
]);

const ALLOWED_PRIZ_LOCAL_IMPORTS = new Set([
  "@/lib/productImagePolicy",
  "@/lib/faturaUrunHazirlama",
  "@/lib/faturaPrizAyarlari",
]);

const ALLOWED_ARKA_PLAN_LOCAL_IMPORTS = new Set([
  "@/lib/faturaEslestir",
  "@/lib/faturaPriz",
  "@/lib/faturaIslemKaydi",
  "@/lib/faturaIslemOku",
  "@/lib/faturaOtomatikTaslakKaydi",
  "@/lib/faturaKokModel",
  "@/lib/faturaUrunHazirlama",
  "@/lib/faturaUrunIcerigi",
  "@/lib/productImagePolicy",
  "@/lib/faturaOzeti",
  "@/lib/faturaSiteHaritasi",
]);

function extractLocalImportSpecifiers(code) {
  const specifiers = [];
  const staticImportRe = /\b(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g;
  const dynamicImportRe = /\b(?:import|require)\s*\(\s*["']([^"']+)["']\s*\)/g;
  for (const re of [staticImportRe, dynamicImportRe]) {
    let match;
    while ((match = re.exec(code))) {
      const spec = match[1];
      if (spec.startsWith("@/") || spec.startsWith("./") || spec.startsWith("../")) {
        specifiers.push(spec);
      }
    }
  }
  return specifiers;
}

function findBraceBlock(code, openBraceIndex) {
  if (openBraceIndex < 0 || code[openBraceIndex] !== "{") return null;
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = openBraceIndex; i < code.length; i += 1) {
    const ch = code[i];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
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
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return code.slice(openBraceIndex, i + 1);
      }
    }
  }
  return null;
}

function extractFunctionBody(code, fnName) {
  const fnRe = new RegExp(`\\bexport\\s+async\\s+function\\s+${fnName}\\s*\\(`);
  const match = fnRe.exec(code);
  if (!match) return null;
  const openParen = match.index + match[0].length - 1;
  let parenDepth = 0;
  let quote = null;
  let escaped = false;
  let afterParams = -1;
  for (let i = openParen; i < code.length; i += 1) {
    const ch = code[i];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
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
      parenDepth += 1;
    } else if (ch === ")") {
      parenDepth -= 1;
      if (parenDepth === 0) {
        afterParams = i + 1;
        break;
      }
    }
  }
  if (afterParams < 0) return null;
  let angleDepth = 0;
  for (let i = afterParams; i < code.length; i += 1) {
    const ch = code[i];
    if (ch === "<") {
      angleDepth += 1;
    } else if (ch === ">" && angleDepth > 0) {
      angleDepth -= 1;
    } else if (ch === "{" && angleDepth === 0) {
      return findBraceBlock(code, i);
    }
  }
  return null;
}

function checkInvoicePureOfficialSdkLock(errors) {
  for (const file of walkCodeFiles(path.join(SRC, "lib"))) {
    const relPath = toPosix(path.relative(ROOT, file));
    if (!/(?:fatura|invoice)/i.test(relPath)) continue;
    if (!ALLOWED_FATURA_LIB_FILES.has(relPath)) {
      errors.push(`Kural 38: Yeni fatura/invoice yan modulu acilamaz: ${relPath}`);
      continue;
    }
    const manualLoopMatch = FORBIDDEN_INVOICE_MANUAL_LOOP_RE.exec(stripJsComments(fs.readFileSync(file, "utf8")));
    if (manualLoopMatch) {
      errors.push(`Kural 38: fatura hattinda el yapimi cok turlu dongu sembolu (${manualLoopMatch[0]}) yasaktir: ${relPath}`);
    }
  }

  const ayarRel = "src/lib/faturaPrizAyarlari.ts";
  const ayarContent = readRequired(path.join(SRC, "lib", "faturaPrizAyarlari.ts"), ayarRel, errors);
  if (ayarContent) {
    const ayarLineCount = ayarContent.split(/\r?\n/).length;
    if (ayarLineCount > 55) {
      errors.push(`${ayarRel} satir limiti asildi (${ayarLineCount} > 55).`);
    }
  }

  const prizRel = "src/lib/faturaPriz.ts";
  const prizContent = readRequired(path.join(SRC, "lib", "faturaPriz.ts"), prizRel, errors);
  if (prizContent) {
    const prizLineCount = prizContent.split(/\r?\n/).length;
    if (prizLineCount > 960) {
      errors.push(`${prizRel} satir limiti asildi (${prizLineCount} > 960).`);
    }
    const prizCode = stripJsComments(prizContent);
    if (THINKING_LEVEL_OVERRIDE_RE.test(prizContent) || THINKING_LEVEL_OVERRIDE_RE.test(prizCode)) {
      errors.push(`${prizRel} icinde hicbir thinking_level override kullanilamaz.`);
    }
    if (/\bresponse_mime_type\b/.test(prizCode)) {
      errors.push(`${prizRel} icinde deprecated response_mime_type kullanilamaz.`);
    }
    if (/\bsite\s*:\s*</i.test(prizCode)) {
      errors.push(`${prizRel} icinde el yapimi site:<official_domain> arama kelepcesi kullanilamaz.`);
    }
    for (const spec of extractLocalImportSpecifiers(prizCode)) {
      if (!ALLOWED_PRIZ_LOCAL_IMPORTS.has(spec)) {
        errors.push(`${prizRel} icinde izin disi yerel import (${spec}) yasaktir.`);
      }
    }
    const createCount = (prizCode.match(/\.interactions\.create\s*\(/g) ?? []).length;
    if (createCount === 0 || createCount > 2) {
      errors.push(`${prizRel} icinde interactions.create sayisi 1..2 olmalidir (bulunan: ${createCount}).`);
    }
    if (/\.models\.generateContent\b/.test(prizCode)) {
      errors.push(`${prizRel} icinde models.generateContent kullanilamaz.`);
    }
    const baslatBody = extractFunctionBody(prizCode, "googleFaturaInteractionBaslat");
    if (!baslatBody) {
      errors.push(`${prizRel} icinde googleFaturaInteractionBaslat bulunamadi.`);
    } else {
      if (!/\bbackground\s*:\s*true\b/.test(baslatBody)) {
        errors.push(`${prizRel} googleFaturaInteractionBaslat icinde background: true ayari zorunludur.`);
      }
      const baslatMaxTokens = [...baslatBody.matchAll(/\bmax_output_tokens\s*:\s*(\d[\d_]*)/g)];
      const hasValidBaslatTokens = baslatMaxTokens.some((m) => Number(m[1].replace(/_/g, "")) >= 131072);
      const hasSmallBaslatTokens = baslatMaxTokens.some((m) => Number(m[1].replace(/_/g, "")) < 131072);
      if (!hasValidBaslatTokens || hasSmallBaslatTokens) {
        errors.push(`${prizRel} googleFaturaInteractionBaslat icinde max_output_tokens >= 131072 zorunludur.`);
      }
      const rfMatch = /\bresponse_format\s*:\s*\{/.exec(baslatBody);
      const rfBlock = rfMatch ? findBraceBlock(baslatBody, rfMatch.index + rfMatch[0].length - 1) : null;
      if (!rfBlock || !/\bmime_type\s*:\s*["']application\/json["']/.test(rfBlock)) {
        errors.push(`${prizRel} googleFaturaInteractionBaslat response_format.mime_type: "application/json" zorunludur.`);
      }
    }
    if (!/\bbackground\s*:\s*true\b/.test(prizCode)) {
      errors.push(`${prizRel} icinde resmi background: true ayari zorunludur.`);
    }
    const maxTokenMatches = [...prizCode.matchAll(/\bmax_output_tokens\s*:\s*(\d[\d_]*)/g)];
    const validMaxToken = maxTokenMatches.some((m) => Number(m[1].replace(/_/g, "")) >= 131072);
    const hasSmallMaxToken = maxTokenMatches.some((m) => Number(m[1].replace(/_/g, "")) < 131072);
    if (!validMaxToken || hasSmallMaxToken) {
      errors.push(`${prizRel} icinde Long Decode max_output_tokens >= 131072 zorunludur.`);
    }
    if (!/\bmime_type\s*:\s*["']application\/json["']/.test(prizCode)) {
      errors.push(`${prizRel} icinde response_format.mime_type: "application/json" zorunludur.`);
    }
    const prizCustomMatch = FORBIDDEN_INVOICE_CUSTOM_RE.exec(prizCode);
    if (prizCustomMatch) {
      errors.push(`${prizRel} icinde yasak el yapimi fatura sembolu (${prizCustomMatch[0]}) bulunamaz.`);
    }
  }

  const arkaRel = "src/lib/faturaArkaPlanIslemi.ts";
  const arkaContent = readRequired(path.join(SRC, "lib", "faturaArkaPlanIslemi.ts"), arkaRel, errors);
  if (arkaContent) {
    const arkaLineCount = arkaContent.split(/\r?\n/).length;
    if (arkaLineCount > 890) {
      errors.push(`${arkaRel} satir limiti asildi (${arkaLineCount} > 890).`);
    }
    const arkaCode = stripJsComments(arkaContent);
    for (const spec of extractLocalImportSpecifiers(arkaCode)) {
      if (!ALLOWED_ARKA_PLAN_LOCAL_IMPORTS.has(spec)) {
        errors.push(`${arkaRel} icinde izin disi yerel import (${spec}) yasaktir.`);
      }
    }
    const arkaCustomMatch = FORBIDDEN_INVOICE_CUSTOM_RE.exec(arkaCode);
    if (arkaCustomMatch) {
      errors.push(`${arkaRel} icinde yasak el yapimi fatura sembolu (${arkaCustomMatch[0]}) bulunamaz.`);
    }
  }

  for (const [relLabel, filePath, allowStage2DraftAfter] of [
    ["src/lib/faturaArkaPlanIslemi.ts", path.join(SRC, "lib", "faturaArkaPlanIslemi.ts"), true],
    ["src/app/api/fatura-oku/route.ts", path.join(SRC, "app", "api", "fatura-oku", "route.ts"), false],
    ["src/app/api/fatura-islem/route.ts", path.join(SRC, "app", "api", "fatura-islem", "route.ts"), true],
  ]) {
    const content = readRequired(filePath, relLabel, errors);
    if (!content) continue;
    const code = stripJsComments(content);
    if (/\.interactions\.create\s*\(/.test(code)) {
      errors.push(`${relLabel} icinde dogrudan interactions.create cagrisi yasaktir.`);
    }
    if (/\bnew\s+GoogleGenAI\b/.test(code)) {
      errors.push(`${relLabel} icinde dogrudan new GoogleGenAI kullanimi yasaktir.`);
    }
    if (/\bstream\s*:\s*true\b/.test(code)) {
      errors.push(`${relLabel} icinde yasak stream: true SSE dongusu kullanilamaz.`);
    }
    if (/\bfile_search\b/.test(code)) {
      errors.push(`${relLabel} icinde yasak file_search kullanilamaz.`);
    }
    const manualLoopMatch = FORBIDDEN_INVOICE_MANUAL_LOOP_RE.exec(code);
    if (manualLoopMatch) {
      errors.push(`${relLabel} icinde el yapimi cok turlu dongu sembolu (${manualLoopMatch[0]}) yasaktir.`);
    }
    const afterBlocks = extractCallBlocks(code, "after");
    if (!allowStage2DraftAfter && afterBlocks.length > 0) {
      errors.push(`${relLabel} icinde after() cagrisi yasaktir.`);
    }
    if (
      allowStage2DraftAfter &&
      (afterBlocks.length > 1 || afterBlocks.some((block) => !/\bfaturaTaslakYanitiniHazirla\s*\(/.test(block)))
    ) {
      errors.push(`${relLabel} icinde faturaTaslakYanitiniHazirla disinda after() dongusu yasaktir.`);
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
    checkInvoicePureOfficialSdkLock(errors);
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
