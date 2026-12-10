import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sbMocks = vi.hoisted(() => ({
  aktifBelge: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => {
      const z = {
        select: () => z,
        eq: () => z,
        in: () => z,
        limit: () => z,
        maybeSingle: async () => ({ data: sbMocks.aktifBelge, error: null }),
      };
      return z;
    },
  },
}));

import PrivacyPage from "@/app/privacy/page";
import LegalTypePage from "@/app/legal/[type]/page";

describe("Canlı Hukuk Metinleri — Ham Fatura İmhası ve 14 Gün / 90 Gün Pilot Uyumu", () => {
  beforeEach(() => {
    sbMocks.aktifBelge = null;
  });

  it("/privacy sayfası ham fatura/irsaliye arşivsiz imha ve 14 gün misafir / 90 gün Üretici Pilot kuralını çelişkisiz içerir", () => {
    const html = renderToStaticMarkup(createElement(PrivacyPage));
    expect(html).toContain("fiyatsız sevk irsaliyesi");
    expect(html).toContain("vitrine yansıtılmaz");
    expect(html).toContain("arşivlenmeksizin kalıcı olarak silinir");
    expect(html).toContain("14 gün sonunda otomatik olarak temizlenir");
    expect(html).toContain("90 günlük Üretici Pilot Uygulaması");
    expect(html).toContain("10 ürün kartı");
    expect(html).toContain("cezai biçimde silinmez");
  });

  it("/legal/terms yedek ve eski veritabanı sürümlerinde 14 gün misafir ve 90 gün pilot kuralını çelişkisiz birleştirir", async () => {
    const yedekAgac = await LegalTypePage({ params: Promise.resolve({ type: "terms" }) });
    const yedekHtml = renderToStaticMarkup(yedekAgac);
    expect(yedekHtml).toContain("arşivlenmeksizin kalıcı olarak silinir");
    expect(yedekHtml).toContain("14 gün sonunda otomatik olarak temizlenir");
    expect(yedekHtml).toContain("90 günlük Üretici Pilot Uygulaması");
    expect(yedekHtml).toContain("10 ürün kartı");

    sbMocks.aktifBelge = {
      title: "Kullanım Şartları",
      subtitle: "Eski DB satırı simülasyonu",
      version: "terms-2026-11-30",
      sections: [
        {
          title: "6. Abonelik Süresi ve İptal",
          body: "Abonelikler dönem sonunda iptal edilir. Herhangi bir hesaba bağlanmamış ücretsiz deneme vitrinleri 14 gün sonunda otomatik olarak silinir.",
        },
      ],
    };
    const canliEskiDbAgac = await LegalTypePage({ params: Promise.resolve({ type: "terms" }) });
    const canliEskiDbHtml = renderToStaticMarkup(canliEskiDbAgac);
    expect(canliEskiDbHtml).toContain("arşivlenmeksizin kalıcı olarak silinir");
    expect(canliEskiDbHtml).toContain("90 günlük Üretici Pilot Uygulaması");
    expect(canliEskiDbHtml).toContain("10 ürün kartı");
    expect(canliEskiDbHtml).not.toContain("otomatik olarak silinir. Hesaba bağlanmamış");
  });

  it("/legal/privacy yedek ve eski veritabanı sürümlerinde ham belge imhasını ve 14/90 gün saklama kuralını gösterir", async () => {
    sbMocks.aktifBelge = {
      title: "KVKK Aydınlatma Metni",
      subtitle: "Eski DB satırı simülasyonu",
      version: "privacy-2026-11-30",
      sections: [
        {
          title: "3. İşlenen Kişisel Veriler",
          body: "İşletme ve vitrin bilgileri işlenmektedir.",
        },
        {
          title: "7. Saklama Süreleri",
          body: "Hesaba bağlanmamış ücretsiz deneme vitrin verileri 14 gün süreyle saklanır. Finansal kayıtlar 5 yıl saklanır.",
        },
      ],
    };
    const agac = await LegalTypePage({ params: Promise.resolve({ type: "privacy" }) });
    const html = renderToStaticMarkup(agac);
    expect(html).toContain("arşivlenmeksizin kalıcı olarak silinir");
    expect(html).toContain("90 günlük Üretici Pilot Uygulaması");
    expect(html).toContain("10 ürün kartı");
    expect(html).toContain("Finansal kayıtlar 5 yıl saklanır.");
  });
});
