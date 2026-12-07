import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/fatura-okuyucu-durumu/route";

const oldGeminiKey = process.env.GEMINI_API_KEY;
const oldGoogleKey = process.env.GOOGLE_API_KEY;

beforeEach(() => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;
});

afterEach(() => {
  if (oldGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = oldGeminiKey;
  if (oldGoogleKey === undefined) delete process.env.GOOGLE_API_KEY;
  else process.env.GOOGLE_API_KEY = oldGoogleKey;
});

describe("gerçek otomatik fatura işleyicisi durumu", () => {
  it("GEMINI_API_KEY ve GOOGLE_API_KEY yokken hazır değildir", async () => {
    const res = await GET();
    expect(await res.json()).toEqual({ hazir: false });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("yalnız boşluk içeren anahtarlarla hazır değildir", async () => {
    process.env.GEMINI_API_KEY = "   ";
    process.env.GOOGLE_API_KEY = "   ";
    const res = await GET();
    expect(await res.json()).toEqual({ hazir: false });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("GEMINI_API_KEY varken hazırdır", async () => {
    process.env.GEMINI_API_KEY = "unit-test-key";
    expect(await (await GET()).json()).toEqual({ hazir: true });
  });

  it("GOOGLE_API_KEY varken hazırdır", async () => {
    process.env.GOOGLE_API_KEY = "unit-test-google-key";
    expect(await (await GET()).json()).toEqual({ hazir: true });
  });

  it("anahtar ve özel iş verisi hiçbir şekilde dışarı verilmez", async () => {
    process.env.GEMINI_API_KEY = "UNIT_KEY_PRIVATE_TEST";
    const res = await GET();
    expect(await res.text()).toBe('{"hazir":true}');
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
