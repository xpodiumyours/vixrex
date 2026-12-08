import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { clearGuestDeviceCookie } from "@/lib/guestDeviceSession";

type KiralamaSonucu = {
  ok?: boolean;
  reason?: string;
  slug?: string;
  edit_token?: string;
  retry_after?: number;
};

function hataYaniti(mesaj: string, durum: number) {
  return NextResponse.json({ hata: mesaj }, { status: durum });
}

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.replace(/^Bearer\s+/i, "").trim();
  if (!bearerToken) {
    return hataYaniti("Oturum bulunamadı.", 401);
  }

  let body: { slug?: unknown };
  try {
    body = await request.json();
  } catch {
    return hataYaniti("Geçersiz istek.", 400);
  }

  const sourceSlug = typeof body.slug === "string" ? body.slug.trim() : "";
  if (!sourceSlug) {
    return hataYaniti("Kiralama isteğinde vitrin bilgisi eksik.", 400);
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    "";

  if (!supabaseUrl || !supabaseAnonKey) {
    return hataYaniti("Sunucu yapılandırması eksik.", 500);
  }

  // RPC yetkiyi auth.uid() üzerinden kurar. Bu yüzden yönetici istemcisi
  // değil, çağıranın erişim jetonunu taşıyan anonim anahtarlı istemci gerekir.
  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${bearerToken}` } },
  });

  const {
    data: { user },
    error: authError,
  } = await supabaseUser.auth.getUser(bearerToken);

  if (authError || !user || user.is_anonymous === true) {
    return hataYaniti("Oturum geçersiz.", 401);
  }

  const { data, error } = await supabaseUser.rpc("rent_demo_canonical", {
    p_source_slug: sourceSlug,
    p_flow_type: "kiralama",
  });

  if (error) {
    console.error("[rent-demo/hesap] kiralama hatası:", error.message);
    return hataYaniti("Şu anda kiralanamıyor.", 500);
  }

  const sonuc = (data ?? {}) as KiralamaSonucu;
  const slug = (sonuc.slug ?? "").trim();

  switch (sonuc.reason) {
    case "RENTED": {
      const editToken = (sonuc.edit_token ?? "").trim();
      if (!slug || !editToken) {
        return hataYaniti("Şu anda kiralanamıyor.", 500);
      }

      // Flutter ile aynı zincir: kiralama sonucundaki anahtarla sahip
      // oturumunu hemen üret. Hesabı tekrar bootstrap ederek ikinci bir
      // kopma noktası oluşturma; edit_token tarayıcıya asla dönmez.
      const { data: oturum, error: oturumHatasi } = await supabaseUser.rpc(
        "create_owner_session",
        { p_slug: slug, p_edit_token: editToken }
      );

      if (oturumHatasi) {
        console.error(
          "[rent-demo/hesap] sahip oturumu hatası:",
          oturumHatasi.message
        );
        return hataYaniti(
          "Vitrin hesabına bağlandı ancak sahip ekranı açılamadı. Vitrinine hesabından ulaşabilirsin.",
          500
        );
      }

      const kod =
        typeof oturum === "object" && oturum !== null
          ? String((oturum as { code?: unknown }).code ?? "").trim()
          : "";
      if (!kod) {
        return hataYaniti(
          "Vitrin hesabına bağlandı ancak sahip ekranı açılamadı. Vitrinine hesabından ulaşabilirsin.",
          500
        );
      }

      const hedef = new URL("/api/owner-session", request.url);
      hedef.searchParams.set("slug", slug);
      hedef.searchParams.set("ocode", kod);

      const response = NextResponse.json({
        tamam: true,
        slug,
        yonlendir: hedef.pathname + hedef.search,
      });
      clearGuestDeviceCookie(response);
      return response;
    }
    case "ALREADY_OWNS_STORE":
      return NextResponse.json(
        { tamam: false, sebep: "ALREADY_OWNS_STORE", slug },
        { status: 409 }
      );
    case "ANONYMOUS_SESSION":
      return hataYaniti("Bu işlem için kalıcı hesabınla giriş yapmalısın.", 401);
    case "RATE_LIMITED":
      return NextResponse.json(
        {
          hata: "Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar dene.",
          retryAfter: sonuc.retry_after,
        },
        { status: 429 }
      );
    case "SOURCE_NOT_FOUND":
      return hataYaniti("Bu şablon artık kiralık değil.", 404);
    case "SLUG_GENERATION_FAILED":
    default:
      return hataYaniti("Şu anda kiralanamıyor.", 500);
  }
}
