import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const reactHarness = vi.hoisted(() => ({
  mode: "passthrough" as "passthrough" | "state-override" | "manual",
  index: 0,
  values: {} as Record<number, unknown>,
  setters: {} as Record<number, ReturnType<typeof vi.fn>>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useCallback: (fn: unknown) => fn,
    useState(initial: unknown) {
      if (reactHarness.mode === "passthrough") {
        return actual.useState(initial);
      }
      const idx = reactHarness.index++;
      const val = Object.hasOwn(reactHarness.values, idx)
        ? reactHarness.values[idx]
        : typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      if (reactHarness.mode === "state-override") {
        return actual.useState(val);
      }
      const setter = vi.fn((next: unknown) => {
        reactHarness.values[idx] =
          typeof next === "function"
            ? (next as (prev: unknown) => unknown)(reactHarness.values[idx] ?? val)
            : next;
      });
      reactHarness.setters[idx] = setter;
      return [val, setter];
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

import { AboutEditor, hakkimizdaGorseliYukle } from "@/app/v/[slug]/components/AboutEditor";
import { FaqEditor } from "@/app/v/[slug]/components/FaqEditor";
import { GalleryEditor } from "@/app/v/[slug]/components/GalleryEditor";
import { MarketplaceEditor } from "@/app/v/[slug]/components/MarketplaceEditor";

function resetHarness(
  mode: "passthrough" | "state-override" | "manual",
  values: Record<number, unknown> = {},
) {
  reactHarness.mode = mode;
  reactHarness.index = 0;
  reactHarness.values = { ...values };
  reactHarness.setters = {};
}

function collectElements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(collectElements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...collectElements(node.props.children as ReactNode)];
}

function dugme(node: ReactNode, etiket: string) {
  return collectElements(node).find(
    (el) => el.type === "button" && el.props.children === etiket,
  );
}

function uyariCubugu(node: ReactNode) {
  const cubuk = collectElements(node).find(
    (el) =>
      typeof el.props.className === "string" &&
      (el.props.className as string).includes("sticky bottom-0"),
  );
  expect(cubuk).toBeDefined();
  const uyari = collectElements(cubuk?.props.children as ReactNode).find(
    (el) => el.props.role === "alert",
  );
  return { cubuk, uyari };
}

const slug = "atolye-vitrin";
const kapat = () => {};
const hakkindaMevcut = {
  kicker: "",
  title: "",
  body: "",
  imageUrl: "",
  values: [] as { id: string; title: string; description: string }[],
};
const aboutProps = { slug, mevcut: hakkindaMevcut, onClose: kapat };

afterEach(() => {
  vi.unstubAllGlobals();
  resetHarness("passthrough");
});

describe("yan editörler mobil kurumsal", () => {
  it("GalleryEditor başlığı sabit üst çubuk taşır ve URL girdisi min-w-0 ile daralır", () => {
    resetHarness("passthrough");
    const html = renderToStaticMarkup(
      createElement(GalleryEditor, { slug, items: [], onClose: kapat }),
    );
    expect(html).toContain("sticky top-0 z-10");
    expect(html).toMatch(/<input type="url"[^>]*min-w-0/);
  });

  it("GalleryEditor hata mesajını sabit alt aksiyon çubuğunun içinde uyarı olarak çizer", async () => {
    const items = [{ imageUrl: "bozuk-adres", title: "" }];
    resetHarness("manual");
    const agac = GalleryEditor({ slug, items, onClose: kapat });
    const kaydet = dugme(agac, "Kaydet");
    expect(kaydet).toBeDefined();
    await (kaydet?.props.onClick as () => Promise<void>)();
    resetHarness("manual", { ...reactHarness.values });
    const hataliAgac = GalleryEditor({ slug, items, onClose: kapat });
    const { cubuk, uyari } = uyariCubugu(hataliAgac);
    expect(uyari?.props.children).toBe(
      "Görsel bağlantıları http:// veya https:// ile başlamalı.",
    );
    expect(dugme(cubuk, "İptal")).toBeDefined();
    expect(dugme(cubuk, "Kaydet")).toBeDefined();
  });

  it("FaqEditor sunucu hatasını sabit alt aksiyon çubuğunun içinde uyarı olarak çizer", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, json: async () => ({ hata: "Sunucu hatası." }) })),
    );
    resetHarness("manual");
    const agac = FaqEditor({ slug, items: [], onClose: kapat });
    const kaydet = dugme(agac, "Kaydet");
    await (kaydet?.props.onClick as () => Promise<void>)();
    resetHarness("manual", { ...reactHarness.values });
    const hataliAgac = FaqEditor({ slug, items: [], onClose: kapat });
    const { cubuk, uyari } = uyariCubugu(hataliAgac);
    expect(uyari?.props.children).toBe("Sunucu hatası.");
    expect(dugme(cubuk, "İptal")).toBeDefined();
    expect(dugme(cubuk, "Kaydet")).toBeDefined();
  });

  it("MarketplaceEditor hata mesajını sabit alt aksiyon çubuğunun içinde uyarı olarak çizer", async () => {
    const links = [{ id: "ml-1", platform: "Trendyol", url: "bozuk-adres" }];
    resetHarness("manual");
    const agac = MarketplaceEditor({ slug, links, onClose: kapat });
    const kaydet = dugme(agac, "Kaydet");
    await (kaydet?.props.onClick as () => Promise<void>)();
    resetHarness("manual", { ...reactHarness.values });
    const hataliAgac = MarketplaceEditor({ slug, links, onClose: kapat });
    const { cubuk, uyari } = uyariCubugu(hataliAgac);
    expect(uyari?.props.children).toBe(
      '"Trendyol" bağlantısı http:// veya https:// ile başlamalı.',
    );
    expect(dugme(cubuk, "İptal")).toBeDefined();
    expect(dugme(cubuk, "Kaydet")).toBeDefined();
  });

  it("AboutEditor cihazdan dosya yükleyiciyi ve dolu görselde canlı önizlemeyi çizer", () => {
    resetHarness("passthrough");
    const bosHtml = renderToStaticMarkup(createElement(AboutEditor, aboutProps));
    expect(bosHtml).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(bosHtml).toContain("📷 Cihazdan Fotoğraf Yükle");
    expect(bosHtml).not.toContain("Görseli Kaldır");
    const doluHtml = renderToStaticMarkup(
      createElement(AboutEditor, {
        ...aboutProps,
        mevcut: { ...hakkindaMevcut, imageUrl: "https://cdn.vixrex.com/owner/hakkinda.jpg" },
      }),
    );
    expect(doluHtml).toContain("aspect-[16/10]");
    expect(doluHtml).toContain("Görseli Kaldır");
    expect(doluHtml).toContain('src="https://cdn.vixrex.com/owner/hakkinda.jpg"');
  });

  it("AboutEditor cihazdan fotoğrafı owner-upload rotasına gönderir ve görseli kaldırır", async () => {
    const url = "https://cdn.vixrex.com/owner/hakkinda-yeni.jpg";
    const fetchSahte = vi.fn(async () => ({
      ok: true,
      json: async () => ({ tamam: true, url }),
    }));
    vi.stubGlobal("fetch", fetchSahte);
    resetHarness("manual");
    const agac = AboutEditor(aboutProps);
    const dosyaGirdisi = collectElements(agac).find(
      (el) =>
        el.type === "input" &&
        el.props.type === "file" &&
        el.props.accept === "image/jpeg,image/png,image/webp",
    );
    expect(dosyaGirdisi).toBeDefined();
    const dosya = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
      "foto.jpg",
      { type: "image/jpeg" },
    );
    (dosyaGirdisi?.props.onChange as (e: unknown) => void)({
      target: { files: [dosya], value: "" },
    });
    await vi.waitFor(() => expect(fetchSahte).toHaveBeenCalledTimes(1));
    await vi.waitFor(() =>
      expect(Object.values(reactHarness.values)).toContain(url),
    );
    const [adres, secenekler] = fetchSahte.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(adres).toBe("/api/owner-upload");
    const form = secenekler.body as FormData;
    expect(form.get("slug")).toBe(slug);
    expect(form.get("anahtar")).toBe("hakkindaGorsel");
    expect((form.get("dosya") as File).name).toBe("foto.jpg");

    resetHarness("manual", { ...reactHarness.values });
    const onizlemeAgaci = AboutEditor(aboutProps);
    const onizlemeKarti = collectElements(onizlemeAgaci).find(
      (el) =>
        typeof el.props.className === "string" &&
        (el.props.className as string).includes("aspect-[16/10]"),
    );
    expect(onizlemeKarti).toBeDefined();
    expect(
      collectElements(onizlemeKarti?.props.children as ReactNode).some(
        (el) => el.props.src === url && el.props.fill === true,
      ),
    ).toBe(true);
    const kaldir = dugme(onizlemeAgaci, "Görseli Kaldır");
    expect(kaldir).toBeDefined();
    (kaldir?.props.onClick as () => void)();
    resetHarness("manual", { ...reactHarness.values });
    const silinmisAgac = AboutEditor(aboutProps);
    expect(dugme(silinmisAgac, "Görseli Kaldır")).toBeUndefined();
  });

  it("AboutEditor hata mesajını modal ve inline modda aksiyon çubuğunun içinde tutar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        json: async () => ({ hata: "Kaydedilemedi testi." }),
      })),
    );
    resetHarness("manual");
    const agac = AboutEditor(aboutProps);
    const kaydet = dugme(agac, "Kaydet");
    await (kaydet?.props.onClick as () => Promise<void>)();
    const values = { ...reactHarness.values };
    resetHarness("manual", values);
    const modal = uyariCubugu(AboutEditor(aboutProps));
    expect(modal.uyari?.props.children).toBe("Kaydedilemedi testi.");
    expect(dugme(modal.cubuk, "Kaydet")).toBeDefined();
    resetHarness("manual", values);
    const inline = uyariCubugu(AboutEditor({ ...aboutProps, inline: true }));
    expect(inline.uyari?.props.children).toBe("Kaydedilemedi testi.");
    expect(dugme(inline.cubuk, "Kaydet")).toBeDefined();
  });

  it("AboutEditor inline modda modal kabuğu çizmez", () => {
    resetHarness("passthrough");
    const inlineHtml = renderToStaticMarkup(
      createElement(AboutEditor, { ...aboutProps, inline: true }),
    );
    expect(inlineHtml).toContain(
      "w-full overflow-hidden rounded-xl border border-lp-border bg-lp-surface",
    );
    expect(inlineHtml).not.toContain("fixed inset-0");
    const modalHtml = renderToStaticMarkup(createElement(AboutEditor, aboutProps));
    expect(modalHtml).toContain("fixed inset-0");
  });

  it("hakkimizdaGorseliYukle HTTP 415/500 ve ağ hatasında Türkçe mesaj, başarıda url döndürür", async () => {
    const dosya = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
      "foto.jpg",
      { type: "image/jpeg" },
    );
    const yanitli = (ok: boolean, govde: unknown) =>
      vi.fn(async () => ({ ok, json: async () => govde }));

    await expect(
      hakkimizdaGorseliYukle(
        slug,
        dosya,
        yanitli(false, { hata: "Yalnız JPG, PNG veya WebP yükleyebilirsin." }),
      ),
    ).resolves.toEqual({
      tamam: false,
      hata: "Yalnız JPG, PNG veya WebP yükleyebilirsin.",
    });

    await expect(
      hakkimizdaGorseliYukle(
        slug,
        dosya,
        yanitli(false, { hata: "Görsel yüklenemedi. Tekrar dene." }),
      ),
    ).resolves.toEqual({
      tamam: false,
      hata: "Görsel yüklenemedi. Tekrar dene.",
    });

    await expect(
      hakkimizdaGorseliYukle(
        slug,
        dosya,
        vi.fn(async () => {
          throw new Error("ağ yok");
        }),
      ),
    ).resolves.toEqual({ tamam: false, hata: "Bağlantı kurulamadı." });

    const url = "https://cdn.vixrex.com/owner/hakkinda-yeni.jpg";
    await expect(
      hakkimizdaGorseliYukle(slug, dosya, yanitli(true, { tamam: true, url })),
    ).resolves.toEqual({ tamam: true, url });
  });

  it("Görseli Kaldır düğmesi form göndermeyi tetiklemeyecek şekilde type=button taşır", () => {
    resetHarness("manual");
    const agac = AboutEditor({
      ...aboutProps,
      mevcut: {
        ...hakkindaMevcut,
        imageUrl: "https://cdn.vixrex.com/owner/hakkinda.jpg",
      },
    });
    const kaldir = dugme(agac, "Görseli Kaldır");
    expect(kaldir).toBeDefined();
    expect(kaldir?.props.type).toBe("button");
  });

  it("dört yan editör İptal ve Kaydet düğmelerini sabit alt çubukta korur", () => {
    const editorler = [
      createElement(GalleryEditor, { slug, items: [], onClose: kapat }),
      createElement(FaqEditor, { slug, items: [], onClose: kapat }),
      createElement(MarketplaceEditor, { slug, links: [], onClose: kapat }),
      createElement(AboutEditor, aboutProps),
    ];
    for (const editor of editorler) {
      resetHarness("passthrough");
      const html = renderToStaticMarkup(editor);
      expect(html).toContain("sticky bottom-0");
      expect(html).toContain("İptal");
      expect(html).toContain("Kaydet");
    }
  });
});
