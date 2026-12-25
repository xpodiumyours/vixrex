import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { verifyTurnstileToken } from "@/lib/recaptchaServer";
import { fingerprintClient, getClientIp } from "@/lib/rentDemoSecurity";
const REPORT_LIMIT_PER_IP = 10;
const REPORT_LIMIT_WINDOW_SECONDS = 3600;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { articleId, reason, turnstileToken } = body;

    if (!articleId || !reason) {
      return NextResponse.json({ message: "Missing required fields (articleId, reason)" }, { status: 400 });
    }

    const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
    if (!turnstileSecret) {
      console.error("[report-abuse] TURNSTILE_SECRET_KEY not configured");
      return NextResponse.json(
        { message: "Bot verification is not configured. Please try again later." },
        { status: 503 }
      );
    }
    if (typeof turnstileToken !== "string" || !turnstileToken.trim()) {
      return NextResponse.json({ message: "Bot verification token is required" }, { status: 400 });
    }
    const verifyData = await verifyTurnstileToken(turnstileToken);
    if (!verifyData.success) {
      return NextResponse.json({ message: "Bot verification failed" }, { status: 403 });
    }

    const ip = getClientIp(req);
    let clientKey: string;
    try {
      clientKey = fingerprintClient(ip);
    } catch (err) {
      // V-16: RATE_LIMIT_SECRET üretimde yoksa fail-closed.
      console.error("[report-abuse] client fingerprint unavailable:", err);
      return NextResponse.json(
        { message: "Bu işlem şu anda kullanılamıyor. Lütfen daha sonra tekrar dene." },
        { status: 503 }
      );
    }

    const { data: limitRows, error: limitError } = await getSupabaseAdmin().rpc(
      "consume_assistant_request",
      {
        p_client_key: `report_abuse:${clientKey}`,
        p_max_requests: REPORT_LIMIT_PER_IP,
        p_window_seconds: REPORT_LIMIT_WINDOW_SECONDS,
      }
    );
    const limit = Array.isArray(limitRows) ? limitRows[0] : limitRows;
    if (limitError) {
      console.error("[report-abuse] rate limit check failed:", limitError.message);
      return NextResponse.json({ message: "Failed to submit report" }, { status: 500 });
    }
    if (limit && !limit.allowed) {
      return NextResponse.json(
        { message: `Too many reports. Try again in ${limit.retry_after_seconds}s.` },
        { status: 429 }
      );
    }

    // Insert report into Supabase
    const { error } = await supabase
      .from("article_reports")
      .insert({
        article_id: articleId,
        reason: reason.trim(),
        reporter_ip: ip,
      });

    if (error) {
      throw error;
    }

    return NextResponse.json({ success: true, message: "Report successfully submitted" });
  } catch (err: unknown) {
    console.error("Error submitting report:", err);
    return NextResponse.json({ message: "Failed to submit report" }, { status: 500 });
  }
}
