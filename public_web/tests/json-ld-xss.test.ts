import { describe, expect, it } from "vitest";
import { safeJsonLdHtml } from "@/lib/jsonLd";

describe("safeJsonLdHtml", () => {
  it("< karakterini kacirir ve script kapatma enjeksiyonunu onler", () => {
    const kotu = { name: "</script><script>alert(1)</script>" };
    const cikti = safeJsonLdHtml(kotu);
    expect(cikti).not.toContain("</script>");
    expect(cikti).toContain("\\u003cscript>");
  });

  it("normal veriyi bozmaz ve JSON.parse ile birebir geri okunur", () => {
    const veri = { name: "Kadıköy Butik", price: 199.9, ok: true };
    const cikti = safeJsonLdHtml(veri);
    expect(JSON.parse(cikti)).toEqual(veri);
  });
});
