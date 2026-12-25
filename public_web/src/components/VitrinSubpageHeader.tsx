import Image from "next/image";
import Link from "next/link";
import { VixrexAvatar } from "@/app/v/[slug]/components/VixrexAvatar";

export function yaziTuruEtiketi(
  articleType?: string | null,
  varsayilan = "Rehber"
): string {
  const temiz = articleType?.trim() ?? "";
  if (!temiz) return varsayilan;

  const lower = temiz.toLocaleLowerCase("en-US");
  if (lower === "standard" || lower === "guide" || lower === "blog") {
    return "Rehber";
  }
  if (lower === "news" || lower === "announcement") {
    return "Duyuru";
  }
  if (lower === "promotion" || lower === "campaign") {
    return "Kampanya";
  }

  return temiz;
}

export interface VitrinSubpageHeaderProps {
  storeName: string;
  storeSlug: string;
  storeLogoUrl?: string | null;
  sectionLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  primaryHref?: string;
  primaryLabel?: string;
}

export function VitrinSubpageHeader({
  storeName,
  storeSlug,
  storeLogoUrl,
  sectionLabel,
  secondaryHref,
  secondaryLabel,
}: VitrinSubpageHeaderProps) {
  const logoSrc = storeLogoUrl?.trim() || "";
  const ikincilVar = Boolean(secondaryHref && secondaryLabel);

  return (
    <header className="flex items-center justify-between gap-3 rounded-2xl border border-[#294D88]/55 bg-[#0B1730]/95 px-3.5 py-3 shadow-[0_14px_32px_-18px_rgba(5,11,26,0.9)] backdrop-blur-md sm:px-4">
      <Link
        href={`/v/${storeSlug}`}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#57B7FF]"
      >
        {logoSrc ? (
          <Image
            src={logoSrc}
            alt={storeName}
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-full border border-[#147DFF]/35 bg-[#112448] object-cover"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#147DFF]/35 bg-[#147DFF]/15 text-sm font-extrabold text-[#57B7FF]">
            {(storeName.trim().charAt(0) || "V").toLocaleUpperCase("tr-TR")}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate text-sm font-extrabold leading-tight text-[#F7FBFF] sm:text-[15px]">
            {storeName}
          </span>
          <span className="block truncate text-[11px] font-semibold text-[#A9BBDA]">
            {sectionLabel}
          </span>
        </span>
      </Link>

      <div className="flex shrink-0 items-center gap-2">
        {ikincilVar ? (
          <nav aria-label="Mağaza gezinme" className="flex shrink-0 items-center">
            <Link
              href={secondaryHref!}
              className="inline-flex min-h-9 items-center justify-center rounded-xl border border-[#294D88]/75 bg-[#112448]/70 px-3 py-1.5 text-xs font-bold text-[#D9E7FF] transition hover:border-[#147DFF] hover:text-white"
            >
              {secondaryLabel}
            </Link>
          </nav>
        ) : null}
        <Link
          href="/"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#294D88]/55 bg-[#112448]/60 px-2.5 py-1 text-xs font-extrabold tracking-tight text-[#F7FBFF] transition hover:border-[#147DFF]"
        >
          <VixrexAvatar size={20} decorative />
          <span>Vixrex</span>
        </Link>
      </div>
    </header>
  );
}
