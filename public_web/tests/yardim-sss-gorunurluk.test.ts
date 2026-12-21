import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import YardimPage from "@/app/(site)/yardim/page";

describe("Yardım ve Destek sayfası SSS kart kontrastı", () => {
  it("SSS kutularını beyaz zemin yerine koyu kart zemininde (bg-lp-surface) gösterir", () => {
    const html = renderToStaticMarkup(createElement(YardimPage));
    expect(html).toContain("Vitrin nasıl yayınlanır?");
    expect(html).toContain("Ürünleri nasıl eklerim?");
    expect(html).toContain("Müşteriler vitrinimi nasıl görür?");
    expect(html).toContain("Rafta Ayırt ve ürün yönetimi nasıl çalışır?");
    expect(html).toContain("Verilerimi nasıl silebilirim?");
    expect(html).toContain("bg-lp-surface");
    expect(html).not.toContain("bg-white");
  });
});
