export const RESMI_KUNYE = {
  ticaretUnvani: "Furkan Aksakal — Aksakal Ticaret (Gerçek kişi esnaf işletmesi)",
  esbisIsyeriUnvani: "XPODIUM YOURS",
  vergiDairesiVeNo: "Ümraniye Vergi Dairesi · 0340472476",
  adres:
    "Esenevler Mah. Lokman Hekim Cad. Yusuf Bet Apt. No:18 İç Kapı No:10 34762 Ümraniye/İstanbul",
  telefon: "0542 180 25 73",
  eposta: "destek@vixrex.com",
  esnafSicilVeOda:
    "ESBİS Sicil No: 920510 · Oda Sicil No: 31590 · İstanbul Esnaf ve Sanatkârlar Odaları Birliği (İSTESOB)",
  meslekiDavranisKurallari:
    "5362 sayılı Esnaf ve Sanatkârlar Meslek Kuruluşları Kanunu ve ilgili meslek kuralları (elektronik erişim: istesob.org.tr · tesk.org.tr)",
  uluslararasiSicil: "D-U-N-S: 751147069",
  hizmetNiteligi:
    "Dijital vitrin yazılım hizmeti (B2B SaaS platformu; pazaryeri, aracı hizmet sağlayıcı veya perakende satıcı değildir)",
} as const;

export function kepAdresi(): string | null {
  const deger = (process.env.NEXT_PUBLIC_VIXREX_KEP_ADRESI ?? "").trim();
  return deger ? deger : null;
}

export function etbisKayitliMi(): boolean {
  const deger = (process.env.NEXT_PUBLIC_VIXREX_ETBIS_KAYITLI ?? "").trim();
  return deger === "1" || deger === "true";
}

export function yerSaglayiciBildirimi(): string | null {
  const deger = (process.env.NEXT_PUBLIC_VIXREX_YER_SAGLAYICI_BILDIRIM ?? "").trim();
  return deger ? `5651 sayılı Kanun kapsamında Yer Sağlayıcı Bildirimi: ${deger}` : null;
}

export function mersisEsbisNo(): string | null {
  const deger = (process.env.NEXT_PUBLIC_VIXREX_MERSIS_ESBIS_NO ?? "").trim();
  return deger ? deger : null;
}

export function etbisRozeti(): string | null {
  return etbisKayitliMi() ? "ETBİS Kayıtlı" : null;
}

export function ticariSicilSatiri(): string {
  const no = mersisEsbisNo();
  const temel = `Tescilli işyeri unvanı: ${RESMI_KUNYE.esbisIsyeriUnvani} · ${RESMI_KUNYE.esnafSicilVeOda}`;
  return no ? `${temel} · Ek Sicil No: ${no}` : temel;
}

export function resmiKayitOzeti(): string {
  return [
    RESMI_KUNYE.uluslararasiSicil,
    etbisRozeti(),
    kepAdresi() ? `KEP: ${kepAdresi()}` : null,
    yerSaglayiciBildirimi(),
  ]
    .filter((satir): satir is string => Boolean(satir))
    .join(" · ");
}

export function sozlesmeTarafKunyeParantezi(): string {
  return [
    "Gerçek kişi esnaf işletmesi",
    ticariSicilSatiri(),
    `Vergi Dairesi ve No: ${RESMI_KUNYE.vergiDairesiVeNo}`,
    RESMI_KUNYE.uluslararasiSicil + (etbisKayitliMi() ? ", ETBİS kayıtlı" : ""),
    kepAdresi() ? `KEP: ${kepAdresi()}` : null,
    `E-posta: ${RESMI_KUNYE.eposta}`,
    `Telefon: ${RESMI_KUNYE.telefon}`,
  ]
    .filter((satir): satir is string => Boolean(satir))
    .join(" · ");
}

export function kunyeSatirlari(): Array<{ etiket: string; deger: string }> {
  const kep = kepAdresi();
  return [
    { etiket: "İşletme unvanı", deger: RESMI_KUNYE.ticaretUnvani },
    { etiket: "Vergi dairesi ve no", deger: RESMI_KUNYE.vergiDairesiVeNo },
    { etiket: "Tebligat ve iş yeri adresi", deger: RESMI_KUNYE.adres },
    { etiket: "Telefon", deger: RESMI_KUNYE.telefon },
    { etiket: "E-posta", deger: RESMI_KUNYE.eposta },
    ...(kep ? [{ etiket: "KEP adresi", deger: kep }] : []),
    { etiket: "Esnaf sicili ve meslek odası", deger: ticariSicilSatiri() },
    { etiket: "Mesleki davranış kuralları", deger: RESMI_KUNYE.meslekiDavranisKurallari },
    { etiket: "Uluslararası sicil ve resmî kayıtlar", deger: resmiKayitOzeti() },
    { etiket: "Hizmet niteliği", deger: RESMI_KUNYE.hizmetNiteligi },
  ];
}

export function altbilgiKunyeOzeti(): string {
  return [
    "Aksakal Ticaret (Furkan Aksakal)",
    "Ümraniye V.D. 0340472476",
    "Esenevler Mah. Lokman Hekim Cad. Yusuf Bet Apt. No:18/10 34762 Ümraniye/İstanbul",
    RESMI_KUNYE.telefon,
    etbisRozeti(),
    kepAdresi() ? `KEP: ${kepAdresi()}` : null,
    yerSaglayiciBildirimi(),
  ]
    .filter((satir): satir is string => Boolean(satir))
    .join(" · ");
}
