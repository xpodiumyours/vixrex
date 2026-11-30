import fs from "node:fs";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const errors = [];
const warnings = [];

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

const readme = read("README.md");
must(/docs\/AJAN-BASLANGIC\.md/.test(readme), "README.md başlangıç haritasına bağlantı vermiyor");
must(/docs\/FATURA-KART-HATTI-KARARLARI\.md/.test(readme), "README.md güncel fatura karar belgesine bağlantı vermiyor");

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

const presets = ["openrouter/preset-okuma.json", "openrouter/preset-kart.json", "openrouter/preset-gorsel-secim.json"];
for (const file of presets) must(fs.existsSync(file), "eksik preset dosyası: " + file);

const gitignore = read(".gitignore");
must(/graphify-out\//.test(gitignore), ".gitignore graphify-out/ dizinini dışlamıyor");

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
  }
}

for (const w of warnings) console.log("UYARI: " + w);
for (const e of errors) console.log("HATA: " + e);
if (errors.length > 0) {
  console.log("SONUÇ: " + errors.length + " hata — başlangıç haritası eksik.");
  process.exit(1);
}
console.log("SONUÇ: başlangıç haritası bütünlüğü tamam (" + warnings.length + " uyarı).");
