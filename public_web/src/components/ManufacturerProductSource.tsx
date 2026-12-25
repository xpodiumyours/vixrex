import { kural32GizliMetinMi } from "@/lib/productCardPresentation";
import type { ProductManufacturerSource } from "@/lib/productRichData";

interface ManufacturerProductSourceProps {
  source?: ProductManufacturerSource;
}

function safeManufacturerUrl(value: unknown): { url: string; hostname: string } | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || kural32GizliMetinMi(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.username || parsed.password) {
      return null;
    }
    if (kural32GizliMetinMi(parsed.toString())) return null;
    const hostname = parsed.hostname.toLocaleLowerCase("tr-TR").replace(/^www\./, "");
    if (!hostname) return null;
    return { url: parsed.toString(), hostname };
  } catch {
    return null;
  }
}

export default function ManufacturerProductSource({ source }: ManufacturerProductSourceProps) {
  const resolved = safeManufacturerUrl(source?.url);
  if (!resolved) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <span className="text-[11px] font-semibold text-slate-300">
        Resmî üretici sayfası ({resolved.hostname})
      </span>
      <a
        href={resolved.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs font-extrabold text-blue-400 hover:text-blue-300"
      >
        Üretici ürün kaynağı →
      </a>
    </div>
  );
}
