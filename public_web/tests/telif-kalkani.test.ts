import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_ENV = { ...process.env };
const RL_ANAHTAR = ["RATE", "LIMIT", "SECRET"].join("_");

type MockResponse = {
  status: number;
  body: Record<string, unknown>;
};

type InsertCall = { table: string; payload: Record<string, unknown> };
type UpdateCall = { table: string; payload: Record<string, unknown>; filters: Record<string, unknown> };
type UpsertCall = { table: string; payload: unknown; options: unknown };

function jsonRequest(url: string, method: string, body?: unknown, headers?: Record<string, string>) {
  return new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...(headers ?? {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function createAdminMock(config?: {
  insertResult?: Record<string, unknown> | null;
  selectSingleResult?: Record<string, unknown> | null;
  listResult?: Record<string, unknown>[];
  updateResult?: Record<string, unknown> | null;
  upsertResult?: unknown;
  rpcResult?: unknown;
  rpcError?: unknown;
  storesBySlug?: Record<string, Record<string, unknown>>;
  storesById?: Record<string, Record<string, unknown>>;
  productsByStoreSlug?: Record<string, Record<string, unknown>[]>;
  products?: Record<string, unknown>[];
  stores?: Record<string, unknown>[];
  blockedSources?: Record<string, unknown>[];
  blockedSourcesThrow?: unknown;
  sayfaLimiti?: number;
}) {
  const inserts: InsertCall[] = [];
  const updates: UpdateCall[] = [];
  const upserts: UpsertCall[] = [];
  const rpcCalls: Array<{ name: string; args: unknown }> = [];
  const deletes: Array<{ url: string; init?: RequestInit }> = [];
  const rangeCalls: Array<[number, number]> = [];

  const products = [...(config?.products ?? [])];
  const stores = [...(config?.stores ?? [])];

  function makeProductsQuery() {
    const filters: Record<string, unknown> = {};
    let resultRows = [...products];
    let orderColumn: string | null = null;
    let orderAsc = true;
    let rangeFrom: number | null = null;
    let rangeTo: number | null = null;
    const applyRange = () => {
      let rows = [...resultRows];
      if (orderColumn) {
        rows.sort((a, b) => {
          const av = String((a as Record<string, unknown>)[orderColumn as string] ?? "");
          const bv = String((b as Record<string, unknown>)[orderColumn as string] ?? "");
          if (av === bv) return 0;
          return orderAsc ? (av < bv ? -1 : 1) : (av > bv ? -1 : 1);
        });
      }
      if (rangeFrom !== null && rangeTo !== null) {
        rows = rows.slice(rangeFrom, rangeTo + 1);
      }
      return rows;
    };
    const query: Record<string, unknown> = {
      select() {
        return query;
      },
      eq(column: string, value: unknown) {
        filters[column] = value;
        resultRows = resultRows.filter((row) => (row as Record<string, unknown>)[column] === value);
        return query;
      },
      in(column: string, values: unknown[]) {
        resultRows = resultRows.filter((row) => values.includes((row as Record<string, unknown>)[column]));
        return query;
      },
      order(column: string, options?: Record<string, unknown>) {
        orderColumn = column;
        orderAsc = options?.ascending !== false;
        return query;
      },
      range(from: number, to: number) {
        rangeCalls.push([from, to]);
        rangeFrom = from;
        rangeTo = to;
        return query;
      },
      maybeSingle: async () => {
        const row = resultRows[0] ?? null;
        return { data: row, error: null };
      },
      then: (resolve: (value: unknown) => void, reject: (reason?: unknown) => void) => {
        let rows = applyRange();
        if (rangeFrom === null && config?.sayfaLimiti) {
          rows = rows.slice(0, config.sayfaLimiti);
        }
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
      },
    };
    query.update = (payload: Record<string, unknown>) => {
      updates.push({ table: "products", payload, filters: { ...filters } });
      return {
        eq: async (column: string, value: unknown) => {
          updates[updates.length - 1].filters[column] = value;
          for (const row of products) {
            if ((row as Record<string, unknown>)[column] === value && Object.entries(filters).every(([k, v]) => (row as Record<string, unknown>)[k] === v)) {
              Object.assign(row, payload);
            }
          }
          return { data: null, error: null };
        },
      };
    };
    return query;
  }

  function makeStoresQuery() {
    const filters: Record<string, unknown> = {};
    let resultRows = [...stores];
    const query: Record<string, unknown> = {
      select() {
        return query;
      },
      eq(column: string, value: unknown) {
        filters[column] = value;
        resultRows = resultRows.filter((row) => (row as Record<string, unknown>)[column] === value);
        return query;
      },
      in(column: string, values: unknown[]) {
        resultRows = resultRows.filter((row) => values.includes((row as Record<string, unknown>)[column]));
        return query;
      },
      maybeSingle: async () => ({ data: resultRows[0] ?? null, error: null }),
      then: (resolve: (value: unknown) => void, reject: (reason?: unknown) => void) => Promise.resolve({ data: resultRows, error: null }).then(resolve, reject),
    };
    return query;
  }

  function makeRequestsQuery() {
    const filters: Record<string, unknown> = {};
    let rows = Array.isArray(config?.listResult) ? [...config.listResult] : [];
    const query: Record<string, unknown> = {
      select() {
        rows = Array.isArray(config?.listResult) ? [...(config.listResult as Record<string, unknown>[])] : [];
        for (const key of Object.keys(filters)) delete filters[key];
        return query;
      },
      eq(column: string, value: unknown) {
        filters[column] = value;
        rows = rows.filter((row) => (row as Record<string, unknown>)[column] === value);
        return query;
      },
      order() {
        return query;
      },
      limit() {
        return Promise.resolve({ data: rows, error: null });
      },
      maybeSingle: async () => ({ data: config?.selectSingleResult ?? rows[0] ?? null, error: null }),
      single: async () => ({ data: config?.selectSingleResult ?? null, error: null }),
      insert: (payload: Record<string, unknown>) => {
        inserts.push({ table: "copyright_takedown_requests", payload });
        return {
          select() {
            return {
              single: async () => ({ data: config?.insertResult ?? { id: "req-1", ...payload }, error: null }),
            };
          },
        };
      },
      update: (payload: Record<string, unknown>) => {
        updates.push({ table: "copyright_takedown_requests", payload, filters: { ...filters } });
        return {
          eq(column: string, value: unknown) {
            filters[column] = value;
            updates[updates.length - 1].filters[column] = value;
            return {
              eq(column2: string, value2: unknown) {
                filters[column2] = value2;
                updates[updates.length - 1].filters[column2] = value2;
                return {
                  select() {
                    return {
                      maybeSingle: async () => ({ data: config?.updateResult ?? { id: filters.id ?? "req-1" }, error: null }),
                    };
                  },
                };
              },
              select() {
                return {
                  maybeSingle: async () => ({ data: config?.updateResult ?? { id: filters.id ?? "req-1" }, error: null }),
                };
              },
            };
          },
        };
      },
    };
    return query;
  }

  function makeBlockedSourcesQuery() {
    const filters: Record<string, unknown> = {};
    const rows: Record<string, unknown>[] = [...(config?.blockedSources ?? [])];
    const query: Record<string, unknown> = {
      select() {
        return query;
      },
      eq(column: string, value: unknown) {
        filters[column] = value;
        return query;
      },
      in(column: string, values: unknown[]) {
        if (config?.blockedSourcesThrow) {
          throw config.blockedSourcesThrow;
        }
        const veriler = rows.filter(
          (row) =>
            Object.entries(filters).every(([k, v]) => (row as Record<string, unknown>)[k] === v) && values.includes((row as Record<string, unknown>)[column]),
        );
        return Promise.resolve({ data: veriler, error: null });
      },
      upsert: async (payload: unknown, options: unknown) => {
        upserts.push({ table: "copyright_blocked_sources", payload, options });
        return { data: null, error: null };
      },
    };
    return query;
  }

  function makeNotificationInboxQuery() {
    return {
      upsert: async (payload: unknown, options: unknown) => {
        upserts.push({ table: "notification_inbox", payload, options });
        return { data: null, error: null };
      },
    };
  }

  const admin = {
    from(table: string) {
      if (table === "products") return makeProductsQuery();
      if (table === "stores") return makeStoresQuery();
      if (table === "copyright_takedown_requests") return makeRequestsQuery();
      if (table === "copyright_blocked_sources") return makeBlockedSourcesQuery();
      if (table === "notification_inbox") return makeNotificationInboxQuery();
      return makeProductsQuery();
    },
    rpc: async (name: string, args: unknown) => {
      rpcCalls.push({ name, args });
      if (config?.rpcError) return { data: null, error: config.rpcError };
      return { data: config?.rpcResult ?? [{ allowed: true, remaining: 4, retry_after_seconds: 0 }], error: null };
    },
  };

  return { admin, inserts, updates, upserts, rpcCalls, deletes, products, stores, rangeCalls };
}

async function readJson(response: Response): Promise<MockResponse> {
  return { status: response.status, body: await response.json() };
}

describe("telif kalkani", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
    process.env = { ...ORIGINAL_ENV };
    process.env[RL_ANAHTAR] = "ornek";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.TELIF_ALARM_NTFY_KANAL = "kapali";
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("POST basvurusunda kayit pending olusur ve urun veya r2 silinmez", async () => {
    const mock = createAdminMock({
      insertResult: {
        id: "req-1",
        tracking_code: "VXR-TLF-20261218-ABC234",
        requester_name: "Marka Sahibi",
        requester_role: "brand_owner",
        requester_email: "hak@ornek.com",
        requester_phone: "5551112233",
        brand_name: "Ornek Marka",
        ownership_proof: "Tescil no 12345",
        scope: "single_image",
        target_url: "https://ornek.com/urun-1",
        target_domain: "ornek.com",
        target_r2_key: null,
        good_faith_declared: true,
        reporter_ip_hash: "hash",
        status: "pending",
        decision_note: null,
        resolved_by_email: null,
        affected_product_count: 0,
        created_at: "2026-12-18T10:00:00.000Z",
        resolved_at: null,
      },
    });

    vi.doMock("@/lib/supabaseAdmin", () => ({
      getSupabaseAdmin: () => mock.admin,
    }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({
      fingerprintClient: () => "fp-1",
      getClientIp: () => "1.2.3.4",
    }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({
      revalidatePath: vi.fn(),
      revalidateTag: vi.fn(),
    }));

    const { POST } = await import("@/app/api/copyright-takedown/route");
    const response = await POST(
      jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", {
        requesterName: "Marka Sahibi",
        requesterRole: "brand_owner",
        requesterEmail: "hak@ornek.com",
        requesterPhone: "5551112233",
        brandName: "Ornek Marka",
        ownershipProof: "Tescil no 12345",
        scope: "single_image",
        targetUrl: "https://ornek.com/urun-1",
        goodFaithDeclared: true,
      }) as unknown as NextRequest,
    );
    const sonuc = await readJson(response);

    expect(sonuc.status).toBe(201);
    expect(sonuc.body.basarili).toBe(true);
    expect(String(sonuc.body.takipKodu)).toMatch(/^VXR-TLF-\d{8}-[A-Z2-9]{6}$/);
    expect(sonuc.body.durum).toBe("pending");
    expect(mock.inserts.length).toBe(1);
    expect(mock.inserts[0].table).toBe("copyright_takedown_requests");
    expect(mock.inserts[0].payload.status).toBe("pending");
    expect(String(mock.inserts[0].payload.tracking_code)).toMatch(/^VXR-TLF-\d{8}-[A-Z2-9]{6}$/);
    expect(mock.updates.filter((u) => u.table === "products").length).toBe(0);
    expect(mock.rpcCalls.some((c) => c.name === "consume_assistant_request")).toBe(true);
  });

  it("POST eksik alan veya onaysiz beyanda reddeder", async () => {
    const mock = createAdminMock();
    vi.doMock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: () => mock.admin }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({ fingerprintClient: () => "fp-1", getClientIp: () => "1.2.3.4" }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({ syncStorePublishedCatalogToMerchant: vi.fn(), deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })) }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    const { POST } = await import("@/app/api/copyright-takedown/route");
    const eksik = await POST(
      jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", {
        requesterName: "",
        requesterRole: "brand_owner",
        requesterEmail: "hak@ornek.com",
        requesterPhone: "5551112233",
        brandName: "Ornek Marka",
        ownershipProof: "Tescil no 12345",
        scope: "single_image",
        targetUrl: "https://ornek.com/urun-1",
        goodFaithDeclared: true,
      }) as unknown as NextRequest,
    );
    const eksikSonuc = await readJson(eksik);
    expect(eksikSonuc.status).toBe(400);

    const onaysiz = await POST(
      jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", {
        requesterName: "Marka Sahibi",
        requesterRole: "brand_owner",
        requesterEmail: "hak@ornek.com",
        requesterPhone: "5551112233",
        brandName: "Ornek Marka",
        ownershipProof: "Tescil no 12345",
        scope: "single_image",
        targetUrl: "https://ornek.com/urun-1",
        goodFaithDeclared: false,
      }) as unknown as NextRequest,
    );
    const onaysizSonuc = await readJson(onaysiz);
    expect(onaysizSonuc.status).toBe(400);
  });

  it("POST hiz siniri asiminda 429 doner", async () => {
    const mock = createAdminMock({
      rpcResult: [{ allowed: false, remaining: 0, retry_after_seconds: 120 }],
    });
    vi.doMock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: () => mock.admin }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({ fingerprintClient: () => "fp-1", getClientIp: () => "1.2.3.4" }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({ syncStorePublishedCatalogToMerchant: vi.fn(), deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })) }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    const { POST } = await import("@/app/api/copyright-takedown/route");
    const response = await POST(
      jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", {
        requesterName: "Marka Sahibi",
        requesterRole: "brand_owner",
        requesterEmail: "hak@ornek.com",
        requesterPhone: "5551112233",
        brandName: "Ornek Marka",
        ownershipProof: "Tescil no 12345",
        scope: "single_image",
        targetUrl: "https://ornek.com/urun-1",
        goodFaithDeclared: true,
      }) as unknown as NextRequest,
    );
    const sonuc = await readJson(response);
    expect(sonuc.status).toBe(429);
    expect(mock.inserts.length).toBe(0);
  });

  it("GET takip kodu sorgusunda hassas alanlar sizmaz", async () => {
    const mock = createAdminMock({
      selectSingleResult: {
        tracking_code: "VXR-TLF-20261218-ABC123",
        brand_name: "Ornek Marka",
        scope: "single_image",
        status: "pending",
        created_at: "2026-12-18T10:00:00.000Z",
        resolved_at: null,
        decision_note: null,
        requester_email: "hak@ornek.com",
        requester_phone: "5551112233",
        reporter_ip_hash: "gizli-hash",
      },
    });
    vi.doMock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: () => mock.admin }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({ fingerprintClient: () => "fp-1", getClientIp: () => "1.2.3.4" }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({ syncStorePublishedCatalogToMerchant: vi.fn(), deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })) }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    const { GET } = await import("@/app/api/copyright-takedown/route");
    const response = await GET(
      new NextRequest("https://vixrex.com/api/copyright-takedown?takipKodu=VXR-TLF-20261218-ABC123"),
    );
    const sonuc = await readJson(response);
    expect(sonuc.status).toBe(200);
    const basvuru = sonuc.body.basvuru as Record<string, unknown>;
    expect(basvuru.takipKodu).toBe("VXR-TLF-20261218-ABC123");
    expect(basvuru.durum).toBe("pending");
    expect(JSON.stringify(sonuc.body)).not.toContain("hak@ornek.com");
    expect(JSON.stringify(sonuc.body)).not.toContain("5551112233");
    expect(JSON.stringify(sonuc.body)).not.toContain("gizli-hash");
  });

  it("yonetici GET basvuran iletisim ve kanit alanlarini gorur genel takip sorgusu sizdirmaz", async () => {
    const mock = createAdminMock({
      listResult: [
        {
          id: "req-admin-1",
          tracking_code: "VXR-TLF-20261218-ADM001",
          requester_name: "Fakir Elektrikli Ev Aletleri",
          requester_role: "authorized_representative",
          requester_email: "hukuk@fakir.com.tr",
          requester_phone: "0212 444 0 357",
          brand_name: "Fakir",
          ownership_proof: "TPE Marka Tescil No: 2019/48291 - Yetkili Vekil Av. Selin Kaya",
          scope: "single_image",
          target_url: "https://vixrex.com/v/ornek/urun/ornek-urun",
          target_domain: "ornek.com",
          target_r2_key: null,
          status: "pending",
          decision_note: null,
          affected_product_count: 0,
          created_at: "2026-12-18T10:00:00.000Z",
          resolved_at: null,
        },
      ],
      selectSingleResult: {
        tracking_code: "VXR-TLF-20261218-ADM001",
        brand_name: "Fakir",
        scope: "single_image",
        status: "pending",
        created_at: "2026-12-18T10:00:00.000Z",
        resolved_at: null,
        decision_note: null,
        requester_email: "hukuk@fakir.com.tr",
        requester_phone: "0212 444 0 357",
        ownership_proof: "TPE Marka Tescil No: 2019/48291 - Yetkili Vekil Av. Selin Kaya",
        reporter_ip_hash: "gizli-hash",
      },
    });
    vi.doMock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: () => mock.admin }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({ fingerprintClient: () => "fp-1", getClientIp: () => "1.2.3.4" }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({ syncStorePublishedCatalogToMerchant: vi.fn(), deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })) }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    const getUser = vi.fn(async () => ({ data: { user: { id: "admin-1", email: "xpodiumyours@gmail.com", email_confirmed_at: "2026-12-18T10:00:00.000Z", app_metadata: { provider: "google" } } }, error: null }));
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ auth: { getUser } }),
    }));

    const { GET } = await import("@/app/api/copyright-takedown/route");

    const adminYanit = await GET(
      new NextRequest("https://vixrex.com/api/copyright-takedown", {
        headers: { Authorization: "Bearer admin-token" },
      }),
    );
    const adminSonuc = await readJson(adminYanit);
    expect(adminSonuc.status).toBe(200);
    expect(adminSonuc.body.yonetici).toBe(true);
    const basvurular = adminSonuc.body.basvurular as Array<Record<string, unknown>>;
    expect(basvurular).toHaveLength(1);
    expect(basvurular[0].basvuranEposta).toBe("hukuk@fakir.com.tr");
    expect(basvurular[0].basvuranTelefon).toBe("0212 444 0 357");
    expect(basvurular[0].hakSahipligiKaniti).toBe("TPE Marka Tescil No: 2019/48291 - Yetkili Vekil Av. Selin Kaya");
    expect(basvurular[0].basvuranAdSoyad).toBe("Fakir Elektrikli Ev Aletleri");
    expect(basvurular[0].basvuranSifat).toBe("authorized_representative");

    const genelYanit = await GET(
      new NextRequest("https://vixrex.com/api/copyright-takedown?takipKodu=VXR-TLF-20261218-ADM001"),
    );
    const genelSonuc = await readJson(genelYanit);
    expect(genelSonuc.status).toBe(200);
    const genelBasvuru = genelSonuc.body.basvuru as Record<string, unknown>;
    expect(genelBasvuru.takipKodu).toBe("VXR-TLF-20261218-ADM001");
    expect(genelSonuc.body.yonetici).toBeUndefined();
    expect(JSON.stringify(genelSonuc.body)).not.toContain("hukuk@fakir.com.tr");
    expect(JSON.stringify(genelSonuc.body)).not.toContain("0212 444 0 357");
    expect(JSON.stringify(genelSonuc.body)).not.toContain("TPE Marka Tescil No: 2019/48291 - Yetkili Vekil Av. Selin Kaya");
    expect(JSON.stringify(genelSonuc.body)).not.toContain("reporter_ip_hash");
    expect(JSON.stringify(genelSonuc.body)).not.toContain("gizli-hash");
  });

  it("PATCH yetkisiz veya yonetici olmayan kullanicida reddeder", async () => {
    const mock = createAdminMock();
    vi.doMock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: () => mock.admin }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({ fingerprintClient: () => "fp-1", getClientIp: () => "1.2.3.4" }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({ syncStorePublishedCatalogToMerchant: vi.fn(), deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })) }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    const getUser = vi.fn(async () => ({ data: { user: { id: "u-1", email: "normal@ornek.com", email_confirmed_at: "2026-12-18T10:00:00.000Z", app_metadata: { provider: "google" } } }, error: null }));
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ auth: { getUser } }),
    }));

    const { PATCH } = await import("@/app/api/copyright-takedown/route");
    const yetkisiz = await PATCH(
      jsonRequest("https://vixrex.com/api/copyright-takedown", "PATCH", { requestId: "req-1", karar: "approved" }) as unknown as NextRequest,
    );
    const yetkisizSonuc = await readJson(yetkisiz);
    expect(yetkisizSonuc.status).toBe(401);

    const normal = await PATCH(
      jsonRequest(
        "https://vixrex.com/api/copyright-takedown",
        "PATCH",
        { requestId: "req-1", karar: "approved" },
        { Authorization: "Bearer token-normal" },
      ) as unknown as NextRequest,
    );
    const normalSonuc = await readJson(normal);
    expect(normalSonuc.status).toBe(403);
    expect(mock.updates.filter((u) => u.table === "products").length).toBe(0);
  });

  it("yonetici approved single_image r2 silip urunu taslaga ceker ama satiri korur", async () => {
    const hash = "0123456789abcdef01234567";
    const r2Key = `_shared/products/fatura/u-${hash}.jpg`;
    const sharedUrl = `https://cdn.vixrex.com/${r2Key}`;
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true }],
      products: [
        {
          id: "p1",
          store_id: "s1",
          slug: "urun-1",
          name: "Ornek Urun",
          price_amount: 250,
          stock_quantity: 7,
          image_urls: [sharedUrl],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/urun-1", kartDurumu: "kanitli" },
        },
        {
          id: "p2",
          store_id: "s1",
          slug: "urun-2",
          name: "Ayni Gorselli Urun",
          price_amount: 100,
          stock_quantity: 3,
          image_urls: [sharedUrl],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/urun-2", kartDurumu: "kanitli" },
        },
      ],
      listResult: [
        {
          id: "req-9",
          tracking_code: "VXR-TLF-20261218-XYZ789",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 999",
          scope: "single_image",
          target_url: "https://vixrex.com/v/magaza/urun/urun-1",
          target_domain: "uretici.com",
          target_r2_key: r2Key,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-18T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const silmeCagrilari: Array<{ url: string; method: string }> = [];
    const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => {
      silmeCagrilari.push({ url: String(url), method: String(init?.method ?? "") });
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;

    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(mock.admin as unknown as import('@supabase/supabase-js').SupabaseClient, {
      requestId: "req-9",
      karar: "approved",
      yoneticiEposta: "xpodiumyours@gmail.com",
      fetcher,
    });

    expect(sonuc.durum).toBe("approved");
    expect(sonuc.affectedProductCount).toBe(2);
    expect(mock.products.length).toBe(2);
    expect(mock.products[0].image_urls).toEqual([]);
    expect(mock.products[0].is_visible).toBe(false);
    expect(mock.products[0].name).toBe("Ornek Urun");
    expect(mock.products[0].price_amount).toBe(250);
    expect(mock.products[0].stock_quantity).toBe(7);
    const kanit = mock.products[0].fatura_kanit as Record<string, unknown>;
    expect(kanit.gorselDurumu).toBe("gorsel-yok");
    expect((kanit.telifKaldirma as Record<string, unknown>).takipKodu).toBe("VXR-TLF-20261218-XYZ789");
    expect(mock.products[1].image_urls).toEqual([]);
    expect(mock.products[1].is_visible).toBe(false);
    expect(mock.upserts.some((u) => (u.payload as Record<string, unknown>[]).some((satir: Record<string, unknown>) => satir.block_type === "image_hash" && satir.block_value === hash))).toBe(true);
    expect(mock.upserts.some((u) => (u.payload as Record<string, unknown>[]).some((satir: Record<string, unknown>) => satir.block_type === "image_url"))).toBe(true);
    expect(silmeCagrilari.length).toBe(1);
    expect(silmeCagrilari[0].method).toBe("DELETE");
    expect(silmeCagrilari[0].url).toContain(hash);
    const onayGuncelleme = mock.updates.find((u) => u.table === "copyright_takedown_requests");
    expect(onayGuncelleme?.payload.status).toBe("approved");
    expect(onayGuncelleme?.payload.affected_product_count).toBe(2);
  });

  it("onaylanan telif basvurusu magaza ve etkilenen urun sayfasi onbellegini temizler", async () => {
    const hash = "eeeeeeeeeeeeeeeeeeeeeeee";
    const r2Key = `_shared/products/fatura/u-${hash}.jpg`;
    const sharedUrl = `https://cdn.vixrex.com/${r2Key}`;
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true }],
      products: [
        {
          id: "p1",
          store_id: "s1",
          slug: "urun-1",
          name: "Ornek Urun",
          image_urls: [sharedUrl],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/urun-1", kartDurumu: "kanitli" },
        },
      ],
      listResult: [
        {
          id: "req-rev-1",
          tracking_code: "VXR-TLF-20261218-REV001",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 999",
          scope: "single_image",
          target_url: "https://vixrex.com/v/magaza/urun/urun-1",
          target_domain: "uretici.com",
          target_r2_key: r2Key,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-18T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    const revalidatePathMock = vi.fn();
    vi.doMock("next/cache", () => ({ revalidatePath: revalidatePathMock, revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const fetcher = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient, {
      requestId: "req-rev-1",
      karar: "approved",
      yoneticiEposta: "xpodiumyours@gmail.com",
      fetcher,
    });

    expect(sonuc.durum).toBe("approved");
    expect(revalidatePathMock).toHaveBeenCalledWith("/v/magaza");
    expect(revalidatePathMock).toHaveBeenCalledWith("/v/magaza/urun/urun-1");
  });

  it("yonetici approved entire_domain esnaf fotografini korur ve oz alani reddeder", async () => {
    const hash1 = "aaaaaaaaaaaaaaaaaaaaaaaa";
    const hash2 = "bbbbbbbbbbbbbbbbbbbbbbbb";
    const ownUrl = "https://cdn.vixrex.com/magaza/urunler/kendi-fotograf.jpg";
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true }],
      products: [
        {
          id: "p1",
          store_id: "s1",
          slug: "urun-1",
          name: "Tek Gorselli",
          image_urls: [`https://cdn.vixrex.com/_shared/products/fatura/u-${hash1}.jpg`],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://www.uretici.com/urun-1", kartDurumu: "kanitli" },
        },
        {
          id: "p2",
          store_id: "s1",
          slug: "urun-2",
          name: "Kendi Fotografli",
          image_urls: [`https://cdn.vixrex.com/_shared/products/fatura/u-${hash2}.png`, ownUrl],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/urun-2", kartDurumu: "kanitli" },
        },
        {
          id: "p3",
          store_id: "s1",
          slug: "urun-3",
          name: "Baska Uretici",
          image_urls: [`https://cdn.vixrex.com/_shared/products/fatura/u-${"c".repeat(24)}.jpg`],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://baska.com/urun-3", kartDurumu: "kanitli" },
        },
      ],
      listResult: [
        {
          id: "req-10",
          tracking_code: "VXR-TLF-20261218-DOM123",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 999",
          scope: "entire_domain",
          target_url: "https://uretici.com",
          target_domain: "uretici.com",
          target_r2_key: null,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-18T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const silmeCagrilari: Array<{ url: string; method: string }> = [];
    const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => {
      silmeCagrilari.push({ url: String(url), method: String(init?.method ?? "") });
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;

    const { telifBasvurusuSonuclandir, telifBasvurusuOlustur } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(mock.admin as unknown as import('@supabase/supabase-js').SupabaseClient, {
      requestId: "req-10",
      karar: "approved",
      yoneticiEposta: "xpodiumyours@gmail.com",
      fetcher,
    });

    expect(sonuc.durum).toBe("approved");
    expect(sonuc.affectedProductCount).toBe(2);
    expect(mock.products[0].image_urls).toEqual([]);
    expect(mock.products[0].is_visible).toBe(false);
    expect(mock.products[1].image_urls).toEqual([ownUrl]);
    expect(mock.products[1].is_visible).toBe(true);
    expect(mock.products[2].is_visible).toBe(true);
    expect((mock.products[2].image_urls as unknown[]).length).toBe(1);
    expect(mock.upserts.some((u) => (u.payload as Record<string, unknown>[]).some((satir: Record<string, unknown>) => satir.block_type === "domain" && satir.block_value === "uretici.com"))).toBe(true);
    expect(silmeCagrilari.length).toBe(2);
    expect(silmeCagrilari.every((c) => c.method === "DELETE")).toBe(true);
    expect(silmeCagrilari.some((c) => c.url.includes(hash1))).toBe(true);
    expect(silmeCagrilari.some((c) => c.url.includes(hash2))).toBe(true);

    await expect(
      telifBasvurusuOlustur(mock.admin as unknown as import('@supabase/supabase-js').SupabaseClient, {
        requesterName: "Sahteci",
        requesterRole: "brand_owner",
        requesterEmail: "sahte@ornek.com",
        requesterPhone: "5550000000",
        brandName: "Sahte Marka",
        ownershipProof: "Sahte beyan metni",
        scope: "entire_domain",
        targetUrl: "https://vixrex.com/v/magaza",
        targetDomain: "vixrex.com",
        goodFaithDeclared: true,
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(mock.inserts.length).toBe(0);
  });

  it("engelli kaynak yeni faturada r2 ve dis fetch cagrisi yapmadan reddedilir", async () => {
    const aday = "https://uretici.com/gorsel-1.jpg";
    const adayHash = createHash("sha256").update(new URL(aday).toString()).digest("hex").slice(0, 24);
    const mock = createAdminMock({
      blockedSources: [
        { block_type: "domain", block_value: "uretici.com" },
        { block_type: "image_hash", block_value: adayHash },
        { block_type: "image_url", block_value: aday },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const fetchCagrilari: string[] = [];
    const fetcher = (async (url: RequestInfo | URL) => {
      fetchCagrilari.push(String(url));
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;
    const cozCagrilari: string[] = [];
    const resolveHost = async (hostname: string) => {
      cozCagrilari.push(hostname);
      return ["93.184.216.34"];
    };

    const { kaynakGorselleriniHazirla } = await import("@/lib/faturaGorsel");
    const sonuc = await kaynakGorselleriniHazirla({
      admin: mock.admin as unknown as import('@supabase/supabase-js').SupabaseClient,
      slug: "magaza",
      kaynakSayfa: "https://uretici.com/urun-1",
      adaylar: [aday],
      bagimliliklar: { fetcher, resolveHost },
    });

    expect(sonuc.gorseller).toEqual([]);
    expect(sonuc.reddedilenler).toEqual([{ kaynakGorsel: aday, sebep: "kaynak-uyumsuz" }]);
    expect(sonuc.altyapiSorunu).toBe(false);
    expect(fetchCagrilari.length).toBe(0);
    expect(cozCagrilari.length).toBe(0);
  });

  it("copyright_blocked_sources sorgusu hata firlatinca gorsel hazirlama cokmez normal devam eder", async () => {
    const mock = createAdminMock({
      blockedSourcesThrow: new Error("ag koptu"),
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;
    delete process.env.R2_BUCKET_NAME;
    delete process.env.R2_PUBLIC_URL;
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const fetchCagrilari: string[] = [];
    const fetcher = (async (url: RequestInfo | URL) => {
      fetchCagrilari.push(String(url));
      return new Response("not-an-image", {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      });
    }) as unknown as typeof fetch;
    const cozCagrilari: string[] = [];
    const resolveHost = async (hostname: string) => {
      cozCagrilari.push(hostname);
      return ["93.184.216.34"];
    };

    const { kaynakGorselleriniHazirla } = await import("@/lib/faturaGorsel");
    const sonuc = await kaynakGorselleriniHazirla({
      admin: mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient,
      slug: "magaza",
      kaynakSayfa: "https://uretici.com/urun-1",
      adaylar: ["https://uretici.com/gorsel-1.jpg"],
      bagimliliklar: { fetcher, resolveHost },
    });

    expect(sonuc.gorseller).toEqual([]);
    expect(sonuc.reddedilenler).toHaveLength(1);
    expect(sonuc.reddedilenler[0].kaynakGorsel).toBe("https://uretici.com/gorsel-1.jpg");
    expect(sonuc.reddedilenler[0].sebep).not.toBe("kaynak-uyumsuz");
    expect(cozCagrilari.length).toBeGreaterThan(0);
  });

  it("POST basvurusunda kurucuya ntfy telefon alarmi gonderir, alarm hatasi basvuruyu bozmaz", async () => {
    const mock = createAdminMock({
      insertResult: {
        id: "req-1",
        tracking_code: "VXR-TLF-20261218-ABC234",
        requester_name: "Marka Sahibi",
        requester_role: "brand_owner",
        requester_email: "hak@ornek.com",
        requester_phone: "5551112233",
        brand_name: "Ornek Marka",
        ownership_proof: "Tescil no 12345",
        scope: "single_image",
        target_url: "https://ornek.com/urun-1",
        target_domain: "ornek.com",
        target_r2_key: null,
        good_faith_declared: true,
        reporter_ip_hash: "hash",
        status: "pending",
        decision_note: null,
        resolved_by_email: null,
        affected_product_count: 0,
        created_at: "2026-12-18T10:00:00.000Z",
        resolved_at: null,
      },
    });
    vi.doMock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: () => mock.admin }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({ fingerprintClient: () => "fp-1", getClientIp: () => "1.2.3.4" }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.TELIF_ALARM_NTFY_KANAL = "test-telif-alarm";
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("@/app/api/copyright-takedown/route");
    const govde = {
      requesterName: "Marka Sahibi",
      requesterRole: "brand_owner",
      requesterEmail: "hak@ornek.com",
      requesterPhone: "5551112233",
      brandName: "Ornek Marka",
      ownershipProof: "Tescil no 12345",
      scope: "single_image",
      targetUrl: "https://ornek.com/urun-1",
      goodFaithDeclared: true,
    };
    const response = await POST(jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", govde) as unknown as NextRequest);
    const sonuc = await readJson(response);
    expect(sonuc.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [alarmUrl, alarmInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(alarmUrl).toBe("https://ntfy.sh/test-telif-alarm");
    expect(alarmInit.method).toBe("POST");
    const basliklar = alarmInit.headers as Record<string, string>;
    expect(basliklar.Title).toBe("Yeni Telif Basvurusu");
    expect(basliklar.Priority).toBe("high");
    expect(basliklar.Tags).toBe("rotating_light");
    expect(String(alarmInit.body)).toContain("Ornek Marka");
    expect(String(alarmInit.body)).toContain("VXR-TLF-20261218-ABC234");
    expect(String(alarmInit.body)).toContain("kapsam: single_image");
    expect(String(alarmInit.body)).toContain("48 saatlik yasal sure basladi");

    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("ntfy erisilemedi");
    }));
    const ikinci = await POST(jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", { ...govde, targetUrl: "https://ornek.com/urun-2" }) as unknown as NextRequest);
    const ikinciSonuc = await readJson(ikinci);
    expect(ikinciSonuc.status).toBe(201);
    expect(mock.inserts.length).toBe(2);

    delete process.env.TELIF_ALARM_NTFY_KANAL;
    const bosFetch = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", bosFetch);
    const ucuncu = await POST(jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", { ...govde, targetUrl: "https://ornek.com/urun-3" }) as unknown as NextRequest);
    expect(ucuncu.status).toBe(201);
    expect(bosFetch).not.toHaveBeenCalled();
  });

  it("TELIF_ALARM_NTFY_KANAL tanimliysa o kanala, kapaliysa hicbir yere gonderir", async () => {
    const mock = createAdminMock({
      insertResult: {
        id: "req-2",
        tracking_code: "VXR-TLF-20261218-KLM456",
        brand_name: "Ornek Marka",
        scope: "entire_domain",
        status: "pending",
        created_at: "2026-12-18T10:00:00.000Z",
      },
    });
    vi.doMock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: () => mock.admin }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({ fingerprintClient: () => "fp-1", getClientIp: () => "1.2.3.4" }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    process.env.TELIF_ALARM_NTFY_KANAL = "kanal-ozel";

    const { POST } = await import("@/app/api/copyright-takedown/route");
    const govde = {
      requesterName: "Marka Sahibi",
      requesterRole: "brand_owner",
      requesterEmail: "hak@ornek.com",
      requesterPhone: "5551112233",
      brandName: "Ornek Marka",
      ownershipProof: "Tescil no 12345",
      scope: "entire_domain",
      targetUrl: "https://ornek.com",
      targetDomain: "ornek.com",
      goodFaithDeclared: true,
    };
    const response = await POST(jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", govde) as unknown as NextRequest);
    expect(response.status).toBe(201);
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toBe("https://ntfy.sh/kanal-ozel");

    process.env.TELIF_ALARM_NTFY_KANAL = "kapali";
    const kapaliYanit = await POST(jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", govde) as unknown as NextRequest);
    expect(kapaliYanit.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ayni hedef icin bekleyen basvuru varken ikinci POST yeni insert ve ntfy yapmadan mevcut takip kodunu doner", async () => {
    const mevcutTekil = {
      id: "req-pending-1",
      tracking_code: "VXR-TLF-20261218-PENDING1",
      requester_name: "Ilk Sahip",
      requester_role: "brand_owner",
      requester_email: "ilk@ornek.com",
      requester_phone: "5551112233",
      brand_name: "Ornek Marka",
      ownership_proof: "Tescil no 12345",
      scope: "single_image",
      target_url: "https://ornek.com/urun-1",
      target_domain: "ornek.com",
      target_r2_key: null,
      good_faith_declared: true,
      reporter_ip_hash: "hash",
      status: "pending",
      decision_note: null,
      resolved_by_email: null,
      affected_product_count: 0,
      created_at: "2026-12-18T10:00:00.000Z",
      resolved_at: null,
    };
    const mevcutDomain = {
      ...mevcutTekil,
      id: "req-pending-2",
      tracking_code: "VXR-TLF-20261218-PENDING2",
      scope: "entire_domain",
      target_url: "https://ornek.com",
      target_domain: "ornek.com",
      target_r2_key: null,
    };
    const mock = createAdminMock({
      listResult: [mevcutTekil, mevcutDomain],
    });
    vi.doMock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: () => mock.admin }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({ fingerprintClient: () => "fp-1", getClientIp: () => "1.2.3.4" }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.TELIF_ALARM_NTFY_KANAL = "test-telif-alarm";
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("@/app/api/copyright-takedown/route");
    const tekilGovde = {
      requesterName: "Ikinci Sahip",
      requesterRole: "brand_owner",
      requesterEmail: "ikinci@ornek.com",
      requesterPhone: "5551112233",
      brandName: "Ornek Marka",
      ownershipProof: "Tescil no 99999",
      scope: "single_image",
      targetUrl: "https://ornek.com/urun-1",
      goodFaithDeclared: true,
    };
    const tekilYanıt = await POST(jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", tekilGovde) as unknown as NextRequest);
    const tekilSonuc = await readJson(tekilYanıt);
    expect(tekilSonuc.status).toBe(201);
    expect((tekilSonuc.body as Record<string, unknown>).takipKodu).toBe("VXR-TLF-20261218-PENDING1");
    expect(mock.inserts.length).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();

    const domainGovde = {
      requesterName: "Ikinci Sahip",
      requesterRole: "brand_owner",
      requesterEmail: "ikinci@ornek.com",
      requesterPhone: "5551112233",
      brandName: "Ornek Marka",
      ownershipProof: "Tescil no 99999",
      scope: "entire_domain",
      targetUrl: "https://ornek.com",
      targetDomain: "ornek.com",
      goodFaithDeclared: true,
    };
    const domainYanıt = await POST(jsonRequest("https://vixrex.com/api/copyright-takedown", "POST", domainGovde) as unknown as NextRequest);
    const domainSonuc = await readJson(domainYanıt);
    expect(domainSonuc.status).toBe(201);
    expect((domainSonuc.body as Record<string, unknown>).takipKodu).toBe("VXR-TLF-20261218-PENDING2");
    expect(mock.inserts.length).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("vitrin urun linki onayinda 3 ortak gorseli, diger dukkan kopyasini siler; kendi fotografi ve bildirim korunur", async () => {
    const h1 = "111111111111111111111111";
    const h2 = "222222222222222222222222";
    const h3 = "333333333333333333333333";
    const shared1 = `https://cdn.vixrex.com/_shared/products/fatura/u-${h1}.jpg`;
    const shared2 = `https://cdn.vixrex.com/_shared/products/fatura/u-${h2}.png`;
    const shared3 = `https://cdn.vixrex.com/_shared/products/fatura/u-${h3}.webp`;
    const kendi1 = "https://cdn.vixrex.com/magaza1/urunler/kendi-cekim.jpg";
    const kendi2 = "https://cdn.vixrex.com/magaza2/urunler/kendi-cekim-2.jpg";
    const mock = createAdminMock({
      stores: [
        { id: "s1", slug: "magaza1", is_published: true, user_id: "u1" },
        { id: "s2", slug: "magaza2", is_published: true, user_id: "u2" },
      ],
      products: [
        {
          id: "p1",
          store_id: "s1",
          slug: "urun-1",
          image_urls: [shared1, kendi1, shared2, shared3],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/urun-1", kartDurumu: "kanitli" },
        },
        {
          id: "p2",
          store_id: "s2",
          slug: "urun-2",
          image_urls: [shared1, kendi2],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/urun-2", kartDurumu: "kanitli" },
        },
      ],
      listResult: [
        {
          id: "req-11",
          tracking_code: "VXR-TLF-20261218-VTR111",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 999",
          scope: "single_image",
          target_url: "https://vixrex.com/v/magaza1/urun/urun-1",
          target_domain: "uretici.com",
          target_r2_key: null,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-18T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const silmeCagrilari: Array<{ url: string; method: string }> = [];
    const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => {
      silmeCagrilari.push({ url: String(url), method: String(init?.method ?? "") });
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;

    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient, {
      requestId: "req-11",
      karar: "approved",
      yoneticiEposta: "xpodiumyours@gmail.com",
      fetcher,
    });

    expect(sonuc.durum).toBe("approved");
    expect(sonuc.affectedProductCount).toBe(2);
    expect(mock.products[0].image_urls).toEqual([kendi1]);
    expect(mock.products[0].is_visible).toBe(true);
    expect(mock.products[1].image_urls).toEqual([kendi2]);
    expect(mock.products[1].is_visible).toBe(true);

    const engellenenSatirlar = mock.upserts.flatMap((u) =>
      u.table === "copyright_blocked_sources" ? ((u.payload as Record<string, unknown>[]) ?? []) : [],
    );
    for (const hash of [h1, h2, h3]) {
      expect(engellenenSatirlar.some((s) => s.block_type === "image_hash" && s.block_value === hash)).toBe(true);
      expect(engellenenSatirlar.some((s) => s.block_type === "image_url" && s.block_value === `_shared/products/fatura/u-${hash}.${hash === h1 ? "jpg" : hash === h2 ? "png" : "webp"}`)).toBe(true);
    }
    expect(engellenenSatirlar.some((s) => s.block_type === "image_url" && s.block_value === "https://uretici.com/urun-1")).toBe(true);

    expect(silmeCagrilari.length).toBe(3);
    expect(silmeCagrilari.every((c) => c.method === "DELETE")).toBe(true);
    for (const hash of [h1, h2, h3]) {
      expect(silmeCagrilari.some((c) => c.url.includes(hash))).toBe(true);
    }

    const bildirimler = mock.upserts.filter((u) => u.table === "notification_inbox");
    expect(bildirimler.length).toBe(2);
    for (const bildirim of bildirimler) {
      const satir = bildirim.payload as Record<string, unknown>;
      expect(satir.title).toBe("Ürün görseliniz telif bildirimiyle taslağa alındı");
      expect(String(satir.body)).toContain("Uretici Marka");
      expect(String(satir.body)).toContain("VXR-TLF-20261218-VTR111");
      expect(satir.type).toBe("copyright_takedown");
      expect(String(satir.id)).toMatch(/^telif-VXR-TLF-20261218-VTR111-magaza[12]$/);
      expect(["magaza1", "magaza2"]).toContain(satir.store_slug);
      expect(bildirim.options).toEqual({ onConflict: "user_id,id" });
    }
    expect(bildirimler.map((b) => (b.payload as Record<string, unknown>).user_id).sort()).toEqual(["u1", "u2"]);
  });

  it("uretici urun sayfasi linki onayinda urundeki tum ortak gorselleri kaldirir, kendi fotografi korunur", async () => {
    const h1 = "aaaaaaaaaaaaaaaaaaaaaaab";
    const h2 = "aaaaaaaaaaaaaaaaaaaaaaac";
    const shared1 = `https://cdn.vixrex.com/_shared/products/fatura/u-${h1}.jpg`;
    const shared2 = `https://cdn.vixrex.com/_shared/products/fatura/u-${h2}.jpg`;
    const kendi = "https://cdn.vixrex.com/magaza/urunler/kendi.jpg";
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true, user_id: "u1" }],
      products: [
        {
          id: "p1",
          store_id: "s1",
          slug: "urun-1",
          image_urls: [shared1, shared2, kendi],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/urun-1", kartDurumu: "kanitli" },
        },
      ],
      listResult: [
        {
          id: "req-12",
          tracking_code: "VXR-TLF-20261218-URT222",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 999",
          scope: "single_image",
          target_url: "https://uretici.com/urun-1",
          target_domain: "uretici.com",
          target_r2_key: null,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-18T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const fetcher = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient, {
      requestId: "req-12",
      karar: "approved",
      yoneticiEposta: "xpodiumyours@gmail.com",
      fetcher,
    });

    expect(sonuc.durum).toBe("approved");
    expect(sonuc.affectedProductCount).toBe(1);
    expect(mock.products[0].image_urls).toEqual([kendi]);
    expect(mock.products[0].is_visible).toBe(true);
  });

  it("urunleriOku 1.000 urun sinirini sayfalayarak 1.001. urundeki telifli gorseli de temizler", async () => {
    const hedefHash = "dddddddddddddddddddddddd";
    const ortak = `https://cdn.vixrex.com/_shared/products/fatura/u-${hedefHash}.jpg`;
    const products = Array.from({ length: 1200 }, (_, i) => ({
      id: `p${String(i).padStart(4, "0")}`,
      store_id: "s1",
      slug: `urun-${i}`,
      image_urls: i === 0 || i === 1000 ? [ortak] : [`https://cdn.vixrex.com/magaza/urunler/ozel-${i}.jpg`],
      is_visible: true,
      fatura_kanit: { kaynakSayfa: `https://uretici.com/urun-${i}`, kartDurumu: "kanitli" },
    }));
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true, user_id: "u1" }],
      products,
      sayfaLimiti: 1000,
      listResult: [
        {
          id: "req-13",
          tracking_code: "VXR-TLF-20261218-SAY333",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 999",
          scope: "single_image",
          target_url: "https://vixrex.com/v/magaza/urun/urun-0",
          target_domain: "uretici.com",
          target_r2_key: null,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-18T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const fetcher = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient, {
      requestId: "req-13",
      karar: "approved",
      yoneticiEposta: "xpodiumyours@gmail.com",
      fetcher,
    });

    expect(sonuc.durum).toBe("approved");
    expect(sonuc.affectedProductCount).toBe(2);
    expect(mock.products[0].image_urls).toEqual([]);
    expect(mock.products[1000].image_urls).toEqual([]);
    expect(mock.products[1000].is_visible).toBe(false);
    expect(mock.products[999].is_visible).toBe(true);
    expect(mock.rangeCalls).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it("engellenen uretici kaynakSayfa URL'si gorsel hazirlamada R2 ve dis indirmeye gitmeden reddedilir", async () => {
    const kaynakSayfa = "https://uretici.com/urun-1";
    const aday = "https://uretici.com/gorsel-9.jpg";
    const mock = createAdminMock({
      blockedSources: [{ block_type: "image_url", block_value: kaynakSayfa }],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const fetchCagrilari: string[] = [];
    const fetcher = (async (url: RequestInfo | URL) => {
      fetchCagrilari.push(String(url));
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;
    const cozCagrilari: string[] = [];
    const resolveHost = async (hostname: string) => {
      cozCagrilari.push(hostname);
      return ["93.184.216.34"];
    };

    const { kaynakGorselleriniHazirla } = await import("@/lib/faturaGorsel");
    const sonuc = await kaynakGorselleriniHazirla({
      admin: mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient,
      slug: "magaza",
      kaynakSayfa,
      adaylar: [aday],
      bagimliliklar: { fetcher, resolveHost },
    });

    expect(sonuc.gorseller).toEqual([]);
    expect(sonuc.reddedilenler).toEqual([{ kaynakGorsel: aday, sebep: "kaynak-uyumsuz" }]);
    expect(sonuc.altyapiSorunu).toBe(false);
    expect(fetchCagrilari.length).toBe(0);
    expect(cozCagrilari.length).toBe(0);
  });

  it("Google saglayicisi olmayan veya email_confirmed_at bos kullanicida yonetici yetkisi verilmez", async () => {
    const mock = createAdminMock();
    vi.doMock("@/lib/supabaseAdmin", () => ({ getSupabaseAdmin: () => mock.admin }));
    vi.doMock("@/lib/rentDemoSecurity", () => ({ fingerprintClient: () => "fp-1", getClientIp: () => "1.2.3.4" }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({ syncStorePublishedCatalogToMerchant: vi.fn(), deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })) }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    let kullanici: Record<string, unknown> = {
      id: "u-google-yok",
      email: "xpodiumyours@gmail.com",
      email_confirmed_at: "2026-12-18T10:00:00.000Z",
      app_metadata: { provider: "email", providers: ["email"] },
      identities: [{ provider: "email" }],
    };
    const getUser = vi.fn(async () => ({ data: { user: kullanici }, error: null }));
    vi.doMock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser } }) }));

    const { GET, PATCH } = await import("@/app/api/copyright-takedown/route");

    const getYanit = await GET(
      new NextRequest("https://vixrex.com/api/copyright-takedown", { headers: { Authorization: "Bearer token-1" } }),
    );
    const getSonuc = await readJson(getYanit);
    expect(getSonuc.status).toBe(400);
    expect(getSonuc.body.yonetici).toBeUndefined();
    expect(getSonuc.body.basvurular).toBeUndefined();

    const patchYanit = await PATCH(
      jsonRequest(
        "https://vixrex.com/api/copyright-takedown",
        "PATCH",
        { requestId: "req-1", karar: "approved" },
        { Authorization: "Bearer token-1" },
      ) as unknown as NextRequest,
    );
    const patchSonuc = await readJson(patchYanit);
    expect(patchSonuc.status).toBe(401);
    expect(mock.updates.filter((u) => u.table === "copyright_takedown_requests").length).toBe(0);

    kullanici = {
      id: "u-onaysiz",
      email: "xpodiumyours@gmail.com",
      email_confirmed_at: "",
      app_metadata: { provider: "google", providers: ["google"] },
    };

    const getBosYanit = await GET(
      new NextRequest("https://vixrex.com/api/copyright-takedown", { headers: { Authorization: "Bearer token-2" } }),
    );
    const getBosSonuc = await readJson(getBosYanit);
    expect(getBosSonuc.status).toBe(400);
    expect(getBosSonuc.body.yonetici).toBeUndefined();

    const patchBosYanit = await PATCH(
      jsonRequest(
        "https://vixrex.com/api/copyright-takedown",
        "PATCH",
        { requestId: "req-1", karar: "approved" },
        { Authorization: "Bearer token-2" },
      ) as unknown as NextRequest,
    );
    const patchBosSonuc = await readJson(patchBosYanit);
    expect(patchBosSonuc.status).toBe(401);
    expect(mock.updates.filter((u) => u.table === "copyright_takedown_requests").length).toBe(0);
  });

  it("guvenliDonusYolu /telif-bildirimi hedefini korur, dis adresi /app adresine duser", async () => {
    const { guvenliDonusYolu } = await import("@/lib/guvenliDonus");
    expect(guvenliDonusYolu("/telif-bildirimi")).toBe("/telif-bildirimi");
    expect(guvenliDonusYolu("/telif-bildirimi?takip=VXR-TLF-1")).toBe("/telif-bildirimi?takip=VXR-TLF-1");
    expect(guvenliDonusYolu("https://kotu.example/telif-bildirimi")).toBe("/app");
    expect(guvenliDonusYolu(null)).toBe("/app");
  });
  it("engelli uretici alanina sitemap istegi atmaz engelsiz markayi okur ve db hatasinda kilitlenmez", async () => {
    const { ureticiSiteHaritalariniTopla } = await import("@/lib/faturaSiteHaritasi");
    const istekler: string[] = [];
    const fetcher = async (input: string | URL | Request) => {
      const url = String(input);
      istekler.push(url);
      if (url.includes("marka-a.com/robots.txt")) return new Response("User-agent: *\nAllow: /\nSitemap: https://marka-a.com/sitemap.xml\n", { status: 200, headers: { "content-type": "text/plain" } });
      if (url.includes("marka-a.com/sitemap.xml")) {
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"><url><loc>https://marka-a.com/urun-1</loc><image:loc>https://marka-a.com/a.jpg</image:loc></url></urlset>`, { status: 200, headers: { "content-type": "application/xml" } });
      }
      return new Response("not found", { status: 404 });
    };
    const adminHata = { from() { throw new Error("db"); } };
    const sonuc = await ureticiSiteHaritalariniTopla({ alanAdlari: ["engelli.com", "marka-a.com"], admin: adminHata, fetcher, engelliAlanlar: new Set(["engelli.com"]) });
    expect(sonuc.length).toBe(1);
    expect(sonuc[0].d).toBe("marka-a.com");
    expect(sonuc[0].u).toBe("https://marka-a.com/urun-1");
    expect(istekler.some((u) => u.includes("engelli.com"))).toBe(false);
    expect(istekler.some((u) => u.includes("marka-a.com/sitemap.xml"))).toBe(true);
  });

  it("robots kok yasagi tam disallow slash ise taramaz ama alt yol disallowlari normal sitemap okumayi engellemez", async () => {
    const { robotsKokYasakliMi, ureticiSiteHaritalariniTopla } = await import("@/lib/faturaSiteHaritasi");
    expect(robotsKokYasakliMi("User-agent: *\nDisallow: /\n")).toBe(true);
    expect(robotsKokYasakliMi("User-agent: *\nDisallow: /admin\nDisallow: /sepet\nAllow: /\n")).toBe(false);
    expect(robotsKokYasakliMi("<html>merhaba</html>")).toBe(false);
    const istekler: string[] = [];
    const fetcher = async (input: string | URL | Request) => {
      const url = String(input);
      istekler.push(url);
      if (url.includes("yasakli.com/robots.txt")) return new Response("User-agent: *\nDisallow: /\n", { status: 200, headers: { "content-type": "text/plain" } });
      if (url.includes("acik.com/robots.txt")) return new Response("User-agent: *\nDisallow: /admin\nDisallow: /sepet\nSitemap: https://acik.com/sitemap.xml\n", { status: 200, headers: { "content-type": "text/plain" } });
      if (url.includes("acik.com/sitemap.xml")) {
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"><url><loc>https://acik.com/urun-a</loc><image:loc>https://acik.com/a.jpg</image:loc></url><url><loc>https://acik.com/urun-b</loc><image:loc>https://acik.com/b.jpg</image:loc></url></urlset>`, { status: 200, headers: { "content-type": "application/xml" } });
      }
      return new Response("not found", { status: 404 });
    };
    const sonuc = await ureticiSiteHaritalariniTopla({ alanAdlari: ["yasakli.com", "acik.com"], fetcher });
    expect(sonuc.map((k) => k.u).sort()).toEqual(["https://acik.com/urun-a", "https://acik.com/urun-b"]);
    expect(istekler.some((u) => u.includes("yasakli.com/sitemap"))).toBe(false);
  });

  it("single image sikayetinde dogrudan kaynak gorsel eslesirse yalniz o gorseli siler diger gorsel ve gorunurluk korunur", async () => {
    const h1 = "1111111111111111111111a1";
    const h2 = "2222222222222222222222b2";
    const shared1 = `https://cdn.vixrex.com/_shared/products/fatura/u-${h1}.jpg`;
    const shared2 = `https://cdn.vixrex.com/_shared/products/fatura/u-${h2}.jpg`;
    const kaynak1 = "https://uretici.com/foto/urun-1-on.jpg";
    const kaynak2 = "https://uretici.com/foto/urun-1-yan.jpg";
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true, user_id: "u1" }],
      products: [
        {
          id: "p1",
          store_id: "s1",
          slug: "urun-1",
          image_urls: [shared1, shared2],
          is_visible: true,
          fatura_kanit: {
            kaynakSayfa: "https://uretici.com/urun-1",
            gorselKaynaklari: [
              { kaynakGorsel: kaynak1, kaynakSayfa: "https://uretici.com/urun-1", depoUrl: shared1 },
              { kaynakGorsel: kaynak2, kaynakSayfa: "https://uretici.com/urun-1", depoUrl: shared2 },
            ],
          },
        },
      ],
      listResult: [
        {
          id: "req-kaynak-1",
          tracking_code: "VXR-TLF-20261219-KYN001",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 999",
          scope: "single_image",
          target_url: kaynak1,
          target_domain: "uretici.com",
          target_r2_key: null,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-19T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const silmeler: Array<{ url: string; method: string }> = [];
    const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
      silmeler.push({ url: String(url), method: String(init?.method ?? "") });
      return new Response(null, { status: 204 });
    };
    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient, {
      requestId: "req-kaynak-1",
      karar: "approved",
      yoneticiEposta: "xpodiumyours@gmail.com",
      fetcher,
    });
    expect(sonuc.durum).toBe("approved");
    expect(mock.products[0].image_urls).toEqual([shared2]);
    expect(mock.products[0].is_visible).toBe(true);
    expect(silmeler.length).toBe(1);
    expect(silmeler[0].url).toContain(h1);
    expect(silmeler.some((s) => s.url.includes(h2))).toBe(false);
  });

  it("VitrinProfileView ve ProductDetailExperienceBase renderinda bagimsiz isletme sorumluluk ve tek tik telif bildirimi baglantisi uretilir", async () => {
    vi.resetModules();
    const React = await import("react");
    vi.doMock("next/navigation", () => ({
      useSearchParams: () => new URLSearchParams(""),
    }));
    vi.doMock("next/image", () => ({
      __esModule: true,
      default: (props: Record<string, unknown>) => {
        const { fill, priority, unoptimized, sizes, ...rest } = props as Record<string, unknown>;
        void fill; void priority; void unoptimized; void sizes;
        return React.createElement("img", rest);
      },
    }));
    vi.doMock("next/link", () => ({
      __esModule: true,
      default: (props: { href: string; children: React.ReactNode; scroll?: boolean }) => {
        const { href, children, scroll, ...rest } = props;
        void scroll;
        return React.createElement("a", { href, ...rest }, children);
      },
    }));
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: VitrinProfileView } = await import("@/app/v/[slug]/VitrinProfileView");
    const vitrinHtml = renderToStaticMarkup(
      React.createElement(VitrinProfileView, {
        storeName: "Test Magaza",
        storeSlug: "test-magaza",
        kategori: "Giyim",
        businessType: "Butik",
        status: "active",
        logoUrl: null,
        heroImage: "",
        description: "Aciklama",
        corporateBio: null,
        address: "Adres",
        phone: null,
        phoneUrl: null,
        email: null,
        workingHoursToday: null,
        workingHoursWeek: [],
        googleBusinessLink: null,
        publicUrl: "https://vixrex.com/v/test-magaza",
        whatsappUrl: null,
        instagramUrl: null,
        mapsUrl: null,
        mapsEmbedUrl: null,
        isBookingEnabled: false,
        profile: { id: "butik", label: "Butik", family: "product", sectionTitle: "Koleksiyon", heroTitle: "", heroSubtitle: "", ctaLabel: "Urun Sor", primaryActions: ["whatsapp", "maps", "website"], faq: [] },
        collections: [],
        productCount: 0,
        isServiceStore: false,
        sectionVisibility: null,
        provinceName: null,
        districtName: null,
        neighborhoodName: null,
        galleryItems: [],
        marketplaceLinks: [],
        articles: [],
        catalog: null,
      } as never),
    );
    expect(vitrinHtml).toContain("Bu vitrin Vixrex ile oluşturuldu");
    expect(vitrinHtml).toContain("Ürün fiyat, stok ve satış bilgileri ilgili bağımsız işletmeye aittir; markalar kendi hak sahiplerinindir.");
    expect(vitrinHtml).toContain("/telif-bildirimi?hedef=https%3A%2F%2Fvixrex.com%2Fv%2Ftest-magaza");
    expect(vitrinHtml).toContain("Marka ve Hak Sahibi Bildirimi");

    const { default: ProductDetailExperienceBase } = await import("@/components/ProductDetailExperienceBase");
    const urunHtml = renderToStaticMarkup(
      React.createElement(ProductDetailExperienceBase, {
        product: { id: "p1", name: "Mavi Elbise", slug: "mavi-elbise", brand: "Acme Marka", price: "100 TL", priceAmount: 100, imageUrl: null, images: [], description: "", category: "Giyim", stockQuantity: 5, stockStatus: "Stokta", variants: [], badgeTag: null, oldPriceAmount: null, fulfillmentRegion: null, metadata: {} },
        images: [],
        storeName: "Test Magaza",
        storeSlug: "test-magaza",
        storeUrl: "https://vixrex.com/v/test-magaza",
        productSlug: "mavi-elbise",
        detailFacts: [],
      } as never),
    );
    expect(urunHtml).toContain("Ürün fiyat, stok ve satış bilgileri Test Magaza işletmesine aittir; markalar kendi hak sahiplerinindir.");
    expect(urunHtml).toContain("/telif-bildirimi?kapsam=single_image&amp;hedef=");
    expect(urunHtml).toContain("marka=Acme%20Marka");
    expect(urunHtml).toContain("Marka / Görsel Hak Sahibi Bildirimi");
  });

  it("varyantli ve esnaf fotografli urunde kismi telif kaldirmasinda variants.imageUrls ve gorselKaynaklari temizlenir, esnaf fotografi korunur", async () => {
    const hash = "555555555555555555555555";
    const r2Key = `_shared/products/fatura/u-${hash}.jpg`;
    const sharedUrl = `https://cdn.vixrex.com/${r2Key}`;
    const esnafFoto = "https://cdn.vixrex.com/magaza/urunler/esnaf-cekim.jpg";
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true, user_id: "u1" }],
      products: [
        {
          id: "p-var-1",
          store_id: "s1",
          slug: "varyantli-urun",
          image_urls: [sharedUrl, esnafFoto],
          variants: [
            { id: "v1", options: { color: "Kırmızı" }, imageUrls: [sharedUrl, esnafFoto] },
            { id: "v2", options: { color: "Mavi" }, imageUrls: [sharedUrl] },
          ],
          is_visible: true,
          fatura_kanit: {
            kaynakSayfa: "https://uretici.com/urun-var",
            gorselKaynaklari: [
              {
                depoUrl: sharedUrl,
                kaynakGorsel: "https://uretici.com/kirmizi.jpg",
                kaynakSayfa: "https://uretici.com/urun-var",
                kaynakAlanAdi: "uretici.com",
                kayitTarihi: "2026-12-20T10:00:00.000Z",
              },
            ],
          },
        },
      ],
      listResult: [
        {
          id: "req-var-1",
          tracking_code: "VXR-TLF-20261223-VAR001",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 777",
          scope: "single_image",
          target_url: sharedUrl,
          target_domain: "uretici.com",
          target_r2_key: r2Key,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-23T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const fetcher = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(
      mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient,
      {
        requestId: "req-var-1",
        karar: "approved",
        yoneticiEposta: "xpodiumyours@gmail.com",
        fetcher,
      },
    );

    expect(sonuc.durum).toBe("approved");
    expect(sonuc.affectedProductCount).toBe(1);
    expect(mock.products[0].image_urls).toEqual([esnafFoto]);
    expect(mock.products[0].is_visible).toBe(true);
    expect(mock.products[0].variants).toEqual([
      { id: "v1", options: { color: "Kırmızı" }, imageUrls: [esnafFoto] },
      { id: "v2", options: { color: "Mavi" }, imageUrls: [] },
    ]);
    const guncelKanit = mock.products[0].fatura_kanit as Record<string, unknown>;
    expect(guncelKanit.gorselKaynaklari).toEqual([]);
    expect((guncelKanit.telifKaldirma as Record<string, unknown>).takipKodu).toBe(
      "VXR-TLF-20261223-VAR001",
    );
  });

  it("tam kaldirmada sitemap, besleme onbellek etiketleri ve Merchant silme yardimcisi tetiklenir", async () => {
    const hash = "666666666666666666666666";
    const r2Key = `_shared/products/fatura/u-${hash}.jpg`;
    const sharedUrl = `https://cdn.vixrex.com/${r2Key}`;
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true, user_id: "u1", google_store_code: "VIXREX-00000001" }],
      products: [
        {
          id: "p-del-1",
          store_id: "s1",
          slug: "silinen-urun",
          image_urls: [sharedUrl],
          variants: [
            { id: "v1", options: { size: "S" }, imageUrls: [sharedUrl] },
            { id: "v2", options: { size: "M" }, imageUrls: [sharedUrl] },
          ],
          metadata: { lunaInvoice: true },
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/silinen" },
        },
      ],
      listResult: [
        {
          id: "req-del-1",
          tracking_code: "VXR-TLF-20261223-DEL001",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 888",
          scope: "single_image",
          target_url: sharedUrl,
          target_domain: "uretici.com",
          target_r2_key: r2Key,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-23T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    const deleteMerchantMock = vi.fn(async () => ({ skipped: false, attempted: 2, deleted: 2 }));
    const syncMerchantMock = vi.fn(async () => ({ attempted: 0, synced: 0 }));
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: syncMerchantMock,
      deleteProductsFromGoogleMerchantFromEnv: deleteMerchantMock,
    }));
    const revalidatePathMock = vi.fn();
    const revalidateTagMock = vi.fn();
    vi.doMock("next/cache", () => ({
      revalidatePath: revalidatePathMock,
      revalidateTag: revalidateTagMock,
    }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const fetcher = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(
      mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient,
      {
        requestId: "req-del-1",
        karar: "approved",
        yoneticiEposta: "xpodiumyours@gmail.com",
        fetcher,
      },
    );

    expect(sonuc.durum).toBe("approved");
    expect(mock.products[0].is_visible).toBe(false);
    expect(revalidatePathMock).toHaveBeenCalledWith("/v/magaza");
    expect(revalidatePathMock).toHaveBeenCalledWith("/v/magaza/urun/silinen-urun");
    expect(revalidatePathMock).toHaveBeenCalledWith("/sitemap.xml");
    expect(revalidatePathMock).toHaveBeenCalledWith("/sitemap-yerel.xml");
    expect(revalidatePathMock).toHaveBeenCalledWith("/llms-full.txt");
    expect(revalidatePathMock).toHaveBeenCalledWith("/feeds/merchant.xml");
    expect(revalidatePathMock).toHaveBeenCalledWith("/feeds/products.json");
    expect(revalidateTagMock).toHaveBeenCalledWith("public-product-feed", { expire: 0 });
    expect(revalidateTagMock).toHaveBeenCalledWith("store-magaza", { expire: 0 });
    expect(revalidateTagMock).toHaveBeenCalledWith("products-magaza", { expire: 0 });
    expect(revalidateTagMock).toHaveBeenCalledWith("product-magaza-silinen-urun", { expire: 0 });
    expect(deleteMerchantMock).toHaveBeenCalledTimes(1);
    expect(deleteMerchantMock).toHaveBeenCalledWith({
      store: { id: "s1", google_store_code: "VIXREX-00000001" },
      products: [
        {
          id: "p-del-1",
          storeId: "s1",
          variants: [
            { id: "v1", options: { size: "S" }, imageUrls: [] },
            { id: "v2", options: { size: "M" }, imageUrls: [] },
          ],
          metadata: { lunaInvoice: true },
        },
      ],
    });
  });

  it("deleteProductsFromGoogleMerchantFromEnv env yoksa sessizce skipped doner, aktifse 404 dahil DELETE yapar", async () => {
    vi.doUnmock("@/lib/googleMerchantLocalInventory");
    vi.resetModules();
    const {
      deleteProductsFromGoogleMerchantFromEnv,
      encodeMerchantProductIdBase64Url,
    } = await import("@/lib/googleMerchantLocalInventory");

    const fetchMock = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);

    const bosSonuc = await deleteProductsFromGoogleMerchantFromEnv({
      store: { id: "aabbccdd-1111-4222-8333-444455556666" },
      products: [{ id: "prod-1" }],
      env: {} as NodeJS.ProcessEnv,
    });
    expect(bosSonuc).toEqual({ skipped: true, attempted: 0, deleted: 0 });
    expect(fetchMock).not.toHaveBeenCalled();

    const silmeSonuc = await deleteProductsFromGoogleMerchantFromEnv({
      store: { id: "aabbccdd-1111-4222-8333-444455556666", google_store_code: "VIXREX-AABBCCDD" },
      products: [
        {
          id: "prod-1",
          variants: [
            { id: "v1", options: { size: "S" } },
            { id: "v2", options: { size: "M" } },
          ],
        },
      ],
      env: {
        GOOGLE_MERCHANT_ACCESS_TOKEN: "test-token",
        GOOGLE_MERCHANT_ACCOUNT_ID: "123456",
        GOOGLE_MERCHANT_DATA_SOURCE: "accounts/123456/dataSources/999",
      } as unknown as NodeJS.ProcessEnv,
    });

    expect(silmeSonuc).toEqual({ skipped: false, attempted: 2, deleted: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [ilkUrl, ilkInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(ilkInit.method).toBe("DELETE");
    expect(ilkInit.signal).toBeDefined();
    expect(ilkUrl).toContain(
      `https://merchantapi.googleapis.com/products/v1/accounts/123456/productInputs/${encodeMerchantProductIdBase64Url("tr~TR~VIXREX-AABBCCDD-prod-1-v1")}`,
    );
  });

  it("telif-bildirimi, legal/terms yedegi ve privacy sayfasi guncel sure ve kaynak kaydi metnini render eder", async () => {
    const React = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    vi.doMock("next/navigation", () => ({
      notFound: vi.fn(),
    }));
    vi.doMock("@/components/legal/TelifBildirimiClient", () => ({
      TelifBildirimiClient: () => React.createElement("div", { "data-testid": "telif-form" }),
    }));
    vi.doMock("@/lib/supabase", () => ({
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
            in: () => ({
              eq: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
      },
    }));

    const { default: TelifBildirimiPage } = await import("@/app/(site)/telif-bildirimi/page");
    const { default: LegalTypePage } = await import("@/app/legal/[type]/page");
    const { default: PrivacyPage } = await import("@/app/privacy/page");

    const telifHtml = renderToStaticMarkup(React.createElement(TelifBildirimiPage));
    expect(telifHtml).toContain("en geç 48 saat");
    expect(telifHtml).not.toContain("48 saat / 3 gün");
    expect(telifHtml).toContain("kaynak kayıtlarıyla eşleştirilerek sonuçlandırılır");

    const termsHtml = renderToStaticMarkup(
      await LegalTypePage({ params: Promise.resolve({ type: "terms" }) }),
    );
    expect(termsHtml).toContain("11. Telif ve Katalog Görseli Uyar-Kaldır Bildirimi");
    expect(termsHtml).toContain("en geç 48 saat");
    expect(termsHtml).toContain("Sürüm: terms-2026-12-24");
    expect(termsHtml).not.toContain("17. Telif");
    expect(termsHtml).not.toContain("48 saat / 3 gün");

    const privacyHtml = renderToStaticMarkup(React.createElement(PrivacyPage));
    expect(privacyHtml).toContain(
      "yalnızca görselin alındığı açık kaynak sayfa adresi, alan adı ve kayıt zamanı sistem kaydı olarak tutulur",
    );
  });

  it("variants null, skaler ve bozuk elemanli oldugunda ve fatura_kanit null iken kaldirma cokmeden calisir", async () => {
    const hash = "777777777777777777777777";
    const r2Key = `_shared/products/fatura/u-${hash}.jpg`;
    const sharedUrl = `https://cdn.vixrex.com/${r2Key}`;
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true, user_id: "u1" }],
      products: [
        {
          id: "p-null-var",
          store_id: "s1",
          slug: "null-var",
          image_urls: [sharedUrl],
          variants: null,
          is_visible: true,
          fatura_kanit: null,
        },
        {
          id: "p-scalar-var",
          store_id: "s1",
          slug: "scalar-var",
          image_urls: [sharedUrl],
          variants: "bozuk",
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/scalar" },
        },
        {
          id: "p-malformed-var",
          store_id: "s1",
          slug: "malformed-var",
          image_urls: [sharedUrl],
          variants: [null, { imageUrls: 123 }],
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/malformed" },
        },
      ],
      listResult: [
        {
          id: "req-neg-var",
          tracking_code: "VXR-TLF-20261223-NEG001",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 555",
          scope: "single_image",
          target_url: sharedUrl,
          target_domain: "uretici.com",
          target_r2_key: r2Key,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-23T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const fetcher = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const sonuc = await telifBasvurusuSonuclandir(
      mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient,
      {
        requestId: "req-neg-var",
        karar: "approved",
        yoneticiEposta: "xpodiumyours@gmail.com",
        fetcher,
      },
    );

    expect(sonuc.durum).toBe("approved");
    expect(sonuc.affectedProductCount).toBe(3);
    for (const urun of mock.products) {
      expect(urun.image_urls).toEqual([]);
      expect(urun.is_visible).toBe(false);
    }
    expect(mock.products[0].variants).toBeNull();
    expect(mock.products[1].variants).toBe("bozuk");
    expect(mock.products[2].variants).toEqual([null, { imageUrls: 123 }]);
    const nullKanit = mock.products[0].fatura_kanit as Record<string, unknown>;
    expect(nullKanit.gorselDurumu).toBe("gorsel-yok");
    expect((nullKanit.telifKaldirma as Record<string, unknown>).takipKodu).toBe("VXR-TLF-20261223-NEG001");
  });

  it("R2 gorseli yalniz variants[0].imageUrls icindeyken basvuru target_r2_key bulur ve sonuclandirma varyanttan temizler", async () => {
    const hash = "888888888888888888888888";
    const r2Key = `_shared/products/fatura/u-${hash}.jpg`;
    const sharedUrl = `https://cdn.vixrex.com/${r2Key}`;
    const esnafFoto = "https://cdn.vixrex.com/magaza/urunler/esnaf-ana.jpg";
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true, user_id: "u1" }],
      products: [
        {
          id: "p-only-var",
          store_id: "s1",
          slug: "urun-varyant-tek",
          image_urls: [esnafFoto],
          variants: [
            { id: "v1", options: { color: "Siyah" }, imageUrls: [sharedUrl] },
          ],
          is_visible: true,
          fatura_kanit: {
            kaynakSayfa: "https://uretici.com/urun-varyant-tek",
            gorselKaynaklari: [
              {
                depoUrl: sharedUrl,
                kaynakGorsel: "https://uretici.com/siyah.jpg",
                kaynakSayfa: "https://uretici.com/urun-varyant-tek",
              },
            ],
          },
        },
      ],
    });
    vi.doMock("@/lib/googleMerchantLocalInventory", () => ({
      syncStorePublishedCatalogToMerchant: vi.fn(async () => ({ attempted: 0, synced: 0 })),
      deleteProductsFromGoogleMerchantFromEnv: vi.fn(async () => ({ skipped: true, attempted: 0, deleted: 0 })),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const { telifBasvurusuOlustur, telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const olusan = await telifBasvurusuOlustur(
      mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient,
      {
        requesterName: "Marka Sahibi",
        requesterRole: "brand_owner",
        requesterEmail: "hak@uretici.com",
        requesterPhone: "5551112233",
        brandName: "Uretici Marka",
        ownershipProof: "Tescil no 321",
        scope: "single_image",
        targetUrl: "https://vixrex.com/v/magaza/urun/urun-varyant-tek",
        goodFaithDeclared: true,
      },
    );

    expect(mock.inserts.length).toBe(1);
    expect(mock.inserts[0].payload.target_r2_key).toBe(r2Key);
    expect(olusan.target_r2_key).toBe(r2Key);

    const bekleyenMock = createAdminMock({
      stores: mock.stores,
      products: mock.products,
      listResult: [
        {
          ...(mock.inserts[0].payload as Record<string, unknown>),
          id: "req-only-var",
        },
      ],
    });
    const fetcher = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
    const sonuc = await telifBasvurusuSonuclandir(
      bekleyenMock.admin as unknown as import("@supabase/supabase-js").SupabaseClient,
      {
        requestId: "req-only-var",
        karar: "approved",
        yoneticiEposta: "xpodiumyours@gmail.com",
        fetcher,
      },
    );

    expect(sonuc.durum).toBe("approved");
    expect(sonuc.affectedProductCount).toBe(1);
    expect(bekleyenMock.products[0].image_urls).toEqual([esnafFoto]);
    expect(bekleyenMock.products[0].is_visible).toBe(true);
    expect(bekleyenMock.products[0].variants).toEqual([
      { id: "v1", options: { color: "Siyah" }, imageUrls: [] },
    ]);
    expect((bekleyenMock.products[0].fatura_kanit as Record<string, unknown>).gorselKaynaklari).toEqual([]);
  });

  it("Google Merchant DELETE HTTP 500 ve ag hatasi firlattiginda fail-soft calisir ve telif kaldirma akisini cokertmez", async () => {
    vi.doUnmock("@/lib/googleMerchantLocalInventory");
    vi.resetModules();

    const fetch500 = vi.fn(async () => new Response("server error", { status: 500 }));
    vi.stubGlobal("fetch", fetch500);
    const { deleteProductsFromGoogleMerchantFromEnv } = await import("@/lib/googleMerchantLocalInventory");

    const env = {
      GOOGLE_MERCHANT_ACCESS_TOKEN: "test-token",
      GOOGLE_MERCHANT_ACCOUNT_ID: "123456",
      GOOGLE_MERCHANT_DATA_SOURCE: "accounts/123456/dataSources/999",
    } as unknown as NodeJS.ProcessEnv;

    const sonuc500 = await deleteProductsFromGoogleMerchantFromEnv({
      store: { id: "aabbccdd-1111-4222-8333-444455556666" },
      products: [{ id: "prod-500" }],
      env,
    });
    expect(sonuc500).toEqual({ skipped: false, attempted: 1, deleted: 0 });

    const fetchAgHatasi = vi.fn(() => Promise.reject(new Error("network")));
    vi.stubGlobal("fetch", fetchAgHatasi);

    const sonucAg = await deleteProductsFromGoogleMerchantFromEnv({
      store: { id: "aabbccdd-1111-4222-8333-444455556666" },
      products: [{ id: "prod-net" }],
      env,
    });
    expect(sonucAg).toEqual({ skipped: false, attempted: 1, deleted: 0 });

    const hash = "999999999999999999999999";
    const r2Key = `_shared/products/fatura/u-${hash}.jpg`;
    const sharedUrl = `https://cdn.vixrex.com/${r2Key}`;
    const mock = createAdminMock({
      stores: [{ id: "s1", slug: "magaza", is_published: true, user_id: "u1" }],
      products: [
        {
          id: "p-fail-soft",
          store_id: "s1",
          slug: "fail-soft-urun",
          image_urls: [sharedUrl],
          variants: [],
          metadata: {},
          is_visible: true,
          fatura_kanit: { kaynakSayfa: "https://uretici.com/fail-soft" },
        },
      ],
      listResult: [
        {
          id: "req-fail-soft",
          tracking_code: "VXR-TLF-20261223-FS001",
          requester_name: "Marka Sahibi",
          requester_role: "brand_owner",
          requester_email: "hak@uretici.com",
          requester_phone: "5551112233",
          brand_name: "Uretici Marka",
          ownership_proof: "Tescil no 111",
          scope: "single_image",
          target_url: sharedUrl,
          target_domain: "uretici.com",
          target_r2_key: r2Key,
          good_faith_declared: true,
          reporter_ip_hash: null,
          status: "pending",
          decision_note: null,
          resolved_by_email: null,
          affected_product_count: 0,
          created_at: "2026-12-23T10:00:00.000Z",
          resolved_at: null,
        },
      ],
    });
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
    process.env.GOOGLE_MERCHANT_ACCESS_TOKEN = "test-token";
    process.env.GOOGLE_MERCHANT_ACCOUNT_ID = "123456";
    process.env.GOOGLE_MERCHANT_DATA_SOURCE = "accounts/123456/dataSources/999";
    process.env.R2_ACCOUNT_ID = "hesap1";
    process.env.R2_ACCESS_KEY_ID = "ak";
    process.env.R2_SECRET_ACCESS_KEY = "sk";
    process.env.R2_BUCKET_NAME = "kova";
    process.env.R2_PUBLIC_URL = "https://cdn.vixrex.com";
    delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

    const r2Fetcher = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
    const { telifBasvurusuSonuclandir } = await import("@/lib/telifKalkani");
    const akisSonucu = await telifBasvurusuSonuclandir(
      mock.admin as unknown as import("@supabase/supabase-js").SupabaseClient,
      {
        requestId: "req-fail-soft",
        karar: "approved",
        yoneticiEposta: "xpodiumyours@gmail.com",
        fetcher: r2Fetcher,
      },
    );

    expect(akisSonucu.durum).toBe("approved");
    expect(akisSonucu.affectedProductCount).toBe(1);
    expect(mock.products[0].is_visible).toBe(false);
  });

});

