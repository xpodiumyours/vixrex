import Image from "next/image";
import Link from "next/link";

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
  primaryHref,
  primaryLabel,
}: VitrinSubpageHeaderProps) {
  const logoSrc = storeLogoUrl?.trim() || "";
  const ciftAksiyon = Boolean(secondaryHref && secondaryLabel);

  return (
    <header
      className={`flex ${
        ciftAksiyon
          ? "flex-col items-stretch sm:flex-row sm:items-center sm:justify-between"
          : "items-center justify-between"
      } gap-3 rounded-2xl border border-[#294D88]/55 bg-[#0B1730]/95 px-3.5 py-3 shadow-[0_14px_32px_-18px_rgba(5,11,26,0.9)] backdrop-blur-md sm:px-4`}
    >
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

      <nav
        aria-label="Mağaza gezinme"
        className={
          ciftAksiyon
            ? "grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:items-center"
            : "flex shrink-0 items-center gap-2"
        }
      >
        {secondaryHref && secondaryLabel ? (
          <Link
            href={secondaryHref}
            className="inline-flex min-h-9 items-center justify-center rounded-xl border border-[#294D88]/75 bg-[#112448]/70 px-3 py-1.5 text-xs font-bold text-[#D9E7FF] transition hover:border-[#147DFF] hover:text-white"
          >
            {secondaryLabel}
          </Link>
        ) : null}
        <Link
          href={primaryHref ?? `/v/${storeSlug}`}
          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl bg-[#147DFF] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-[0_8px_20px_-8px_rgba(20,125,255,0.65)] transition hover:bg-[#0B5FD7]"
        >
          {primaryLabel ?? "← Vitrine Dön"}
        </Link>
      </nav>
    </header>
  );
}
