import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.argv[2] ?? process.cwd());
const SRC = path.join(ROOT, "src");
const TESTS = path.join(ROOT, "tests");
const CODE_FILE_RE = /\.(ts|tsx|js|mjs|jsx)$/;

const MAX_NEW_FILE_LINES = 600;

const ZERO_TOLERANCE_SRC_RULES = [
  {
    name: "TypeScript kontrol susturma (@ts-ignore / @ts-nocheck / @ts-expect-error)",
    regex: /@ts-(?:ignore|nocheck|expect-error)\b/g,
  },
  {
    name: "Tip guvenligi kacisi (as any / : any)",
    regex: /(?:\bas\s+any\b|:\s*any\b)/g,
  },
  {
    name: "Uretim kodunda unutulan console.log",
    regex: /\bconsole\.log\s*\(/g,
  },
  {
    name: "Yarim birakilan is isareti (TODO / FIXME / HACK / XXX)",
    regex: /\/\/\s*(?:TODO|FIXME|HACK|XXX)\b/gi,
  },
];

const TEST_SKIP_RE = /\b(?:it|test|describe)\.(?:skip|only)\s*\(|\bx(?:it|test|describe)\s*\(/g;
const ESLINT_DISABLE_RE = /eslint-disable/g;
const EMPTY_CATCH_RE = /\bcatch\s*(?:\([^)]*\))?\s*\{\s*(?:(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)\s*)*\}/g;

// Mevcut tavan degerleri (ratchet): yeni dosya eklenemez, mevcut dosyalarda sayi artirilamaz.
const ESLINT_DISABLE_BASELINE = {
  "src/app/(site)/kesfet/[kategori]/page.tsx": 1,
  "src/app/v/[slug]/OwnerAssistantPanel.tsx": 1,
  "src/app/v/[slug]/blog-yonetim/page.tsx": 1,
  "src/app/v/[slug]/components/ImagePickerPanel.tsx": 1,
  "src/app/v/[slug]/components/SpotlightGuide.tsx": 1,
  "src/components/app/VitrinQrSheet.tsx": 1,
  "src/components/kesfet/VitrinKarti.tsx": 1,
  "src/components/landing/PhoneMockupSlaytlari.tsx": 2,
  "src/components/landing/TemplateCatalog.tsx": 1,
  "src/components/owner/FaturaCanliAkisPaneli.tsx": 1,
  "src/components/owner/InvoiceToProducts.tsx": 1,
};

const EMPTY_CATCH_BASELINE = {
  "src/proxy.ts": 1,
  "src/app/api/create-draft-store/route.ts": 1,
  "src/app/api/izin-talebi/route.ts": 1,
  "src/app/api/owner-publish/route.ts": 1,
  "src/app/app/hesap/page.tsx": 1,
  "src/app/app/profil/page.tsx": 1,
  "src/app/v/[slug]/OwnerAssistantPanel.tsx": 2,
  "src/app/v/[slug]/OwnerWorkspaceShell.tsx": 1,
  "src/app/v/[slug]/hooks/useOwnerChat.ts": 2,
  "src/components/kesfet/KesfetIcerik.tsx": 1,
  "src/components/landing/LandingAsistanSohbeti.tsx": 2,
  "src/components/landing/LandingChatWrapper.tsx": 1,
  "src/components/owner/InvoiceToProducts.tsx": 1,
  "src/components/owner/OwnerProductManager.tsx": 1,
  "src/components/owner/VitrinPaylasimKarti.tsx": 1,
  "src/lib/assistantConversation.ts": 1,
  "src/lib/guestDeviceSession.ts": 1,
  "src/lib/landingAsistanAkisi.ts": 2,
  "src/lib/productQueue.ts": 1,
  "src/lib/productRichData.ts": 1,
  "src/lib/siteUrl.ts": 1,
  "src/lib/vitrinCart.ts": 1,
  "src/lib/vitrinZiyaretAnahtari.ts": 2,
  "src/lib/vixrexNluPipeline.ts": 2,
  "src/lib/workingDraftBroadcast.ts": 1,
};

const BIG_FILE_BASELINE = {
  "src/app/api/create-store/route.ts": 655,
  "src/app/v/[slug]/OwnerAssistantPanel.tsx": 1230,
  "src/app/v/[slug]/ProductCatalog.tsx": 856,
  "src/app/v/[slug]/VitrinProfileView.tsx": 1435,
  "src/app/v/[slug]/page.tsx": 1062,
  "src/app/v/[slug]/hooks/useOwnerActions.ts": 960,
  "src/components/landing/LandingAsistanSohbeti.tsx": 1229,
  "src/components/owner/InvoiceToProducts.tsx": 2055,
  "src/components/owner/OwnerProductManager.tsx": 1592,
  "src/components/owner/VitrinimEditor.tsx": 625,
  "src/lib/faturaUrunHazirlama.ts": 1037,
  "src/lib/productCardPresentation.ts": 805,
  "src/lib/sektorelSablonlar.ts": 648,
  "src/lib/vitrinFieldSchema.ts": 658,
};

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
  return files.sort();
}

function countMatches(content, regex) {
  const fresh = new RegExp(regex.source, regex.flags);
  const matches = content.match(fresh);
  return matches ? matches.length : 0;
}

function countLines(content) {
  if (!content) return 0;
  return content.replace(/\r?\n$/, "").split(/\r?\n/).length;
}

function main() {
  const errors = [];
  const srcFiles = walkCodeFiles(SRC);
  const testFiles = walkCodeFiles(TESTS);

  if (srcFiles.length === 0) {
    errors.push(`Kaynak dosya bulunamadi: ${toPosix(path.relative(ROOT, SRC)) || "src"}`);
  }

  for (const filePath of srcFiles) {
    const rel = toPosix(path.relative(ROOT, filePath));
    const content = fs.readFileSync(filePath, "utf8");

    for (const rule of ZERO_TOLERANCE_SRC_RULES) {
      const count = countMatches(content, rule.regex);
      if (count > 0) {
        errors.push(`${rel}: ${rule.name} yasak (${count} adet bulundu).`);
      }
    }

    const eslintCount = countMatches(content, ESLINT_DISABLE_RE);
    const eslintLimit = ESLINT_DISABLE_BASELINE[rel] ?? 0;
    if (eslintCount > eslintLimit) {
      errors.push(
        `${rel}: yeni eslint-disable eklenemez (bulunan: ${eslintCount}, izin verilen tavan: ${eslintLimit}).`,
      );
    }

    const emptyCatchCount = countMatches(content, EMPTY_CATCH_RE);
    const emptyCatchLimit = EMPTY_CATCH_BASELINE[rel] ?? 0;
    if (emptyCatchCount > emptyCatchLimit) {
      errors.push(
        `${rel}: yeni bos catch blogu (sessiz hata yutma) eklenemez (bulunan: ${emptyCatchCount}, tavan: ${emptyCatchLimit}).`,
      );
    }

    if (!rel.startsWith("src/data/")) {
      const lines = countLines(content);
      const lineLimit = BIG_FILE_BASELINE[rel] ?? MAX_NEW_FILE_LINES;
      if (lines > lineLimit) {
        errors.push(
          `${rel}: dosya sisirme siniri asildi (${lines} satir > tavan ${lineLimit} satir). Kodu kucuk modullere bolun.`,
        );
      }
    }
  }

  for (const filePath of testFiles) {
    const rel = toPosix(path.relative(ROOT, filePath));
    const content = fs.readFileSync(filePath, "utf8");
    const skipCount = countMatches(content, TEST_SKIP_RE);
    if (skipCount > 0) {
      errors.push(`${rel}: susturulmus veya odaklanmis test (.skip/.only/xit) yasak (${skipCount} adet).`);
    }
  }

  if (errors.length > 0) {
    console.error("HATA: kod-kalite-bekcisi ihlalleri bulundu:");
    for (const err of errors) {
      console.error(`- ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `OK: kod-kalite-bekcisi gecti (${srcFiles.length} kaynak dosya, ${testFiles.length} test dosyasi dogrulandi).`,
  );
}

main();
