import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getClientIp } from "@/lib/rentDemoSecurity";

export const TRAFIK_IZ_SAKLAMA_AYI = 24;
const USER_AGENT_EN_UZUN = 512;

const GIZLI_ALAN_DESENI = /(token|secret|password|parola|sifre|authorization|cookie)/i;

export interface TrafikIzGirdisi {
  action: string;
  storeId: string;
  ek?: Record<string, unknown>;
}

function temizBaglam(ek: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!ek) return {};
  return Object.fromEntries(
    Object.entries(ek).filter(([anahtar]) => !GIZLI_ALAN_DESENI.test(anahtar))
  );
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
    const userAgent = (request.headers.get("user-agent") ?? "").slice(
      0,
      USER_AGENT_EN_UZUN
    );
    const metadata = {
      ...temizBaglam(girdi.ek),
      ip,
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
