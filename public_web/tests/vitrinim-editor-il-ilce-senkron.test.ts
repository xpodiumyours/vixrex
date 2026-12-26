import React, { createElement, Fragment } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navMocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => navMocks,
}));

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("img", {
      src: String(props.src ?? ""),
      alt: String(props.alt ?? ""),
    }),
}));

vi.mock("next/link", () => ({
  default: (props: Record<string, unknown>) =>
    createElement("a", { ...props }, props.children as React.ReactNode),
}));

vi.mock("@/components/app/AppShellContext", () => ({
  useAppShell: () => ({ refreshShellStatus: vi.fn() }),
}));

import { VitrinimEditor } from "@/components/owner/VitrinimEditor";
import { taslakClientId } from "@/lib/canliVitrinSenkron";

type RenderedNode =
  | string
  | number
  | boolean
  | null
  | undefined
  | RenderedElement
  | RenderedNode[];

interface RenderedElement {
  type: unknown;
  props: Record<string, unknown>;
}

function createEditorDriver<P extends Record<string, unknown>>(
  Component: (props: P) => React.ReactNode,
  initialProps: P,
) {
  let currentProps = initialProps;
  const slotsByPath = new Map<string, unknown[]>();
  const internals = (
    React as unknown as {
      __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown };
    }
  ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  let dirty = false;

  function renderNode(node: unknown, path: string): RenderedNode {
    if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((child, idx) => renderNode(child, `${path}[${idx}]`));
    }
    const element = node as { type: unknown; props: Record<string, unknown> };
    if (element.type === Fragment) {
      return renderNode(element.props.children, `${path}:frag`);
    }
    if (typeof element.type === "function") {
      const fn = element.type as (props: Record<string, unknown>) => React.ReactNode;
      const slots = slotsByPath.get(path) ?? [];
      slotsByPath.set(path, slots);
      let hookIndex = 0;

      const dispatcher = {
        useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
          const idx = hookIndex++;
          if (idx >= slots.length) {
            slots[idx] = typeof init === "function" ? (init as () => T)() : init;
          }
          const setState = (next: T | ((prev: T) => T)) => {
            const prev = slots[idx] as T;
            const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
            if (!Object.is(prev, resolved)) {
              slots[idx] = resolved;
              dirty = true;
            }
          };
          return [slots[idx] as T, setState];
        },
        useMemo<T>(factory: () => T, deps?: unknown[]): T {
          const idx = hookIndex++;
          const prev = slots[idx] as { value: T; deps?: unknown[] } | undefined;
          const same =
            prev &&
            deps &&
            prev.deps &&
            deps.length === prev.deps.length &&
            deps.every((d, i) => Object.is(d, prev.deps![i]));
          if (same) return prev.value;
          const value = factory();
          slots[idx] = { value, deps };
          return value;
        },
        useCallback<T extends (...args: never[]) => unknown>(fnArg: T): T {
          hookIndex++;
          return fnArg;
        },
        useRef<T>(initial: T): { current: T } {
          const idx = hookIndex++;
          if (idx >= slots.length) {
            slots[idx] = { current: initial };
          }
          return slots[idx] as { current: T };
        },
        useEffect(effect: () => void | (() => void), deps?: unknown[]) {
          const idx = hookIndex++;
          const prev = slots[idx] as { deps?: unknown[] } | undefined;
          const changed =
            !prev ||
            !deps ||
            !prev.deps ||
            deps.length !== prev.deps.length ||
            deps.some((d, i) => !Object.is(d, prev.deps![i]));
          if (changed) {
            slots[idx] = { deps };
            void effect();
          }
        },
        useLayoutEffect() {
          hookIndex++;
        },
        useContext<T>(context: { _currentValue?: T; _currentValue2?: T }): T | null {
          hookIndex++;
          return (context._currentValue ?? context._currentValue2 ?? null) as T | null;
        },
      };

      const prevH = internals.H;
      internals.H = dispatcher;
      let output: React.ReactNode;
      try {
        output = fn(element.props);
      } finally {
        internals.H = prevH;
      }
      return renderNode(output, `${path}>${fn.name || "fn"}`);
    }

    const renderedChildren =
      element.props && "children" in element.props
        ? renderNode(element.props.children, `${path}.${String(element.type)}`)
        : undefined;
    return {
      type: element.type,
      props: { ...element.props, children: renderedChildren },
    };
  }

  let latestTree: RenderedNode = null;
  function render(): RenderedNode {
    for (let pass = 0; pass < 10; pass += 1) {
      dirty = false;
      latestTree = renderNode(createElement(Component, currentProps), "root");
      if (!dirty) break;
    }
    return latestTree;
  }

  function updateProps(nextProps: P): RenderedNode {
    currentProps = nextProps;
    return render();
  }

  function findAll(
    predicate: (el: RenderedElement) => boolean,
    node: RenderedNode = latestTree,
    seen: WeakSet<object> = new WeakSet(),
  ): RenderedElement[] {
    if (node == null || typeof node !== "object") return [];
    if (seen.has(node as object)) return [];
    seen.add(node as object);
    if (Array.isArray(node)) {
      return node.flatMap((child) => findAll(predicate, child, seen));
    }
    const el = node as RenderedElement;
    const matches = predicate(el) ? [el] : [];
    const childMatches = el.props?.children ? findAll(predicate, el.props.children as RenderedNode, seen) : [];
    return [...matches, ...childMatches];
  }

  render();
  return { render, updateProps, findAll };
}

function elementText(node: RenderedNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(elementText).join("");
  return elementText((node as RenderedElement).props?.children as RenderedNode);
}

describe("VitrinimEditor İl/İlçe anlık kayıt, clientId ve yayın öncesi senkronizasyon", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("İl=İstanbul ve İlçe=Sarıyer change ile seçilip blur olmadan yasal onay ve yayın tıklandığında clientId ile owner-draft yazılır, değerler sıfırlanmaz ve owner-publish sırayla çalışır", async () => {
    const sunucuTaslagi: Record<string, unknown> = {
      name: "Test Butik",
      whatsapp: "05551112233",
      address: "Atatürk Cad. No:5",
      shelf_image_url: "https://cdn.example.com/kapak.jpg",
      province_name: "",
      district_name: "",
      privacy_notice_acknowledged: false,
      terms_accepted: false,
    };
    const istekSirasi: Array<{ url: string; body: Record<string, unknown> }> = [];
    const bekleyenDraftCozuculer: Array<() => void> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        istekSirasi.push({ url, body });
        if (url === "/api/owner-draft") {
          await new Promise<void>((resolve) => {
            bekleyenDraftCozuculer.push(resolve);
          });
          if (body.anahtar === "il") sunucuTaslagi.province_name = body.deger ?? "";
          if (body.anahtar === "ilce") sunucuTaslagi.district_name = body.deger ?? "";
          return new Response(JSON.stringify({ tamam: true }), { status: 200 });
        }
        if (url === "/api/owner-accept-legal") {
          sunucuTaslagi.privacy_notice_acknowledged = true;
          sunucuTaslagi.terms_accepted = true;
          return new Response(JSON.stringify({ tamam: true }), { status: 200 });
        }
        if (url === "/api/owner-publish") {
          return new Response(JSON.stringify({ tamam: true, slug: "gercek-butik" }), { status: 200 });
        }
        throw new Error(`Beklenmeyen istek: ${url}`);
      }),
    );

    const store = {
      slug: "taslak-123",
      name: "Test Butik",
      is_published: false,
      products: [],
      product_categories: [],
    };
    const driverRef: { current: ReturnType<typeof createEditorDriver<Record<string, unknown>>> | null } = {
      current: null,
    };
    const onRefresh = vi.fn(async () => {
      driverRef.current?.updateProps({
        store,
        initialDraft: { ...sunucuTaslagi },
        onRefresh,
      });
    });

    const driver = createEditorDriver<Record<string, unknown>>(
      VitrinimEditor as unknown as (props: Record<string, unknown>) => React.ReactNode,
      {
        store,
        initialDraft: { ...sunucuTaslagi },
        onRefresh,
      },
    );
    driverRef.current = driver;

    const konumAcButonu = driver.findAll(
      (el) => el.type === "button" && elementText(el).includes("Konum ve saatler"),
    )[0];
    (konumAcButonu.props.onClick as () => void)();
    driver.render();

    const ilSelect = driver.findAll((el) => el.type === "select" && el.props.id === "vitrin-il")[0];
    (ilSelect.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "İstanbul" },
    });
    driver.render();

    const ilceSelect = driver.findAll((el) => el.type === "select" && el.props.id === "vitrin-ilce")[0];
    (ilceSelect.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "Sarıyer" },
    });
    driver.render();

    const aydinlatmaCb = driver.findAll(
      (el) => el.type === "input" && el.props["aria-label"] === "Aydınlatma metnini okudum",
    )[0];
    (aydinlatmaCb.props.onChange as (e: { target: { checked: boolean } }) => void)({
      target: { checked: true },
    });
    driver.render();

    const sartlarCb = driver.findAll(
      (el) => el.type === "input" && el.props["aria-label"] === "Kullanım şartlarını kabul ediyorum",
    )[0];
    (sartlarCb.props.onChange as (e: { target: { checked: boolean } }) => void)({
      target: { checked: true },
    });
    driver.render();

    const yasalKaydetBtn = driver.findAll(
      (el) => el.type === "button" && elementText(el).includes("Ayrı beyanları kaydet"),
    )[0];
    const onayPromise = (yasalKaydetBtn.props.onClick as () => Promise<void>)();

    expect(istekSirasi.some((i) => i.url === "/api/owner-accept-legal")).toBe(false);
    while (bekleyenDraftCozuculer.length > 0) {
      bekleyenDraftCozuculer.shift()?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await onayPromise;
    await new Promise((resolve) => setTimeout(resolve, 0));
    driver.render();

    const ilSelectSonra = driver.findAll((el) => el.type === "select" && el.props.id === "vitrin-il")[0];
    const ilceSelectSonra = driver.findAll((el) => el.type === "select" && el.props.id === "vitrin-ilce")[0];
    expect(ilSelectSonra.props.value).toBe("İstanbul");
    expect(ilceSelectSonra.props.value).toBe("Sarıyer");

    const yayinBtn = driver.findAll(
      (el) => el.type === "button" && elementText(el).includes("Vitrinimi Yayına Al"),
    )[0];
    expect(yayinBtn.props.disabled).toBe(false);
    await (yayinBtn.props.onClick as () => Promise<void>)();
    await Promise.resolve();

    const draftIstekleri = istekSirasi.filter((i) => i.url === "/api/owner-draft");
    expect(draftIstekleri).toEqual([
      {
        url: "/api/owner-draft",
        body: { slug: "taslak-123", anahtar: "il", deger: "İstanbul", clientId: taslakClientId() },
      },
      {
        url: "/api/owner-draft",
        body: { slug: "taslak-123", anahtar: "ilce", deger: "Sarıyer", clientId: taslakClientId() },
      },
    ]);
    const acceptIdx = istekSirasi.findIndex((i) => i.url === "/api/owner-accept-legal");
    const publishIdx = istekSirasi.findIndex((i) => i.url === "/api/owner-publish");
    expect(acceptIdx).toBeGreaterThan(1);
    expect(publishIdx).toBeGreaterThan(acceptIdx);
    expect(navMocks.push).toHaveBeenCalledWith("/v/gercek-butik?editor=1");
  });

  it("il değiştirildiğinde ilçe sıfırlanır ve owner-draft kaydı başarısız olursa owner-publish tetiklenmez", async () => {
    const istekler: Array<{ url: string; body: Record<string, unknown> }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        istekler.push({ url, body });
        if (url === "/api/owner-draft" && body.anahtar === "ilce") {
          return new Response(JSON.stringify({ hata: "İlçe kaydedilemedi" }), { status: 422 });
        }
        return new Response(JSON.stringify({ tamam: true }), { status: 200 });
      }),
    );

    const store = {
      slug: "taslak-456",
      name: "Test Butik",
      is_published: false,
      products: [],
      product_categories: [],
    };
    const driver = createEditorDriver(
      VitrinimEditor as unknown as (props: Record<string, unknown>) => React.ReactNode,
      {
        store,
        initialDraft: {
          name: "Test Butik",
          whatsapp: "05551112233",
          address: "Atatürk Cad. No:5",
          shelf_image_url: "https://cdn.example.com/kapak.jpg",
          province_name: "Ankara",
          district_name: "Çankaya",
          privacy_notice_acknowledged: true,
          terms_accepted: true,
        },
        onRefresh: async () => {},
      },
    );

    const konumAcButonu = driver.findAll(
      (el) => el.type === "button" && elementText(el).includes("Konum ve saatler"),
    )[0];
    (konumAcButonu.props.onClick as () => void)();
    driver.render();

    const ilSelect = driver.findAll((el) => el.type === "select" && el.props.id === "vitrin-il")[0];
    (ilSelect.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "İstanbul" },
    });
    driver.render();

    const ilceSelect = driver.findAll((el) => el.type === "select" && el.props.id === "vitrin-ilce")[0];
    expect(ilceSelect.props.value).toBe("");

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(istekler).toEqual([
      {
        url: "/api/owner-draft",
        body: { slug: "taslak-456", anahtar: "il", deger: "İstanbul", clientId: taslakClientId() },
      },
      {
        url: "/api/owner-draft",
        body: { slug: "taslak-456", anahtar: "ilce", deger: null, clientId: taslakClientId() },
      },
    ]);

    const ilceSecim = driver.findAll((el) => el.type === "select" && el.props.id === "vitrin-ilce")[0];
    (ilceSecim.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: "Sarıyer" },
    });
    driver.render();

    const yayinBtn = driver.findAll(
      (el) => el.type === "button" && elementText(el).includes("Vitrinimi Yayına Al"),
    )[0];
    await (yayinBtn.props.onClick as () => Promise<void>)();

    expect(istekler.some((i) => i.url === "/api/owner-publish")).toBe(false);
  });
});
