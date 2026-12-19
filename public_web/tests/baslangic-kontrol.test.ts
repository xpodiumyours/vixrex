import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const PUBLIC_WEB_DIR = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(PUBLIC_WEB_DIR, "..");
const SCRIPT_PATH = path.join(REPO_ROOT, "tool", "baslangic-kontrol.mjs");
const tempDirs: string[] = [];

const REQUIRED_REPO_FILES = [
  "tool/ajan-baslangic.ps1",
  "tool/baglanti-olcum.mjs",
  "tool/baslangic-kontrol.mjs",
  "docs/AJAN-BASLANGIC.md",
  "AGENTS.md",
  "README.md",
  ".cursorrules",
  ".mcp.json",
  ".gitignore",
  "DESIGN.md",
  "shared/renkler.json",
  "public_web/src/app/v/[slug]/components/VixrexAvatar.tsx",
  "public_web/public/images/vixrex_v_crystal_mascot.webp",
  "public_web/public/vixrex_v_crystal_mascot.png",
  "assets/images/vixrex_v_crystal_mascot.png",
  "public_web/scripts/kontrol/maliyet-egress-bekcisi.mjs",
  "public_web/src/lib/faturaPriz.ts",
  "public_web/src/lib/faturaArkaPlanIslemi.ts",
];

function runGit(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function createTempRepo(): { tempRoot: string; baseSha: string } {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vixrex-baslangic-"));
  tempDirs.push(tempRoot);

  for (const rel of REQUIRED_REPO_FILES) {
    const srcPath = path.join(REPO_ROOT, rel);
    const dstPath = path.join(tempRoot, rel);
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    fs.copyFileSync(srcPath, dstPath);
  }

  fs.mkdirSync(path.join(tempRoot, "public_web", "tests"), { recursive: true });
  fs.writeFileSync(
    path.join(tempRoot, "public_web", "tests", "eski-izinli.test.ts"),
    [
      'const eskiHedef = "src/lib/eski.ts";',
      "export const aktif = eskiHedef.length > 0;",
      "export const birinci = 1;",
      "export const ikinci = 2;",
      "export const ucuncu = 3;",
      "export const dorduncu = 4;",
      "",
    ].join("\n"),
    "utf8",
  );

  runGit(tempRoot, ["init"]);
  runGit(tempRoot, ["config", "user.email", "test@vixrex.local"]);
  runGit(tempRoot, ["config", "user.name", "Vixrex Test"]);
  runGit(tempRoot, ["add", "-A"]);
  runGit(tempRoot, ["commit", "-m", "init"]);

  return { tempRoot, baseSha: runGit(tempRoot, ["rev-parse", "HEAD"]) };
}

function runBaslangic(
  cwd: string,
  args: string[] = [],
  extraEnv: Record<string, string> = {},
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, [SCRIPT_PATH, ...args], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, ...extraEnv },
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

describe("baslangic-kontrol", () => {
  it("mevcut gercek depo kokunde exit 0 verir", () => {
    const result = runBaslangic(REPO_ROOT);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("başlangıç haritası bütünlüğü tamam");
  });

  it("test/ altina lib/ okuyan yeni bir *_test.dart eklendiginde non-zero cikisla reddeder", () => {
    const { tempRoot } = createTempRepo();
    const testDir = path.join(tempRoot, "test");
    fs.mkdirSync(testDir, { recursive: true });
    fs.writeFileSync(
      path.join(testDir, "yeni_sahte_contract_test.dart"),
      'import "dart:io";\nvoid main() {\n  final src = File("lib/main.dart").readAsStringSync();\n  assert(src.isNotEmpty);\n}\n',
      "utf8",
    );

    const result = runBaslangic(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("Kural 30 ihlali");
    expect(result.stdout).toContain("test/yeni_sahte_contract_test.dart");
  });

  it("--pr modunda test dosyasina cok satirli readFileSync + src/ satiri eklendiginde reddeder", () => {
    const { tempRoot, baseSha } = createTempRepo();
    const testFile = path.join(tempRoot, "public_web", "tests", "yeni-kelepce.test.ts");
    fs.writeFileSync(
      testFile,
      'import fs from "node:fs";\nimport path from "node:path";\nconst code = fs.readFileSync(\n  path.join(process.cwd(), "src", "lib", "x.ts"),\n  "utf8",\n);\nexport const ok = code.length > 0;\n',
      "utf8",
    );
    runGit(tempRoot, ["add", "-A"]);
    runGit(tempRoot, ["commit", "-m", "add bad test"]);
    const headSha = runGit(tempRoot, ["rev-parse", "HEAD"]);

    const result = runBaslangic(tempRoot, ["--pr"], {
      BASE_SHA: baseSha,
      HEAD_SHA: headSha,
      PR_BODY: "Graphify etki: baslangic -> tool/baslangic-kontrol.mjs:1",
    });
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("Kural 30 PR engeli");
  });

  it("--pr modunda test dosyasina mesru tests/fixtures/ornek.json okumasi eklendiginde exit 0 verir", () => {
    const { tempRoot, baseSha } = createTempRepo();
    const existingTest = path.join(tempRoot, "public_web", "tests", "eski-izinli.test.ts");
    const prev = fs.readFileSync(existingTest, "utf8");
    fs.writeFileSync(
      existingTest,
      `${prev}\nimport fs from "node:fs";\nconst fixtureData = fs.readFileSync("tests/fixtures/ornek.json", "utf8");\nexport const hasFixture = fixtureData.length > 0;\n`,
      "utf8",
    );
    runGit(tempRoot, ["add", "-A"]);
    runGit(tempRoot, ["commit", "-m", "add fixture read"]);
    const headSha = runGit(tempRoot, ["rev-parse", "HEAD"]);

    const result = runBaslangic(tempRoot, ["--pr"], {
      BASE_SHA: baseSha,
      HEAD_SHA: headSha,
      PR_BODY: "Graphify etki: baslangic -> tool/baslangic-kontrol.mjs:1",
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("başlangıç haritası bütünlüğü tamam");
  });

  it("AGENTS.md icinden gorsele on/arka piksel ve URL mudahale yasagi silinirse non-zero cikisla reddeder", () => {
    const { tempRoot } = createTempRepo();
    const agentsPath = path.join(tempRoot, "AGENTS.md");
    const temizAgents = fs
      .readFileSync(agentsPath, "utf8")
      .replace(/useResmiGorselZemini/g, "removed")
      .replace(/getImageData/g, "removed")
      .replace(/image_surface_color/g, "removed");
    fs.writeFileSync(agentsPath, temizAgents, "utf8");

    const result = runBaslangic(tempRoot);
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("AGENTS.md görsele ön/arka piksel ve URL müdahale yasağını içermiyor");
  });

  it("AGENTS.md icinden Kural 38 veya maliyet-egress-bekcisi kilitleri silinirse non-zero cikisla reddeder", () => {
    const { tempRoot: tempAgents } = createTempRepo();
    const agentsPath = path.join(tempAgents, "AGENTS.md");
    fs.writeFileSync(
      agentsPath,
      fs.readFileSync(agentsPath, "utf8").replace(/Fatura Okuma Hattında Sıfır El Yapımı Kod ve Kapalı Modül Kilidi/g, "removed"),
      "utf8",
    );
    const agentsRes = runBaslangic(tempAgents);
    expect(agentsRes.status).not.toBe(0);
    expect(agentsRes.stdout).toContain("Kural 38");

    const { tempRoot: tempBekci } = createTempRepo();
    const bekciPath = path.join(tempBekci, "public_web", "scripts", "kontrol", "maliyet-egress-bekcisi.mjs");
    fs.writeFileSync(
      bekciPath,
      fs.readFileSync(bekciPath, "utf8").replace(/ALLOWED_FATURA_LIB_FILES/g, "REMOVED_SET"),
      "utf8",
    );
    const bekciRes = runBaslangic(tempBekci);
    expect(bekciRes.status).not.toBe(0);
    expect(bekciRes.stdout).toContain("Kural 38 kapalı modül");

    const { tempRoot: tempPriz } = createTempRepo();
    const prizPath = path.join(tempPriz, "public_web", "src", "lib", "faturaPriz.ts");
    fs.writeFileSync(
      prizPath,
      `${fs.readFileSync(prizPath, "utf8")}\nexport const leak = { thinking_level: "low" };\n`,
      "utf8",
    );
    const prizRes = runBaslangic(tempPriz);
    expect(prizRes.status).not.toBe(0);
    expect(prizRes.stdout).toContain("thinking_level");
  }, 120000);
});
