import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const PUBLIC_WEB_DIR = path.resolve(import.meta.dirname, "..");
const SCRIPT_PATH = path.join(PUBLIC_WEB_DIR, "scripts", "kontrol", "kod-kalite-bekcisi.mjs");
const tempDirs: string[] = [];

function createTempProject(): string {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vixrex-kalite-bekci-"));
  tempDirs.push(tempRoot);
  fs.mkdirSync(path.join(tempRoot, "src", "lib"), { recursive: true });
  fs.mkdirSync(path.join(tempRoot, "tests"), { recursive: true });
  fs.writeFileSync(
    path.join(tempRoot, "src", "lib", "ornek.ts"),
    "export function topla(a: number, b: number): number {\n  return a + b;\n}\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(tempRoot, "tests", "ornek.test.ts"),
    'import { describe, expect, it } from "vitest";\ndescribe("ornek", () => { it("ok", () => expect(1).toBe(1)); });\n',
    "utf8",
  );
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

describe("kod-kalite-bekcisi", () => {
  it("mevcut public_web uzerinde exit 0 verir", () => {
    const result = runGuard();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("OK:");
  });

  it("@ts-ignore eklendiginde reddeder", () => {
    const root = createTempProject();
    fs.writeFileSync(
      path.join(root, "src", "lib", "ornek.ts"),
      "// @ts-ignore\nexport const x = 1;\n",
      "utf8",
    );
    const result = runGuard(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("@ts-ignore");
  });

  it("as any veya : any kullanildiginda reddeder", () => {
    const root = createTempProject();
    fs.writeFileSync(
      path.join(root, "src", "lib", "ornek.ts"),
      "export const x = ({} as any);\n",
      "utf8",
    );
    const result = runGuard(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("as any");
  });

  it("uretim kodunda console.log eklendiginde reddeder", () => {
    const root = createTempProject();
    fs.writeFileSync(
      path.join(root, "src", "lib", "ornek.ts"),
      'console.log("debug");\nexport const x = 1;\n',
      "utf8",
    );
    const result = runGuard(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("console.log");
  });

  it("TODO/FIXME isareti eklendiginde reddeder", () => {
    const root = createTempProject();
    fs.writeFileSync(
      path.join(root, "src", "lib", "ornek.ts"),
      "// TODO: sonra duzelt\nexport const x = 1;\n",
      "utf8",
    );
    const result = runGuard(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("TODO");
  });

  it("yeni eslint-disable eklendiginde reddeder", () => {
    const root = createTempProject();
    fs.writeFileSync(
      path.join(root, "src", "lib", "ornek.ts"),
      "// eslint-disable-next-line\nexport const x = 1;\n",
      "utf8",
    );
    const result = runGuard(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("eslint-disable");
  });

  it("yeni bos catch blogu eklendiginde reddeder", () => {
    const root = createTempProject();
    fs.writeFileSync(
      path.join(root, "src", "lib", "ornek.ts"),
      "export function dene() { try { return 1; } catch {} }\n",
      "utf8",
    );
    const result = runGuard(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("bos catch");
  });

  it("600 satiri asan yeni kaynak dosyayi reddeder", () => {
    const root = createTempProject();
    const lines = Array.from({ length: 605 }, (_, i) => `export const v${i} = ${i};`).join("\n");
    fs.writeFileSync(path.join(root, "src", "lib", "ornek.ts"), lines, "utf8");
    const result = runGuard(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("dosya sisirme siniri");
  });

  it("test dosyasinda it.skip kullanildiginda reddeder", () => {
    const root = createTempProject();
    fs.writeFileSync(
      path.join(root, "tests", "ornek.test.ts"),
      'import { describe, it } from "vitest";\ndescribe("x", () => { ' + "it." + 'skip("y", () => {}); });\n',
      "utf8",
    );
    const result = runGuard(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(".skip");
  });
});
