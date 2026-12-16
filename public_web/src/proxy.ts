import { NextRequest, NextResponse } from "next/server";
import {
  GUEST_DEVICE_COOKIE,
  OWNER_SESSION_COOKIE,
  verifyGuestDeviceBinding,
  verifyOwnerSession,
} from "./lib/ownerSession";

export default function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-owner-mode");

  const match = /^\/v\/([^/]+)\/?$/.exec(request.nextUrl.pathname);
  let slug = "";
  if (match) {
    try {
      slug = decodeURIComponent(match[1]);
    } catch {
      slug = "";
    }
  }

  const ownerToken = request.cookies.get(OWNER_SESSION_COOKIE)?.value;
  const ownerSession = slug ? verifyOwnerSession(ownerToken, slug) : null;
  const guestToken = request.cookies.get(GUEST_DEVICE_COOKIE)?.value;
  const guestMatch = Boolean(
    slug && !ownerSession && verifyGuestDeviceBinding(guestToken)?.slug === slug
  );

  if (!slug || (!ownerSession && !guestMatch)) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (ownerSession) {
    requestHeaders.set("x-owner-mode", "1");
  }

  const rewriteUrl = request.nextUrl.clone();
  rewriteUrl.pathname = `/sahip-vitrin/${encodeURIComponent(slug)}`;

  return NextResponse.rewrite(rewriteUrl, {
    request: { headers: requestHeaders },
    headers: { "cache-control": "private, no-store" },
  });
}

export const config = {
  matcher: [
    { source: "/v/:slug", has: [{ type: "cookie", key: "vixrex_owner_session" }] },
    { source: "/v/:slug", has: [{ type: "cookie", key: "vixrex_guest_device" }] },
    { source: "/v/:slug", has: [{ type: "query", key: "editor", value: "1" }] },
    { source: "/v/:slug", has: [{ type: "query", key: "owner", value: "true" }] },
    { source: "/v/:slug", has: [{ type: "query", key: "fatura", value: "1" }] },
    { source: "/v/:slug", has: [{ type: "query", key: "yayinlandi", value: "1" }] },
    { source: "/v/:path*", has: [{ type: "header", key: "x-owner-mode" }] },
  ],
};
