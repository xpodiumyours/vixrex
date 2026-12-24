import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getClientIp } from "@/lib/rentDemoSecurity";

export const TRAFIK_IZ_SAKLAMA_AYI = 24;
const USER_AGENT_EN_UZUN = 512;

const GIZLI_ALAN_DESENI =
  /(token|secret|password|passwd|parola|sifre|authorization|auth|cookie|jwt|bearer|api[_-]?key|private[_-]?key|credential|session)/i;
const EN_FAZLA_DERINLIK = 3;

export interface TrafikIzGirdisi {
  action: string;
  storeId: string;
  ek?: Record<string, unknown>;
}

function temizDeger(deger: unknown, derinlik: number): unknown {
  if (derinlik > EN_FAZLA_DERINLIK) return undefined;
  if (Array.isArray(deger)) {
    return deger
      .map((oge) => temizDeger(oge, derinlik + 1))
      .filter((oge) => oge !== undefined);
  }
  if (deger && typeof deger === "object") {
    return Object.fromEntries(
      Object.entries(deger as Record<string, unknown>)
        .filter(([anahtar]) => !GIZLI_ALAN_DESENI.test(anahtar))
        .map(([anahtar, icDeger]) => [anahtar, temizDeger(icDeger, derinlik + 1)])
        .filter(([, icDeger]) => icDeger !== undefined)
    );
  }
  if (
    typeof deger === "string" ||
    typeof deger === "number" ||
    typeof deger === "boolean" ||
    deger === null
  ) {
    return deger;
  }
  return undefined;
}

function temizBaglam(ek: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!ek) return {};
  return (temizDeger(ek, 0) ?? {}) as Record<string, unknown>;
}

function gecerliPortCoz(ham: string | null | undefined): number | null {
  const temiz = String(ham ?? "").split(",")[0]?.trim() ?? "";
  if (!/^\d{1,5}$/.test(temiz)) return null;
  const sayi = Number(temiz);
  return Number.isInteger(sayi) && sayi >= 1 && sayi <= 65535 ? sayi : null;
}

function portBilgileriniCoz(request: Request): {
  sourcePort: number | null;
  destinationPort: number | null;
} {
  const sourcePort =
    gecerliPortCoz(request.headers.get("x-real-port")) ??
    gecerliPortCoz(request.headers.get("cf-connecting-port")) ??
    gecerliPortCoz(request.headers.get("x-client-port"));

  let destinationPort = gecerliPortCoz(request.headers.get("x-forwarded-port"));
  if (destinationPort === null) {
    try {
      const parsed = new URL(request.url);
      destinationPort =
        gecerliPortCoz(parsed.port) ??
        (parsed.protocol === "https:" ? 443 : parsed.protocol === "http:" ? 80 : null);
    } catch {
      destinationPort = null;
    }
  }
  return { sourcePort, destinationPort };
}

export async function trafikIzKaydet(
  request: Request,
  girdi: TrafikIzGirdisi
): Promise<void> {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;

  try {
    const ip = getClientIp(request);
    const { sourcePort, destinationPort } = portBilgileriniCoz(request);
    const userAgent = (request.headers.get("user-agent") ?? "").slice(
      0,
      USER_AGENT_EN_UZUN
    );
    const metadata = {
      ...temizBaglam(girdi.ek),
      ip,
      source_port: sourcePort,
      destination_port: destinationPort,
      user_agent: userAgent,
      recorded_at: new Date().toISOString(),
      retention_months: TRAFIK_IZ_SAKLAMA_AYI,
    };

    const { error } = await getSupabaseAdmin()
      .from("audit_logs")
      .insert({
        action: girdi.action,
        target_type: "store",
        target_id: girdi.storeId,
        metadata,
      });

    if (error) {
      console.error("[trafikIzKaydet] audit_logs insert failed:", error.message);
    }
  } catch (err) {
    console.error(
      "[trafikIzKaydet] traffic log failed:",
      err instanceof Error ? err.message : "unknown"
    );
  }
}
