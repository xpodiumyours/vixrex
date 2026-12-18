import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const efektKayitlari = vi.hoisted(
  () => [] as Array<{ fn: () => void | (() => void); cleanup: void | (() => void) }>,
);

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useEffect: (fn: () => void | (() => void)) => {
      efektKayitlari.push({ fn, cleanup: undefined });
    },
  };
});

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    rpc: vi.fn(),
  },
}));

import { useOwnerChat } from "@/app/v/[slug]/hooks/useOwnerChat";
import { hazirlikRaporu } from "@/lib/vitrinReadiness";

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("useOwnerChat periyodik poll yok", () => {
  const documentDinleyicileri = new Map<string, EventListener>();

  beforeEach(() => {
    efektKayitlari.length = 0;
    documentDinleyicileri.clear();
    vi.useFakeTimers();
    vi.stubGlobal("document", {
      visibilityState: "visible",
      addEventListener: vi.fn((tur: string, cb: EventListener) => {
        documentDinleyicileri.set(tur, cb);
      }),
      removeEventListener: vi.fn((tur: string) => {
        documentDinleyicileri.delete(tur);
      }),
    });
    vi.stubGlobal("window", {
      setInterval: (cb: () => void, ms: number) => globalThis.setInterval(cb, ms),
      clearInterval: (id: ReturnType<typeof globalThis.setInterval>) =>
        globalThis.clearInterval(id),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function sohbetiKur() {
    const { supabase } = await import("@/lib/supabase");
    const getSession = supabase.auth.getSession as unknown as ReturnType<typeof vi.fn>;
    const rpc = supabase.rpc as unknown as ReturnType<typeof vi.fn>;
    getSession.mockReset();
    rpc.mockReset();
    getSession.mockResolvedValue({
      data: { session: { user: { id: "u1" } } },
      error: null,
    });
    rpc.mockResolvedValue({ data: { id: "conv-1", messages: [] }, error: null });

    function Probe() {
      useOwnerChat(hazirlikRaporu({}), null);
      return createElement("div");
    }

    renderToStaticMarkup(createElement(Probe));

    const ilkYukleme = efektKayitlari[0];
    ilkYukleme.cleanup = ilkYukleme.fn();
    await flushPromises();
    const pollEfekti = efektKayitlari[1];
    pollEfekti.cleanup = pollEfekti.fn();
    return { rpc, pollEfekti };
  }

  it("açılışta tek senkron yapar, 65 saniye sonra ek çağrı yapmaz", async () => {
    const { rpc } = await sohbetiKur();
    expect(rpc).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(65_000);
    await flushPromises();

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("gizli sekmede visibilitychange ek çağrı yapmaz, görünür olunca tazeler", async () => {
    const { rpc } = await sohbetiKur();
    const dinleyici = documentDinleyicileri.get("visibilitychange");
    expect(dinleyici).toBeDefined();

    (document as unknown as { visibilityState: string }).visibilityState = "hidden";
    dinleyici?.(new Event("visibilitychange"));
    await flushPromises();
    expect(rpc).toHaveBeenCalledTimes(1);

    (document as unknown as { visibilityState: string }).visibilityState = "visible";
    dinleyici?.(new Event("visibilitychange"));
    await flushPromises();
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("unmount sonrası visibilitychange dinleyicisi kaldırılır, sızıntı olmaz", async () => {
    const { rpc, pollEfekti } = await sohbetiKur();
    expect(documentDinleyicileri.has("visibilitychange")).toBe(true);

    if (typeof pollEfekti.cleanup === "function") pollEfekti.cleanup();
    expect(documentDinleyicileri.has("visibilitychange")).toBe(false);

    documentDinleyicileri.get("visibilitychange")?.(new Event("visibilitychange"));
    await flushPromises();
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
