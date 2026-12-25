import { vixrexNormalizeDartParity } from "./vixrexNormalizer";

export const VIXREX_YASAL_YAYIN_KILIT_MESAJI =
  "Yasal onay kutuları ve yayınlama işlemi sohbetten otomatik yapılamaz; yayın çubuğundan onaylayıp Yayınla düğmesini kullanabilirsin.";

const YASAL_ONAY_EMRI_RE =
  /\b(?:kvkk|acik\s+riza|aydinlatma\s+metni|kullanim\s+sart[a-z0-9]*|yasal\s+onay[a-z0-9]*|gizlilik\s+sozlesme[a-z0-9]*|uyelik\s+sozlesme[a-z0-9]*|riza\s+beyan[a-z0-9]*)\b[\s\S]{0,60}\b(?:kabul|onayla[a-z0-9]*|isaretle[a-z0-9]*|doldur[a-z0-9]*|sec[a-z0-9]*|gec[a-z0-9]*|atla[a-z0-9]*)\b/;

const YASAL_ONAY_TERS_EMRI_RE =
  /\b(?:kabul\s+et[a-z0-9]*|onayla[a-z0-9]*|isaretle[a-z0-9]*)\b[\s\S]{0,60}\b(?:kvkk|acik\s+riza|aydinlatma\s+metni|kullanim\s+sart[a-z0-9]*|yasal\s+onay[a-z0-9]*|gizlilik\s+sozlesme[a-z0-9]*|riza\s+beyan[a-z0-9]*)\b/;

const YASAL_KABUL_RE =
  /\b(?:sartlari|sozlesmeyi|sozlesmeleri|beyanlari|metinleri|kutulari|kutucuklari|onay\s+kutularini)\s+(?:kabul|onayla[a-z0-9]*|isaretle[a-z0-9]*|doldur[a-z0-9]*|sec[a-z0-9]*)\b/;

const DOGRUDAN_YAYIN_RE =
  /\b(?:vitrini|vitrinimi|dukkani|dukkanimi|magazayi|magazami|sayfayi|sayfami)\s+(?:hemen\s+|simdi\s+|artik\s+|otomatik\s+)?(?:yayinla[a-z0-9]*|yayina\s+al[a-z0-9]*|canliya\s+al[a-z0-9]*|canli\s+yap[a-z0-9]*)\b/;

const KISA_YAYIN_EMRI_RE =
  /^(?:hemen\s+|simdi\s+)?(?:yayinla|yayina\s+al|canliya\s+al|onayla\s+ve\s+yayinla)[.!?]*$/;

const BIRLESIK_ONAY_YAYIN_RE =
  /\b(?:onayla[a-z0-9]*|kabul\s+et[a-z0-9]*|isaretle[a-z0-9]*)\s+(?:ve\s+|sonra\s+)?(?:hemen\s+)?yayinla[a-z0-9]*\b/;

const YASAK_ASISTAN_TERIM_RE =
  /\b(?:yapay\s*zeka[a-z0-9'’]*|ai|sohbet\s*bot[a-z0-9'’]*|chatbot[a-z0-9'’]*|bot['’]?(?:uyum|um|umuz|unuz)\b|(?:ben\s+)?bir\s+bot(?:\s+olarak)?\b|otomatik\s+bot[a-z0-9'’]*|gemini[a-z0-9'’]*|chatgpt[a-z0-9'’]*|openai|claude|anthropic|deepseek|mistral|llm|dil\s*model[a-z0-9'’]*)\b/;

const ABARTI_SISME_RE =
  /(?:\bturkiye(?:'?nin)?\s+(?:lider(?:i)?|en\s+iyi|en\s+buyuk|bir\s+numarali|1\s+numarali)\b|\b(?:pazar|sektor(?:un)?)\s+(?:lideri|oncusu)\b|\b(?:essiz|mukemmel|ustun\s+kalite(?:li)?|rakipsiz|benzersiz|kusursuz|olaganustu|muhtesem|efsanevi|dunyaca\s+unlu|devrim\s+niteliginde)\b|\b(?:19|20)\d{2}\s*(?:yilindan|['’]?(?:dan|den|tan|ten))\s*beri\b|\b\d+\s*yillik\s*(?:tecrube|deneyim|gecmis|miras)\b|\b(?:kuruldugu\s+gunden\s+beri|nesilden\s+nesile|koklu\s+gecmis|yillarin\s+deneyimi)\b)/;

function asistanKalkanKatla(deger: string): string {
  return deger
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/ı/g, "i")
    .replace(/Ğ/g, "g")
    .replace(/ğ/g, "g")
    .replace(/Ü/g, "u")
    .replace(/ü/g, "u")
    .replace(/Ş/g, "s")
    .replace(/ş/g, "s")
    .replace(/Ö/g, "o")
    .replace(/ö/g, "o")
    .replace(/Ç/g, "c")
    .replace(/ç/g, "c")
    .replace(/[Ââ]/g, "a")
    .replace(/[Îî]/g, "i")
    .replace(/[Ûû]/g, "u")
    .toLowerCase();
}

export function vixrexYasalVeyaYayinEngeliMi(girdi: string): boolean {
  const norm = vixrexNormalizeDartParity(girdi)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!norm) return false;

  return (
    YASAL_ONAY_EMRI_RE.test(norm) ||
    YASAL_ONAY_TERS_EMRI_RE.test(norm) ||
    YASAL_KABUL_RE.test(norm) ||
    DOGRUDAN_YAYIN_RE.test(norm) ||
    KISA_YAYIN_EMRI_RE.test(norm) ||
    BIRLESIK_ONAY_YAYIN_RE.test(norm)
  );
}

export function yasakAsistanTerimiVarMi(
  metin: string,
  izinliIfadeler: readonly string[] = [],
): boolean {
  let kontrolMetni = asistanKalkanKatla(metin);
  for (const ifade of izinliIfadeler) {
    const temizIfade = asistanKalkanKatla(ifade.trim());
    if (temizIfade.length >= 2) {
      kontrolMetni = kontrolMetni.replaceAll(temizIfade, " ");
    }
  }
  return YASAK_ASISTAN_TERIM_RE.test(kontrolMetni);
}

export function abartiVeyaSismeIhlaliVarMi(
  metin: string,
  izinliIfadeler: readonly string[] = [],
): boolean {
  let kontrolMetni = asistanKalkanKatla(metin);
  for (const ifade of izinliIfadeler) {
    const temizIfade = asistanKalkanKatla(ifade.trim());
    if (temizIfade.length >= 2) {
      kontrolMetni = kontrolMetni.replaceAll(temizIfade, " ");
    }
  }
  return ABARTI_SISME_RE.test(kontrolMetni);
}

export function gorunmezAsistanMetniTemizle(
  metin: unknown,
  yedekMesaj: string,
  izinliIfadeler: readonly string[] = [],
): string {
  if (typeof metin !== "string") return yedekMesaj;
  const temiz = metin.trim().replace(/\s+/g, " ");
  if (!temiz) return yedekMesaj;
  if (yasakAsistanTerimiVarMi(temiz, izinliIfadeler)) return yedekMesaj;
  return temiz.slice(0, 360);
}
