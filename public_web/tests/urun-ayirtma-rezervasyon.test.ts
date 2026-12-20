import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProductCommercePanel, { holdErrorMessage } from "../src/components/ProductCommercePanel";
import VitrinCartDock from "../src/components/VitrinCartDock";

const {
  mockAnonRpc,
  mockAdminRpc,
  mockVerifyRecaptchaToken,
  mockGetSupabaseAdmin,
  mockGetClientIp,
  mockFingerprintClient,
} = vi.hoisted(() => ({
  mockAnonRpc: vi.fn(),
  mockAdminRpc: vi.fn(),
  mockVerifyRecaptchaToken: vi.fn(),
  mockGetSupabaseAdmin: vi.fn(),
  mockGetClientIp: vi.fn(),
  mockFingerprintClient: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: mockAnonRpc },
}));

vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: mockGetSupabaseAdmin,
}));

vi.mock("@/lib/rentDemoSecurity", () => ({
  getClientIp: mockGetClientIp,
  fingerprintClient: mockFingerprintClient,
}));

vi.mock("@/lib/recaptchaServer", () => ({
  verifyRecaptchaToken: (...args: unknown[]) => mockVerifyRecaptchaToken(...args),
}));

import { POST } from "@/app/api/create-booking/route";

const tableMigrationSql = readFileSync(
  resolve(__dirname, "../../supabase/migrations/20261121224000_urun_ayirtma_rezervasyon.sql"),
  "utf8",
);
const securityMigrationSql = readFileSync(
  resolve(__dirname, "../../supabase/migrations/20261122103000_product_hold_guvenlik_ve_bildirim.sql"),
  "utf8",
);
const commercePanelSource = readFileSync(
  resolve(__dirname, "../src/components/ProductCommercePanel.tsx"),
  "utf8",
);

function makeRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/create-booking", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

const validHoldBody = {
  kind: "product_hold",
  storeSlug: "kadikoy-butik",
  productSlug: "keten-gomlek",
  customerName: "Ahmet Demir",
  customerPhone: "05551112233",
  customerNotes: "AkÅŸam 18 gibi alacaÄŸÄ±m",
  variantKey: "M / Mavi",
  quantity: 2,
  recaptchaToken: "valid-recaptcha-token",
};

const validServiceBody = {
  storeSlug: "kadikoy-butik",
  customerName: "AyÅŸe YÄ±lmaz",
  customerPhone: "05551234567",
  customerNotes: "",
  serviceTitle: "SaÃ§ kesimi",
  servicePrice: "350 TL",
  serviceDuration: 30,
  appointmentTime: "2026-11-22T10:00:00.000Z",
  recaptchaToken: "valid-recaptcha-token",
};

describe("ÃœrÃ¼n ayÄ±rtma (2 saat stok kilidi) SQL sÃ¶zleÅŸmesi", () => {
  it("appointments tablosunu bozmadan reservation_kind, product_id, variant_key, quantity ekler ve kÄ±smi indeks tanÄ±mlar", () => {
    expect(tableMigrationSql).toContain("ADD COLUMN IF NOT EXISTS reservation_kind text NOT NULL DEFAULT 'service'");
    expect(tableMigrationSql).toContain("CHECK (reservation_kind IN ('service', 'product_hold'))");
    expect(tableMigrationSql).toContain("ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id) ON DELETE SET NULL");
    expect(tableMigrationSql).toContain("ADD COLUMN IF NOT EXISTS variant_key text");
    expect(tableMigrationSql).toContain("CHECK (quantity IS NULL OR quantity BETWEEN 1 AND 10)");
    expect(tableMigrationSql).toContain("CREATE INDEX IF NOT EXISTS idx_appointments_product_hold_active");
    expect(tableMigrationSql).toContain("WHERE reservation_kind = 'product_hold' AND product_id IS NOT NULL");
    expect(tableMigrationSql).not.toMatch(/DROP\s+COLUMN/i);
  });

  it("eÅŸzamanlÄ± stok kilidini FOR UPDATE OF p ile korur, sÃ¼resi dolmamÄ±ÅŸ kilitleri sayar ve STOCK_UNAVAILABLE fÄ±rlatÄ±r", () => {
    expect(securityMigrationSql).toContain("SECURITY DEFINER");
    expect(securityMigrationSql).toContain("SET search_path = pg_catalog, public, extensions");
    expect(securityMigrationSql).toContain("FOR UPDATE OF p");
    expect(securityMigrationSql).toContain("a.expires_at > now()");
    expect(securityMigrationSql).toContain("a.status IN ('pending', 'confirmed')");
    expect(securityMigrationSql).toContain("RAISE EXCEPTION 'STOCK_UNAVAILABLE'");
    expect(securityMigrationSql).toContain("RAISE EXCEPTION 'DAILY_LIMIT_EXCEEDED'");
    expect(securityMigrationSql).toContain("RAISE EXCEPTION 'INVALID_HOLD_INPUT'");
    expect(securityMigrationSql).toContain("RAISE EXCEPTION 'PRODUCT_NOT_FOUND'");
    expect(securityMigrationSql).toContain("now() + interval '2 hours'");
    expect(securityMigrationSql).toContain("gen_random_bytes(16)");
    expect(securityMigrationSql).toContain("sha256(");
  });

  it("ad ve telefon/not uzunluÄŸunu char_length ile sÄ±nÄ±rlar, gÃ¼nlÃ¼k limiti yalnÄ±z product_hold satÄ±rlarÄ±na uygular ve maÄŸaza sahibini seÃ§er", () => {
    expect(securityMigrationSql).toContain("char_length(v_customer_name) NOT BETWEEN 2 AND 120");
    expect(securityMigrationSql).toContain("char_length(v_customer_phone) NOT BETWEEN 7 AND 32");
    expect(securityMigrationSql).toContain("char_length(v_customer_notes) > 240");
    expect(securityMigrationSql).toMatch(
      /WHERE customer_phone = v_customer_phone\s+AND reservation_kind = 'product_hold'/,
    );
    expect(securityMigrationSql).toContain("s.user_id");
    expect(securityMigrationSql).toContain("s.name");
  });

  it("anon/authenticated EXECUTE yetkisini kaldÄ±rÄ±r, yalnÄ±zca service_role'e EXECUTE verir ve tablo-seviyesi sÄ±zÄ±ntÄ± yaratmaz", () => {
    expect(securityMigrationSql).toMatch(
      /REVOKE ALL ON FUNCTION public\.create_product_hold\([^)]+\) FROM PUBLIC, anon, authenticated;/i,
    );
    expect(securityMigrationSql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.create_product_hold\([^)]+\) TO service_role;/i,
    );
    expect(securityMigrationSql).not.toMatch(
      /GRANT EXECUTE ON FUNCTION public\.create_product_hold\([^)]+\) TO[^;]*\b(anon|authenticated)\b/i,
    );
    expect(securityMigrationSql).not.toMatch(/GRANT\s+(ALL|SELECT|INSERT|UPDATE|DELETE|TRUNCATE|MAINTAIN|REFERENCES|TRIGGER)\s+ON\s+TABLE/i);
    expect(securityMigrationSql).not.toMatch(/GRANT\b[^\n;]*\b(TRUNCATE|MAINTAIN|REFERENCES|TRIGGER)\b/i);
  });

  it("appointments kaydÄ±ndan sonra esnaf iÃ§in notification_inbox satÄ±rÄ± ekler ve Ã§akÄ±ÅŸmayÄ± yutar", () => {
    expect(securityMigrationSql).toContain("INSERT INTO public.notification_inbox");
    expect(securityMigrationSql).toContain("IF v_store_user_id IS NOT NULL");
    expect(securityMigrationSql).toContain("'product_hold:' || v_appt_id::text");
    expect(securityMigrationSql).toContain("ON CONFLICT (user_id, id) DO NOTHING");
    expect(securityMigrationSql).toContain("left('Yeni urun ayirtma: ' || v_product.name, 160)");
    expect(securityMigrationSql).toContain("'product_hold'");
    expect(securityMigrationSql).toMatch(
      /INSERT INTO public\.appointments[\s\S]*INSERT INTO public\.notification_inbox/,
    );
  });
});

describe("POST /api/create-booking â€” product_hold ve service uyumluluÄŸu", () => {
  let holdRpcResult: { data: unknown; error: { message: string } | null };
  let rateLimitAllowed: boolean;

  beforeEach(() => {
    vi.clearAllMocks();
    holdRpcResult = { data: null, error: null };
    rateLimitAllowed = true;

    mockGetSupabaseAdmin.mockReturnValue({ rpc: mockAdminRpc });
    mockGetClientIp.mockReturnValue("203.0.113.7");
    mockFingerprintClient.mockReturnValue("fp-test");

    mockAdminRpc.mockImplementation(async (name: string) => {
      if (name === "consume_assistant_request") {
        return {
          data: [{ allowed: rateLimitAllowed, retry_after_seconds: rateLimitAllowed ? 0 : 120 }],
          error: null,
        };
      }
      return holdRpcResult;
    });
  });

  it("geÃ§ersiz JSON gÃ¶vdesinde 400 dÃ¶ner", async () => {
    const response = await POST(
      new Request("http://localhost/api/create-booking", {
        method: "POST",
        body: "{bozuk-json",
      }),
    );
    expect(response.status).toBe(400);
    expect(mockAnonRpc).not.toHaveBeenCalled();
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("tanÄ±msÄ±z veya desteklenmeyen kind deÄŸerinde 400 dÃ¶ner", async () => {
    const response = await POST(makeRequest({ ...validHoldBody, kind: "unknown_kind" }));
    expect(response.status).toBe(400);
    expect(mockAnonRpc).not.toHaveBeenCalled();
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("productSlug, customerName veya customerPhone eksikse 400 dÃ¶ner ve RPC Ã§aÄŸrÄ±lmaz", async () => {
    for (const missingField of ["storeSlug", "productSlug", "customerName", "customerPhone"] as const) {
      const payload = { ...validHoldBody } as Record<string, unknown>;
      delete payload[missingField];
      const response = await POST(makeRequest(payload));
      expect(response.status).toBe(400);
    }
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("quantity 1..10 aralÄ±ÄŸÄ± dÄ±ÅŸÄ±nda veya tam sayÄ± deÄŸilse 400 dÃ¶ner", async () => {
    for (const badQty of [0, -1, 11, 1.5, "2", null]) {
      const response = await POST(makeRequest({ ...validHoldBody, quantity: badQty }));
      expect(response.status).toBe(400);
    }
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("kÄ±sa/uzun telefon, kÄ±sa/uzun ad veya 240 karakteri aÅŸan not 400 dÃ¶ner ve RPC Ã§aÄŸrÄ±lmaz", async () => {
    const gecersizler: Record<string, unknown>[] = [
      { customerPhone: "123456" },
      { customerPhone: "1".repeat(33) },
      { customerName: "A" },
      { customerName: "A".repeat(121) },
      { customerNotes: "a".repeat(241) },
    ];

    for (const gecersiz of gecersizler) {
      const response = await POST(makeRequest({ ...validHoldBody, ...gecersiz }));
      expect(response.status).toBe(400);
    }
    expect(mockVerifyRecaptchaToken).not.toHaveBeenCalled();
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("recaptchaToken eksikse 403 dÃ¶ner ve verifyRecaptchaToken/RPC Ã§aÄŸrÄ±lmaz", async () => {
    const payload = { ...validHoldBody } as Record<string, unknown>;
    delete payload.recaptchaToken;
    const response = await POST(makeRequest(payload));
    expect(response.status).toBe(403);
    expect(mockVerifyRecaptchaToken).not.toHaveBeenCalled();
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("reCAPTCHA doÄŸrulamasÄ± baÅŸarÄ±sÄ±z olursa 403 dÃ¶ner ve RPC Ã§aÄŸrÄ±lmaz", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: false, error: "Score too low" });
    const response = await POST(makeRequest(validHoldBody));
    expect(response.status).toBe(403);
    expect(mockVerifyRecaptchaToken).toHaveBeenCalledWith("valid-recaptcha-token", "booking_create");
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("IP oran sÄ±nÄ±rÄ± allowed=false dÃ¶ndÃ¼rdÃ¼ÄŸÃ¼nde 429 verir ve create_product_hold Ã§aÄŸrÄ±lmaz", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    rateLimitAllowed = false;

    const response = await POST(makeRequest(validHoldBody));

    expect(response.status).toBe(429);
    expect(mockAdminRpc).toHaveBeenCalledWith("consume_assistant_request", {
      p_client_key: "product_hold:ip:fp-test",
      p_max_requests: 8,
      p_window_seconds: 3600,
    });
    expect(mockAdminRpc).not.toHaveBeenCalledWith("create_product_hold", expect.anything());
  });

  it("IP parmak izini istemci IP'sinden Ã¼retip oran sÄ±nÄ±rÄ± anahtarÄ±nda kullanÄ±r", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    holdRpcResult = { data: { appointment_id: "hold-uuid-1" }, error: null };

    const response = await POST(makeRequest(validHoldBody));

    expect(response.status).toBe(200);
    expect(mockGetClientIp).toHaveBeenCalledTimes(1);
    expect(mockFingerprintClient).toHaveBeenCalledWith("203.0.113.7");
    expect(mockAdminRpc).toHaveBeenCalledWith("consume_assistant_request", {
      p_client_key: "product_hold:ip:fp-test",
      p_max_requests: 8,
      p_window_seconds: 3600,
    });
  });

  it("getSupabaseAdmin hata verirse 503 dÃ¶ner ve create_product_hold Ã§aÄŸrÄ±lmaz", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    mockGetSupabaseAdmin.mockImplementation(() => {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");
    });

    const response = await POST(makeRequest(validHoldBody));

    expect(response.status).toBe(503);
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("STOCK_UNAVAILABLE hatasÄ±nda 409 dÃ¶ner", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    holdRpcResult = { data: null, error: { message: "STOCK_UNAVAILABLE" } };

    const response = await POST(makeRequest(validHoldBody));
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.error.message).toContain("STOCK_UNAVAILABLE");
  });

  it("DAILY_LIMIT_EXCEEDED hatasÄ±nda 429 dÃ¶ner", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    holdRpcResult = { data: null, error: { message: "DAILY_LIMIT_EXCEEDED" } };

    const response = await POST(makeRequest(validHoldBody));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.error.message).toContain("DAILY_LIMIT_EXCEEDED");
  });

  it("PRODUCT_NOT_FOUND gibi diÄŸer RPC hatalarÄ±nda 400 dÃ¶ner", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    holdRpcResult = { data: null, error: { message: "PRODUCT_NOT_FOUND" } };

    const response = await POST(makeRequest(validHoldBody));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.message).toContain("PRODUCT_NOT_FOUND");
  });

  it("geÃ§erli product_hold isteÄŸinde create_product_hold RPC'sini admin istemciyle Ã§aÄŸÄ±rÄ±r ve 200 dÃ¶ner", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    holdRpcResult = {
      data: {
        appointment_id: "hold-uuid-1",
        token: "test-000001",
        expires_at: "2026-11-21T22:30:00.000Z",
      },
      error: null,
    };

    const response = await POST(makeRequest(validHoldBody));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockAdminRpc).toHaveBeenCalledWith("create_product_hold", {
      p_store_slug: "kadikoy-butik",
      p_product_slug: "keten-gomlek",
      p_customer_name: "Ahmet Demir",
      p_customer_phone: "05551112233",
      p_customer_notes: "AkÅŸam 18 gibi alacaÄŸÄ±m",
      p_variant_key: "M / Mavi",
      p_quantity: 2,
    });
    expect(mockAnonRpc).not.toHaveBeenCalled();
    expect(body.data).toEqual({
      appointment_id: "hold-uuid-1",
      token: "test-000001",
      expires_at: "2026-11-21T22:30:00.000Z",
    });
  });

  it("varsayÄ±lan service randevu akÄ±ÅŸÄ±nÄ± bozmaz", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    mockAnonRpc.mockResolvedValue({
      data: { appointment_id: "appt-1", token: "tok-1" },
      error: null,
    });

    const response = await POST(makeRequest(validServiceBody));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockAnonRpc).toHaveBeenCalledWith("create_appointment_request", {
      p_store_slug: "kadikoy-butik",
      p_customer_name: "AyÅŸe YÄ±lmaz",
      p_customer_phone: "05551234567",
      p_customer_notes: "",
      p_service_title: "SaÃ§ kesimi",
      p_service_price: "350 TL",
      p_service_duration: 30,
      p_appointment_time: "2026-11-22T10:00:00.000Z",
    });
    expect(mockAdminRpc).not.toHaveBeenCalled();
    expect(body.data).toEqual({ appointment_id: "appt-1", token: "tok-1" });
  });
});

describe("ProductCommercePanel Rafta AyÄ±rt UI sÃ¶zleÅŸmesi", () => {
  it("useRecaptcha ile hazirla ve executeRecaptcha kullanÄ±r, takip baÄŸlantÄ±sÄ± Ã¼retir ve sahte WhatsApp iddiasÄ± iÃ§ermez", () => {
    expect(commercePanelSource).toContain("useRecaptcha");
    expect(commercePanelSource).toContain("hazirla()");
    expect(commercePanelSource).toContain('executeRecaptcha("booking_create")');
    expect(commercePanelSource).toContain("Rafta Ayırt");
    expect(commercePanelSource).not.toContain("AdÄ±ma AyÄ±rt (2 Saat)");
    expect(commercePanelSource).toContain("/api/create-booking");
    expect(commercePanelSource).toContain('kind: "product_hold"');
    expect(commercePanelSource).toContain("/v/${storeSlug}/randevu/${holdSuccess.token}");
    expect(commercePanelSource).not.toMatch(/otomatik WhatsApp/i);
  });
});

describe("POST /api/create-booking â€” product_hold_batch ve birleÅŸik Rafta AyÄ±rtma Sepeti", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
  });

  it("2 ve 3. Ã¼rÃ¼nÃ¼ tek reCAPTCHA doÄŸrulamasÄ±yla rafta ayÄ±rtÄ±r ve her Ã¼rÃ¼n iÃ§in takip anahtarÄ± dÃ¶ner", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    mockAdminRpc
      .mockResolvedValueOnce({
        data: { allowed: true },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { appointment_id: "hold-1", token: "tok-urun-1", expires_at: "2026-12-19T12:00:00.000Z" },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { appointment_id: "hold-2", token: "tok-urun-2", expires_at: "2026-12-19T12:00:00.000Z" },
        error: null,
      });

    const response = await POST(
      makeRequest({
        kind: "product_hold_batch",
        storeSlug: "kadikoy-butik",
        customerName: "AyÅŸe YÄ±lmaz",
        customerPhone: "0555 123 45 67",
        customerNotes: "AkÅŸam uÄŸrayacaÄŸÄ±m",
        recaptchaToken: "valid-recaptcha-token",
        items: [
          { productSlug: "keten-gomlek", variantKey: "M", quantity: 1 },
          { productSlug: "pamuk-pantolon", variantKey: null, quantity: 2 },
        ],
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockVerifyRecaptchaToken).toHaveBeenCalledTimes(1);
    expect(mockAdminRpc).toHaveBeenCalledTimes(3);
    expect(mockAdminRpc).toHaveBeenNthCalledWith(2, "create_product_hold", {
      p_store_slug: "kadikoy-butik",
      p_product_slug: "keten-gomlek",
      p_customer_name: "AyÅŸe YÄ±lmaz",
      p_customer_phone: "0555 123 45 67",
      p_customer_notes: "AkÅŸam uÄŸrayacaÄŸÄ±m",
      p_variant_key: "M",
      p_quantity: 1,
    });
    expect(body.data.holds).toHaveLength(2);
    expect(body.data.holds[0].token).toBe("tok-urun-1");
    expect(body.data.holds[1].token).toBe("tok-urun-2");
    expect(body.data.partialError).toBeUndefined();
  });

  it("negatif: boÅŸ Ã¼rÃ¼n listesi veya 5'ten fazla Ã¼rÃ¼n iÃ§eren toplu ayÄ±rtma isteÄŸini 400 ile reddeder", async () => {
    const emptyRes = await POST(
      makeRequest({
        kind: "product_hold_batch",
        storeSlug: "kadikoy-butik",
        customerName: "AyÅŸe YÄ±lmaz",
        customerPhone: "05551234567",
        recaptchaToken: "valid-recaptcha-token",
        items: [],
      }),
    );
    expect(emptyRes.status).toBe(400);

    const sixItems = Array.from({ length: 6 }, (_, i) => ({
      productSlug: `urun-${i + 1}`,
      quantity: 1,
    }));
    const overflowRes = await POST(
      makeRequest({
        kind: "product_hold_batch",
        storeSlug: "kadikoy-butik",
        customerName: "AyÅŸe YÄ±lmaz",
        customerPhone: "05551234567",
        recaptchaToken: "valid-recaptcha-token",
        items: sixItems,
      }),
    );
    expect(overflowRes.status).toBe(400);
    expect(mockAdminRpc).not.toHaveBeenCalled();
  });

  it("kÄ±smi stok hatasÄ±nda ilk ayrÄ±lan Ã¼rÃ¼nÃ¼ korur ve partialError dÃ¶ner", async () => {
    mockVerifyRecaptchaToken.mockResolvedValue({ success: true, score: 0.9 });
    mockAdminRpc
      .mockResolvedValueOnce({
        data: { allowed: true },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { appointment_id: "hold-1", token: "tok-1", expires_at: "2026-12-19T12:00:00.000Z" },
        error: null,
      })
      .mockResolvedValueOnce({
        data: null,
        error: { message: "STOCK_UNAVAILABLE", code: "P0001" },
      });

    const response = await POST(
      makeRequest({
        kind: "product_hold_batch",
        storeSlug: "kadikoy-butik",
        customerName: "AyÅŸe YÄ±lmaz",
        customerPhone: "05551234567",
        recaptchaToken: "valid-recaptcha-token",
        items: [
          { productSlug: "keten-gomlek", quantity: 1 },
          { productSlug: "tukenen-kemer", quantity: 1 },
        ],
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.holds).toHaveLength(1);
    expect(body.data.partialError).toBe("STOCK_UNAVAILABLE");
    expect(holdErrorMessage(body.data.partialError)).toContain("yeterli stok kalmadı");
  });

  it("ProductCommercePanel Ã¼zerinde BeÄŸen butonu yoktur; tek ana buton Rafta AyÄ±rt vardÄ±r ve sepet/WhatsApp kutu butonu yoktur", () => {
    const html = renderToStaticMarkup(
      createElement(ProductCommercePanel, {
        storeSlug: "kadikoy-butik",
        productSlug: "keten-gomlek",
        productName: "Keten GÃ¶mlek",
        priceText: "750 TL",
        priceAmount: 750,
        imageUrl: null,
        stockQuantity: 4,
        selectedVariantId: null,
        selectedVariantText: "",
        variantSelectionPrompt: undefined,
        cartEnabled: true,
      }),
    );

    expect(html).not.toContain("BeÄŸen");
    expect(html).toContain("Rafta Ayırt");
    expect(html).not.toContain("Adımı Ayırt (2 Saat)");
    expect(html).not.toContain("AyÄ±rtma Sepetine Ekle");
    expect(html).not.toContain(">Sepete ekle<");

    const bosSepetHtml = renderToStaticMarkup(
      createElement(VitrinCartDock, {
        storeSlug: "kadikoy-butik",
        storeName: "KadÄ±kÃ¶y Butik",
        whatsappBaseUrl: "https://wa.me/905551112233",
        trackingEnabled: true,
      }),
    );
    expect(bosSepetHtml).toBe("");
  });
});

