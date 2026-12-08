export type GorselHakDurumu =
  | "verified_supplier_permission"
  | "verified_feed_terms"
  | "merchant_owned_media"
  | "unknown"
  | "denied"
  | "kayit_yok";

export const DOGRULANMIS_HAK_DURUMLARI: readonly string[] = [
  "verified_supplier_permission",
  "verified_feed_terms",
  "merchant_owned_media",
];

const ALAN_BAZLI_YENIDEN_KULLANILABILIR_DURUMLAR = new Set<GorselHakDurumu>([
  "verified_supplier_permission",
  "verified_feed_terms",
]);

const IZIN_ONBELLEK_TTL_MS = 60_000;
const IZIN_ONBELLEK_MAKS_KAYIT = 512;

interface IzinOnbellekKaydi {
  durum: GorselHakDurumu;
  bitisMs: number;
}

const ureticiIzinOnbellegi = new Map<string, IzinOnbellekKaydi>();

export interface GorselHakSatiri {
  image_url?: unknown;
  usage_status?: unknown;
}

export interface GorselHakBaglami {
  resmiAlanAdi?: string | null;
  ureticiKarari?: GorselHakDurumu | null;
}

export function ureticiGorselAlanAdiCikar(deger: unknown): string {
  if (typeof deger !== "string") return "";
  const ham = deger.trim();
  if (!ham || /\s/.test(ham)) return "";
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(ham) && !/^https?:/i.test(ham)) return "";
  let url: URL;
  try {
    url = new URL(ham.includes("://") ? ham : `https://${ham}`);
  } catch {
    return "";
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
    return "";
  }
  const host = url.hostname.toLocaleLowerCase("tr-TR").replace(/^www\./, "").replace(/\.$/, "");
  if (!host || !host.includes(".") || host === "localhost" || host.endsWith(".local")) return "";
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) return "";
  return host;
}

export function ureticiAlanAdiEslesiyorMu(
  gorselAdresi: unknown,
  resmiAlanVeyaKaynak: unknown,
): boolean {
  const gorselHost = ureticiGorselAlanAdiCikar(gorselAdresi);
  const resmiHost = ureticiGorselAlanAdiCikar(resmiAlanVeyaKaynak);
  if (!gorselHost || !resmiHost) return false;
  return gorselHost === resmiHost || gorselHost.endsWith(`.${resmiHost}`);
}

export function ureticiMarkaAnahtari(marka: unknown): string {
  if (typeof marka !== "string") return "";
  return marka
    .replace(/I/g, "ı")
    .replace(/İ/g, "i")
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-z0-9çğıöşü]/g, "");
}

export function ureticiIzinAnahtariOlustur(
  marka: unknown,
  kaynakVeyaAlanAdi: unknown,
): string | null {
  const temizMarka = ureticiMarkaAnahtari(marka);
  const temizAlan = ureticiGorselAlanAdiCikar(kaynakVeyaAlanAdi);
  if (!temizMarka || !temizAlan) return null;
  return `${temizMarka}:${temizAlan}`;
}

function onbellekAnahtari(kapsam: "global" | `store:${string}`, izinAnahtari: string): string {
  return `${kapsam}|${izinAnahtari}`;
}

export function ureticiIzinOnbellegindenOku(
  kapsam: "global" | `store:${string}`,
  izinAnahtari: string,
  simdiMs = Date.now(),
): GorselHakDurumu | undefined {
  const anahtar = onbellekAnahtari(kapsam, izinAnahtari);
  const kayit = ureticiIzinOnbellegi.get(anahtar);
  if (!kayit) return undefined;
  if (kayit.bitisMs <= simdiMs) {
    ureticiIzinOnbellegi.delete(anahtar);
    return undefined;
  }
  return kayit.durum;
}

export function ureticiIzinOnbellegineYaz(
  kapsam: "global" | `store:${string}`,
  izinAnahtari: string,
  durum: GorselHakDurumu,
  ttlMs = IZIN_ONBELLEK_TTL_MS,
): void {
  if (!izinAnahtari || ttlMs <= 0) return;
  if (ureticiIzinOnbellegi.size >= IZIN_ONBELLEK_MAKS_KAYIT) {
    const ilkAnahtar = ureticiIzinOnbellegi.keys().next().value;
    if (typeof ilkAnahtar === "string") {
      ureticiIzinOnbellegi.delete(ilkAnahtar);
    }
  }
  ureticiIzinOnbellegi.set(onbellekAnahtari(kapsam, izinAnahtari), {
    durum,
    bitisMs: Date.now() + ttlMs,
  });
}

export function ureticiIzinOnbelleginiTemizle(storeId?: string): void {
  if (!storeId) {
    ureticiIzinOnbellegi.clear();
    return;
  }
  const onEk = `store:${storeId}|`;
  for (const anahtar of [...ureticiIzinOnbellegi.keys()]) {
    if (anahtar.startsWith(onEk) || anahtar.startsWith("global|")) {
      ureticiIzinOnbellegi.delete(anahtar);
    }
  }
}

export function gorselHakKayitlariniDerle(
  kayitlar: readonly GorselHakSatiri[],
): ReadonlyMap<string, GorselHakDurumu> {
  const durumlar = new Map<string, GorselHakDurumu>();
  for (const kayit of kayitlar) {
    const adres = typeof kayit.image_url === "string" ? kayit.image_url.trim() : "";
    if (!adres) continue;

    const hamDurum = typeof kayit.usage_status === "string" ? kayit.usage_status : "";
    const durum: GorselHakDurumu =
      hamDurum === "denied"
        ? "denied"
        : DOGRULANMIS_HAK_DURUMLARI.includes(hamDurum)
          ? (hamDurum as GorselHakDurumu)
          : "unknown";

    const onceki = durumlar.get(adres);
    if (onceki === "denied") continue;
    if (
      onceki === undefined ||
      durum === "denied" ||
      (onceki === "unknown" && DOGRULANMIS_HAK_DURUMLARI.includes(durum))
    ) {
      durumlar.set(adres, durum);
    }
  }
  return durumlar;
}

export function gorselHakKaydiniRaporla(
  kaynakGorsel: string,
  durumlar?: ReadonlyMap<string, GorselHakDurumu>,
  baglam?: GorselHakBaglami,
): { hakKayitDurumu: GorselHakDurumu; hakIncelemeGerekiyor: boolean } {
  const temizGorsel = kaynakGorsel.trim();
  const dogrudanDurum = durumlar?.get(temizGorsel) ?? "kayit_yok";
  const ureticiKarari = baglam?.ureticiKarari ?? null;

  if (dogrudanDurum === "denied" || ureticiKarari === "denied") {
    return { hakKayitDurumu: "denied", hakIncelemeGerekiyor: true };
  }

  if (DOGRULANMIS_HAK_DURUMLARI.includes(dogrudanDurum)) {
    return { hakKayitDurumu: dogrudanDurum, hakIncelemeGerekiyor: false };
  }

  if (
    ureticiKarari &&
    ALAN_BAZLI_YENIDEN_KULLANILABILIR_DURUMLAR.has(ureticiKarari) &&
    baglam?.resmiAlanAdi &&
    ureticiAlanAdiEslesiyorMu(temizGorsel, baglam.resmiAlanAdi)
  ) {
    return { hakKayitDurumu: ureticiKarari, hakIncelemeGerekiyor: false };
  }

  return {
    hakKayitDurumu: dogrudanDurum,
    hakIncelemeGerekiyor: !DOGRULANMIS_HAK_DURUMLARI.includes(dogrudanDurum),
  };
}

export function gorselIzinBekliyorMu(faturaKanit: unknown): boolean | undefined {
  const kayitlar = (faturaKanit as { gorselKaynaklari?: unknown } | null)?.gorselKaynaklari;
  if (!Array.isArray(kayitlar) || kayitlar.length === 0) return undefined;
  return kayitlar.some((kaynak) => {
    const durum = (kaynak as { hakKayitDurumu?: unknown } | null)?.hakKayitDurumu;
    return !DOGRULANMIS_HAK_DURUMLARI.includes(typeof durum === "string" ? durum : "");
  });
}
