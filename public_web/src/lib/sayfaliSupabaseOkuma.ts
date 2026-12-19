export const SAYFALI_OKUMA_SAYFA_BOYUTU = 1000;
export const SAYFALI_OKUMA_GUVENLI_UST_SINIR = 50000;

export interface SayfaliOkumaSecenekleri {
  sayfaBoyutu?: number;
  ustSinir?: number;
  hataEtiketi?: string;
}

interface SayfaliSonuc<T> {
  data: T[] | null;
  error: { message: string } | null;
}

export async function sayfaliOku<T>(
  sorguKur: (from: number, to: number) => PromiseLike<SayfaliSonuc<T>>,
  secenekler: SayfaliOkumaSecenekleri = {},
): Promise<T[]> {
  const sayfaBoyutu = Math.max(
    1,
    Math.floor(secenekler.sayfaBoyutu ?? SAYFALI_OKUMA_SAYFA_BOYUTU),
  );
  const ustSinir = Math.max(
    sayfaBoyutu,
    Math.floor(secenekler.ustSinir ?? SAYFALI_OKUMA_GUVENLI_UST_SINIR),
  );
  const hataEtiketi = secenekler.hataEtiketi ?? "sayfali okuma";
  const tumSatirlar: T[] = [];

  for (let from = 0; from < ustSinir; from += sayfaBoyutu) {
    const to = Math.min(from + sayfaBoyutu, ustSinir) - 1;
    const { data, error } = await sorguKur(from, to);
    if (error) {
      throw new Error(`${hataEtiketi} failed: ${error.message}`);
    }
    const satirlar = data ?? [];
    tumSatirlar.push(...satirlar);
    if (satirlar.length < to - from + 1) break;
  }

  return tumSatirlar;
}
