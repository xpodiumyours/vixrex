import { NextResponse } from "next/server";
import { faturaPrizAnahtari } from "@/lib/faturaPrizAyarlari";

export const dynamic = "force-dynamic";

export async function GET() {
  const hazir = Boolean(faturaPrizAnahtari());
  return NextResponse.json({ hazir }, { headers: { "Cache-Control": "no-store" } });
}
