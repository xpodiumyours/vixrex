import type { VitrinCategoryProfile } from "./vitrinProfile";

export interface HeroAction {
  anahtar: string;
  etiket: string;
  href: string;
  disKapi: boolean;
}

export interface HeroActionVeri {
  phoneUrl: string | null;
  whatsappNumarasi: string | null;
  mapsUrl: string | null;
  bookingUrl?: string | null;
}

function waLinki(numara: string, mesaj?: string): string {
  return mesaj
    ? `https://wa.me/${numara}?text=${encodeURIComponent(mesaj)}`
    : `https://wa.me/${numara}`;
}

export function heroActions(
  profile: VitrinCategoryProfile,
  veri: HeroActionVeri
): HeroAction[] {
  const butonlar: HeroAction[] = [];

  if (veri.phoneUrl) {
    butonlar.push({
      anahtar: "telefon",
      etiket: "Hemen Ara",
      href: veri.phoneUrl,
      disKapi: false,
    });
  }

  for (const aksiyon of profile.primaryActions) {
    if (aksiyon === "whatsapp") {
      if (!veri.whatsappNumarasi) continue;
      if (butonlar.some((b) => b.anahtar === "whatsapp")) continue;
      butonlar.push({
        anahtar: "whatsapp",
        etiket: "WhatsApp",
        href: waLinki(veri.whatsappNumarasi, profile.waMesaji),
        disKapi: true,
      });
    } else if (aksiyon === "maps") {
      if (!veri.mapsUrl) continue;
      if (butonlar.some((b) => b.anahtar === "maps")) continue;
      butonlar.push({
        anahtar: "maps",
        etiket: "Yol Tarifi",
        href: veri.mapsUrl,
        disKapi: true,
      });
    }
  }

  return butonlar;
}
