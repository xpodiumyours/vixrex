"use client";

import { supabase } from "@/lib/supabase";
import { taslagiOku } from "@/lib/landingAsistanAkisi";

/**
 * PR3-C11: Hesap sonrası yerel landing başlangıcını
 * owner_flow_states + tek active conversation'a idempotent aktarır.
 * Tekrar çağrı aynı sonucu üretir (client_message_id ile).
 */
export async function importLandingFlowStateIfNeeded(): Promise<void> {
  const taslak = taslagiOku() as Record<string, unknown>;
  if (!taslak || Object.keys(taslak).length === 0) return;

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return;

  const hasName = Boolean(String(taslak["name"] ?? "").trim());
  const hasWhatsapp = Boolean(String(taslak["whatsapp"] ?? "").trim());
  const hasLocation = ["address", "province_name", "district_name"].some((key) =>
    Boolean(String(taslak[key] ?? "").trim()),
  );
  const currentStep = !hasName
    ? "name"
    : !hasWhatsapp
      ? "whatsapp"
      : !hasLocation
        ? "location"
        : "legal";
  const clientMessageId = `landing-import-${session.user.id}-${hasName ? "name" : "empty"}`;
  const messageText = hasName ? `Landing başlangıç: ${String(taslak["name"])}` : "Landing başlangıç";

  const { error } = await supabase.rpc("import_landing_flow_state", {
    p_flow_type: "create",
    p_selected_template: null,
    p_current_step: currentStep,
    p_client_message_id: clientMessageId,
    p_message_text: messageText,
  });

  if (error) {
    if (!error.message.includes("already") && !error.message.includes("duplicate")) {
      console.warn("[ownerFlowImport] import failed", error.message);
    }
  }
}
