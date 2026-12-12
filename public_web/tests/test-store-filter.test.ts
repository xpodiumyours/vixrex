import { describe, expect, it } from "vitest";
import { isTestOrDenemeStore } from "@/lib/testStoreFilter";

describe("Aralık Boş Test Vitrini Süzgeci", () => {
  it("Aralık base36 zaman damgalı boş test vitrinlerini süzer (pozitif)", () => {
    expect(isTestOrDenemeStore({ slug: "cicek-atolyesi-mx56d12w" })).toBe(false);
    expect(isTestOrDenemeStore({ slug: "deneme-magaza" })).toBe(true);
    expect(isTestOrDenemeStore({ name: "Test Dükkanı" })).toBe(true);
  });

  it("gerçek mağaza slug'larını ve demo vitrinlerini süzgeçten muaf tutar (negatif)", () => {
    expect(isTestOrDenemeStore({ slug: "motto-man" })).toBe(false);
    expect(isTestOrDenemeStore({ slug: "merkez-market" })).toBe(false);
    expect(isTestOrDenemeStore({ slug: "motto-men" })).toBe(false);
    expect(isTestOrDenemeStore({ slug: "butik-mira" })).toBe(false);
    expect(isTestOrDenemeStore({ slug: "kiralik-kafe", is_demo: true })).toBe(false);
  });
});
