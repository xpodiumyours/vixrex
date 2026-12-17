import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const errors = [];
const warnings = [];
const LEGACY_DART_TEXT_READ_ALLOWLIST = new Set([
  "test/bolumler_ilk_yayinda_test.dart",
  "test/gps_adres_test.dart",
  "test/hayalet_vitrin_test.dart",
  "test/kimlik_anonim_oturum_test.dart",
  "test/owner_preview_baseline_contract_test.dart",
  "test/premium_service_contract_test.dart",
  "test/store_authorization_contract_test.dart",
  "test/vitrin_silme_test.dart",
  "test/vixrex_tab_owner_workspace_test.dart",
  "test/vixrex_yayin_yasal_kapi_test.dart",
]);
const DART_RAW_READ_RE = /\b(?:readAsStringSync|readAsString)\s*\(/;
const DART_LIB_TARGET_RE = /(?:["'`/\\]lib[/\\]|["'`]lib["'`]|\.dart["'`])/;
const DART_IMPORT_LINE_RE = /^\s*import\s+["'][^"']+["'][^;]*;/gm;
const PR_TEST_FILE_EXCLUDE = new Set([
  "public_web/tests/maliyet-egress-bekcisi.test.ts",
  "public_web/tests/baslangic-kontrol.test.ts",
]);
const PR_RAW_READ_RE = /\b(?:readFileSync|readFile|readAsStringSync|readAsString)\s*\(/;
const PR_APP_TARGET_RE = /(?:(?:["'`/]|\\{1,2})(?:src|lib)(?:\/|\\{1,2})|\.\.(?:\/|\\{1,2})(?:src|lib)(?:\/|\\{1,2}|["'`])|["'`](?:public_web(?:\/|\\{1,2})src|src|lib)["'`]|\.(?:tsx|dart)["'`])/;
const JS_OR_DART_IMPORT_LINE_RE = /^\s*import\s+(?:type\s+)?(?:[A-Za-z0-9_$\s{},*]+?\s+from\s+)?["'][^"']+["'][^;]*;?/gm;

function walkDartTests(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDartTests(fullPath));
    } else if (entry.isFile() && entry.name.endsWith("_test.dart")) {
      results.push(fullPath);
    }
  }
  return results;
}

function read(rel) {
  try {
    return fs.readFileSync(rel, "utf8");
  } catch {
    return "";
  }
}

function must(ok, message) {
  if (!ok) errors.push(message);
}

const requiredFiles = [
  "tool/ajan-baslangic.ps1",
  "tool/baglanti-olcum.mjs",
  "tool/baslangic-kontrol.mjs",
  "docs/AJAN-BASLANGIC.md",
  "AGENTS.md",
  "README.md",
  ".cursorrules",
  ".mcp.json",
  "DESIGN.md",
];
for (const file of requiredFiles) must(fs.existsSync(file), "eksik dosya: " + file);

const agents = read("AGENTS.md");
must(/tool\/ajan-baslangic\.ps1/.test(agents), "AGENTS.md açılış kapısı satırını içermiyor");
must(/Graphify etki/i.test(agents), "AGENTS.md 'Graphify etki' kanıt kuralını içermiyor");
must(
  /ÜST ANAYASA/.test(agents) && /Eski Test Kırıldı Diye Silinen Kodu Geri Yazma Yasağı/.test(agents),
  "AGENTS.md üst anayasa (silinen el yapımı kodu geri yazma yasağı) bölümünü içermiyor",
);
must(
  /maliyet-egress-bekcisi\.mjs/.test(agents) && /Kural 30|Metin arayan sahte sözleşme testi yasağı/.test(agents),
  "AGENTS.md Kural 30 makine kancası kaydını içermiyor",
);
must(
  /useResmiGorselZemini|getImageData/.test(agents) && /image_surface_color/.test(agents),
  "AGENTS.md görsele ön/arka piksel ve URL müdahale yasağını içermiyor",
);
must(
  /Fatura Okuma Hattında Sıfır El Yapımı Kod ve Kapalı Modül Kilidi/.test(agents) &&
    /checkInvoicePureOfficialSdkLock/.test(agents),
  "AGENTS.md Kural 38 (Fatura Okuma Hattında Sıfır El Yapımı Kod ve Kapalı Modül Kilidi) maddesini içermiyor",
);

const bekciYolu = "public_web/scripts/kontrol/maliyet-egress-bekcisi.mjs";
const bekci = read(bekciYolu);
must(bekci.length > 0, "eksik bekçi dosyası: " + bekciYolu);
must(
  /checkInvoicePureOfficialSdkLock/.test(bekci) &&
    /ALLOWED_FATURA_LIB_FILES/.test(bekci) &&
    /THINKING_LEVEL_OVERRIDE_RE/.test(bekci) &&
    /\b1315\b/.test(bekci) &&
    /\b1050\b/.test(bekci),
  bekciYolu + " Kural 38 kapalı modül ve saf SDK kilitlerini içermiyor",
);

const faturaPrizYolu = "public_web/src/lib/faturaPriz.ts";
const faturaPriz = read(faturaPrizYolu);
must(faturaPriz.length > 0, "eksik dosya: " + faturaPrizYolu);
if (faturaPriz.length > 0) {
  const prizSatirSayisi = faturaPriz.split(/\r?\n/).length;
  must(prizSatirSayisi <= 1315, faturaPrizYolu + " satır tavanı aşıldı (" + prizSatirSayisi + " > 1315)");
  must(!/["'`]?\bthinking_level\b["'`]?\s*:/i.test(faturaPriz), faturaPrizYolu + " içinde thinking_level override yasaktır");
}

const faturaArkaPlanYolu = "public_web/src/lib/faturaArkaPlanIslemi.ts";
const faturaArkaPlan = read(faturaArkaPlanYolu);
must(faturaArkaPlan.length > 0, "eksik dosya: " + faturaArkaPlanYolu);
if (faturaArkaPlan.length > 0) {
  const arkaSatirSayisi = faturaArkaPlan.split(/\r?\n/).length;
  must(arkaSatirSayisi <= 1050, faturaArkaPlanYolu + " satır tavanı aşıldı (" + arkaSatirSayisi + " > 1050)");
}

const readme = read("README.md");
must(/docs\/AJAN-BASLANGIC\.md/.test(readme), "README.md başlangıç haritasına bağlantı vermiyor");

const design = read("DESIGN.md");
must(/Durum:\*\*\s*Kilitli/.test(design), "DESIGN.md kurucu kararıyla kilitli değil ('Durum: Kilitli' satırı yok)");
must(/Tek Marka Mavisi/.test(design) && /#147DFF/.test(design), "DESIGN.md tek marka mavisi kararını (#147DFF) içermiyor");

let renkPrimary = "";
try {
  renkPrimary = (JSON.parse(read("shared/renkler.json")).renkler || []).find((renk) => renk.anahtar === "primary")?.hex || "";
} catch {
  errors.push("shared/renkler.json geçerli JSON değil");
}
const designPrimary = (design.match(/\|\s*`primary`[^|]*\|\s*`(#[0-9A-Fa-f]{6})`/) || [])[1] || "";
must(Boolean(designPrimary), "DESIGN.md primary renk token satırını içermiyor");
if (designPrimary && renkPrimary) {
  must(
    designPrimary.toUpperCase() === renkPrimary.toUpperCase(),
    "DESIGN.md primary (" + designPrimary + ") shared/renkler.json primary (" + renkPrimary + ") ile ayrışmış",
  );
}

const avatarYolu = "public_web/src/app/v/[slug]/components/VixrexAvatar.tsx";
const avatar = read(avatarYolu);
must(avatar.length > 0, "eksik dosya: " + avatarYolu);
must(!/rgba\(\s*56\s*,\s*160\s*,\s*228/.test(avatar), "VixrexAvatar.tsx eski #38A0E4 parıltısını (rgba(56,160,228,...)) hâlâ kullanıyor");
must(/rgba\(\s*20\s*,\s*125\s*,\s*255/.test(avatar), "VixrexAvatar.tsx parıltısı DESIGN.md marka mavisine (#147DFF) bağlı değil");

const logoDosyalari = [
  "public_web/public/images/vixrex_v_crystal_mascot.webp",
  "public_web/public/vixrex_v_crystal_mascot.png",
  "assets/images/vixrex_v_crystal_mascot.png",
];
for (const file of logoDosyalari) must(fs.existsSync(file), "eksik resmi logo dosyası: " + file);

const doc = read("docs/AJAN-BASLANGIC.md");
const docDate = doc.match(/Son doğrulama:\s*(\d{4}-\d{2}-\d{2})/);
if (!docDate) {
  errors.push("docs/AJAN-BASLANGIC.md 'Son doğrulama: YYYY-MM-DD' satırını içermiyor");
} else {
  const ageDays = Math.floor((Date.now() - new Date(docDate[1] + "T00:00:00Z").getTime()) / 86400000);
  if (ageDays > 60) errors.push("docs/AJAN-BASLANGIC.md " + ageDays + " gündür doğrulanmamış (60 gün sınırı)");
  else if (ageDays > 30) warnings.push("docs/AJAN-BASLANGIC.md " + ageDays + " gündür doğrulanmamış (30 gün uyarısı)");
}

try {
  const mcp = JSON.parse(read(".mcp.json"));
  const servers = mcp.mcpServers || {};
  must(Boolean(servers.graphify), ".mcp.json graphify sunucusunu içermiyor");
  must(Boolean(servers.vercel), ".mcp.json vercel sunucusunu içermiyor");
} catch {
  errors.push(".mcp.json geçerli JSON değil");
}

const gitignore = read(".gitignore");
must(/graphify-out\//.test(gitignore), ".gitignore graphify-out/ dizinini dışlamıyor");

for (const filePath of walkDartTests("test")) {
  const relPath = filePath.split(path.sep).join("/");
  const content = read(filePath);
  if (!DART_RAW_READ_RE.test(content)) continue;
  const contentWithoutImports = content.replace(DART_IMPORT_LINE_RE, "");
  if (DART_LIB_TARGET_RE.test(contentWithoutImports) && !LEGACY_DART_TEXT_READ_ALLOWLIST.has(relPath)) {
    errors.push("Kural 30 ihlali — kaynak kodu metin olarak okuyan yeni Dart testi yasaktır: " + relPath);
  }
}

const isPrMode = process.argv.includes("--pr");
if (isPrMode) {
  const prAuthor = (process.env.PR_AUTHOR || "").toLowerCase();
  const body = process.env.PR_BODY || "";
  const base = process.env.BASE_SHA || "";
  const head = process.env.HEAD_SHA || "HEAD";
  if (prAuthor === "dependabot[bot]") {
    warnings.push("PR modu: dependabot[bot] bağımlılık güncellemesi, Graphify etki satırı muaf");
  } else if (!base) {
    warnings.push("PR modu: BASE_SHA yok, değişiklik listesi okunamadı");
  } else {
    let changed = [];
    try {
      changed = execFileSync("git", ["diff", "--name-only", base + "..." + head], { encoding: "utf8" })
        .split(/\r?\n/)
        .filter(Boolean);
    } catch (e) {
      errors.push("değişiklik listesi okunamadı: " + String(e.message || e).slice(0, 120));
    }
    const codePrefixes = ["lib/", "public_web/", "supabase/", "shared/", "android/", "ios/", "web/", "test/", "integration_test/", "tool/"];
    const codeChanged = changed.filter((f) => codePrefixes.some((p) => f.startsWith(p)));
    if (codeChanged.length > 0) {
      const etkiSatirlari = body.split(/\r?\n/).filter((satir) => /graphify\s*etki/i.test(satir));
      if (etkiSatirlari.length === 0) {
        errors.push(
          "Kod değişikliği var ama PR gövdesinde 'Graphify etki:' satırı yok. " +
            "Etkiyi `graphify affected <Sembol>` (veya MCP graphify_impact) ile çıkar ve PR gövdesine yaz. " +
            "Değişen kod dosyası sayısı: " +
            codeChanged.length,
        );
      } else {
        const ayrac = String.fromCharCode(92);
        const metin = etkiSatirlari.join(" ").split(ayrac).join("/");
        const refs = [...metin.matchAll(/([A-Za-z0-9_./@\[\]-]+\.[A-Za-z0-9]+):[Ll]?(\d+)/g)];
        const gercek = refs.filter((eslesme) => {
          try {
            return fs.statSync(eslesme[1]).isFile();
          } catch {
            return false;
          }
        });
        if (gercek.length === 0) {
          errors.push(
            "'Graphify etki:' satırı gerçek bir dosya:satır kanıtı içermiyor" +
              (refs.length > 0
                ? " (yazılan: " + refs.map((e) => e[1] + ":" + e[2]).join(", ") + ")"
                : " (hiç dosya:satır yok)") +
              '. graphify affected <Sembol> çıktısından dosya:satır yaz; "bulunamadı" tek başına kanıt sayılmaz.',
          );
        }
      }
    }
    const changedTestFiles = changed.filter(
      (f) =>
        !PR_TEST_FILE_EXCLUDE.has(f) &&
        (f.startsWith("public_web/tests/") || f.startsWith("test/") || /\.(?:test|spec)\.[jt]sx?$|_test\.dart$/.test(f)),
    );
    for (const f of changedTestFiles) {
      let diffOut = "";
      try {
        diffOut = execFileSync("git", ["diff", "-U3", base + "..." + head, "--", f], { encoding: "utf8" });
      } catch {
        continue;
      }
      const hunks = [];
      let current = null;
      for (const line of diffOut.split(/\r?\n/)) {
        if (line.startsWith("@@")) {
          if (current) hunks.push(current);
          current = { added: [], contextAndAdded: [] };
          continue;
        }
        if (!current) continue;
        if (line.startsWith("+") && !line.startsWith("+++")) {
          const text = line.slice(1);
          current.added.push(text);
          current.contextAndAdded.push(text);
        } else if (line.startsWith(" ")) {
          current.contextAndAdded.push(line.slice(1));
        }
      }
      if (current) hunks.push(current);
      for (const hunk of hunks) {
        if (!PR_RAW_READ_RE.test(hunk.added.join("\n"))) continue;
        const hunkBody = hunk.contextAndAdded.join("\n").replace(JS_OR_DART_IMPORT_LINE_RE, "");
        if (PR_APP_TARGET_RE.test(hunkBody)) {
          errors.push(
            "Kural 30 PR engeli — '" +
              f +
              "' test dosyasına kaynak kodu düz metin gibi okuyan (readFileSync/readAsStringSync) yeni kelepçe eklenemez.",
          );
          break;
        }
      }
    }
  }
}

for (const w of warnings) console.log("UYARI: " + w);
for (const e of errors) console.log("HATA: " + e);
if (errors.length > 0) {
  console.log("SONUÇ: " + errors.length + " hata — başlangıç haritası eksik.");
  process.exit(1);
}
console.log("SONUÇ: başlangıç haritası bütünlüğü tamam (" + warnings.length + " uyarı).");
