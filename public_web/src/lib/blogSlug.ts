import { slugifyTR } from "@/lib/products";

export function blogSlugUret(title: string): string {
  const cleaned = title.replace(/\u0307/g, "").replace(/[^\p{L}\p{N}\s-]+/gu, " ");
  const slug = slugifyTR(cleaned)
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || `vitrin-${Date.now().toString(36)}`;
}
