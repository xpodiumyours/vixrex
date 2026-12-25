import { DeleteObjectCommand, DeleteObjectsCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { FetchHttpHandler } from "@smithy/fetch-http-handler";
import { yonetilenR2Originleri } from "@/lib/productImagePolicy";

export { yonetilenR2Originleri };

export interface DepoIstemcisi {
  storage: {
    from: (kova: string) => {
      upload: (
        yol: string,
        bayt: Uint8Array,
        secenekler: { contentType: string; cacheControl: string; upsert: boolean },
      ) => Promise<{ error: { message: string } | null }>;
      getPublicUrl: (yol: string) => { data: { publicUrl: string } };
    };
  };
}

export interface R2Yapilandirmasi {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

export interface GorselYuklemeIstegi {
  admin?: DepoIstemcisi;
  yol: string;
  bayt: Uint8Array;
  contentType: string;
  cacheControl: string;
  upsert?: boolean;
  metadata?: Record<string, string>;
  fetcher?: typeof fetch;
  r2Atla?: boolean;
}

export const PAYLASIMLI_R2_ONEK = "_shared/";
const KOVA = "shelf-images";
const S3_LIST_LIMIT = 1000;
const S3_MAX_SAYFA = 1000;

function awsEncode(deger: string): string {
  return encodeURIComponent(deger).replace(
    /[!'()*]/g,
    (karakter) => `%${karakter.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function anahtarKodla(yol: string): string {
  return yol
    .replace(/^\/+/, "")
    .split("/")
    .map(awsEncode)
    .join("/");
}

function temizR2OrtamDegeri(ham: string | undefined): string {
  const deger = String(ham || "").trim().replace(/^["']+|["']+$/g, "").trim();
  if (!deger || /^\[?sensitive\]?$/i.test(deger)) return "";
  return deger;
}

export function r2Yapilandirmasi(): R2Yapilandirmasi | null {
  const accountId = temizR2OrtamDegeri(process.env.R2_ACCOUNT_ID);
  const accessKeyId = temizR2OrtamDegeri(process.env.R2_ACCESS_KEY_ID);
  const secretAccessKey = temizR2OrtamDegeri(process.env.R2_SECRET_ACCESS_KEY);
  const bucketName = temizR2OrtamDegeri(process.env.R2_BUCKET_NAME);
  const publicUrlRaw = temizR2OrtamDegeri(process.env.R2_PUBLIC_URL);
  const nextPublicUrlRaw = temizR2OrtamDegeri(process.env.NEXT_PUBLIC_R2_PUBLIC_URL);

  const temelAlanlar = [accountId, accessKeyId, secretAccessKey, bucketName, publicUrlRaw];
  if (temelAlanlar.every((alan) => !alan)) {
    return null;
  }
  if (temelAlanlar.some((alan) => !alan)) {
    throw new Error("R2 yapılandırması eksik: tüm R2 ortam değişkenleri tanımlı olmalıdır.");
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(accountId)) {
    throw new Error("R2_ACCOUNT_ID gecersiz.");
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(bucketName)) {
    throw new Error("R2_BUCKET_NAME gecersiz.");
  }

  let parsedPublic: URL;
  try {
    parsedPublic = new URL(publicUrlRaw);
  } catch {
    throw new Error("R2_PUBLIC_URL geçerli bir adres değil.");
  }
  if (parsedPublic.protocol !== "https:" || parsedPublic.username || parsedPublic.password) {
    throw new Error("R2_PUBLIC_URL geçerli bir https:// adresi olmalıdır.");
  }

  if (nextPublicUrlRaw) {
    let parsedNext: URL;
    try {
      parsedNext = new URL(nextPublicUrlRaw);
    } catch {
      throw new Error("NEXT_PUBLIC_R2_PUBLIC_URL geçerli bir adres değil.");
    }
    if (
      parsedNext.protocol !== "https:" ||
      parsedNext.username ||
      parsedNext.password ||
      parsedNext.origin !== parsedPublic.origin
    ) {
      throw new Error("NEXT_PUBLIC_R2_PUBLIC_URL ile R2_PUBLIC_URL origin uyuşmuyor.");
    }
  }

  const temizPath = parsedPublic.pathname.replace(/\/+$/, "");
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl: `${parsedPublic.origin}${temizPath}`,
  };
}

export function r2DepoAktifMi(): boolean {
  try {
    return r2Yapilandirmasi() !== null;
  } catch {
    return false;
  }
}

const YERLESIK_FETCH = globalThis.fetch;

function ozelFetchTasiyiciGerekliMi(fetcher?: typeof fetch): boolean {
  if (fetcher) return true;
  const aktifFetch = globalThis.fetch as unknown as { mock?: unknown } | undefined;
  return Boolean(aktifFetch && (aktifFetch !== (YERLESIK_FETCH as unknown) || "mock" in aktifFetch));
}

function s3ClientOlustur(r2: R2Yapilandirmasi, fetcher?: typeof fetch): S3Client {
  const temelAyar = {
    region: "auto",
    endpoint: `https://${r2.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
    },
    forcePathStyle: true,
  };
  if (!ozelFetchTasiyiciGerekliMi(fetcher)) {
    return new S3Client(temelAyar);
  }
  const requestHandler = new FetchHttpHandler({
    customFetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const hedefFetch = fetcher ?? globalThis.fetch;
      if (typeof Request !== "undefined" && input instanceof Request) {
        const basliklar: Record<string, string> = {};
        input.headers.forEach((deger, anahtar) => {
          basliklar[anahtar.toLowerCase()] = deger;
        });
        const metot = input.method || "GET";
        const govde =
          metot === "GET" || metot === "HEAD"
            ? undefined
            : new Uint8Array(await input.arrayBuffer());
        return hedefFetch(input.url, {
          method: metot,
          headers: basliklar,
          body: govde,
          signal: input.signal,
        });
      }
      return hedefFetch(String(input), init);
    },
  });
  const client = new S3Client({ ...temelAyar, requestHandler });
  client.middlewareStack?.add(
    (next) => async (args) => {
      const req = args.request as { query?: Record<string, unknown> } | undefined;
      if (req?.query && "x-id" in req.query) {
        delete req.query["x-id"];
      }
      return next(args);
    },
    { step: "build", priority: "low", name: "r2CleanQueryMiddleware" },
  );
  return client;
}

function metadataHazirla(metadata?: Record<string, string>): Record<string, string> | undefined {
  if (!metadata) return undefined;
  const hazir: Record<string, string> = {};
  for (const [hamAnahtar, hamDeger] of Object.entries(metadata)) {
    const anahtar = hamAnahtar.trim().toLowerCase();
    const deger = String(hamDeger ?? "").trim();
    if (!/^[a-z0-9_-]{1,64}$/.test(anahtar)) continue;
    if (!/^[\x20-\x7e]{1,256}$/.test(deger)) continue;
    hazir[anahtar] = deger;
  }
  return Object.keys(hazir).length > 0 ? hazir : undefined;
}

export async function gorselDepodaVarMi(istek: {
  yol: string;
  fetcher?: typeof fetch;
}): Promise<{ var: true; url: string; genislik?: number; yukseklik?: number } | { var: false }> {
  void istek.fetcher;
  let r2: R2Yapilandirmasi | null;
  try {
    r2 = r2Yapilandirmasi();
  } catch {
    return { var: false };
  }
  if (!r2) return { var: false };
  const temizYol = istek.yol.replace(/^\/+/, "");
  if (!temizYol) return { var: false };
  const client = s3ClientOlustur(r2, istek.fetcher);
  try {
    const sonuc = await client.send(
      new HeadObjectCommand({
        Bucket: r2.bucketName,
        Key: temizYol,
      }),
    );
    const hamGenislik = Number(sonuc.Metadata?.width);
    const hamYukseklik = Number(sonuc.Metadata?.height);
    const genislik = Number.isInteger(hamGenislik) && hamGenislik > 0 ? hamGenislik : undefined;
    const yukseklik = Number.isInteger(hamYukseklik) && hamYukseklik > 0 ? hamYukseklik : undefined;
    return {
      var: true,
      url: `${r2.publicUrl}/${anahtarKodla(temizYol)}`,
      ...(genislik !== undefined ? { genislik } : {}),
      ...(yukseklik !== undefined ? { yukseklik } : {}),
    };
  } catch {
    return { var: false };
  }
}

export async function gorselDepoyaYukle(istek: GorselYuklemeIstegi): Promise<string> {
  let r2: R2Yapilandirmasi | null = null;
  if (!istek.r2Atla) {
    try {
      r2 = r2Yapilandirmasi();
    } catch (err) {
      if (process.env.VERCEL_ENV === "production" || !istek.admin) throw err;
      r2 = null;
    }
  }
  if (r2) {
    const temizYol = istek.yol.replace(/^\/+/, "");
    if (!temizYol) {
      throw new Error("Depo yolu bos olamaz.");
    }
    const client = s3ClientOlustur(r2, istek.fetcher);
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: r2.bucketName,
          Key: temizYol,
          Body: Buffer.from(istek.bayt),
          ContentType: istek.contentType,
          CacheControl: `public, max-age=${istek.cacheControl}, immutable`,
          Metadata: metadataHazirla(istek.metadata),
        }),
      );
    } catch (hata) {
      const durum =
        typeof (hata as { $metadata?: { httpStatusCode?: unknown } })?.$metadata?.httpStatusCode === "number"
          ? (hata as { $metadata: { httpStatusCode: number } }).$metadata.httpStatusCode
          : 0;
      if (durum > 0) {
        throw new Error(`R2 yukleme hatasi: HTTP ${durum}`);
      }
      throw new Error("R2 yukleme hatasi");
    }
    return `${r2.publicUrl}/${anahtarKodla(temizYol)}`;
  }

  if (!istek.admin) {
    throw new Error("Depo istemcisi bulunamadi.");
  }

  const { error } = await istek.admin.storage.from(KOVA).upload(istek.yol, istek.bayt, {
    contentType: istek.contentType,
    cacheControl: istek.cacheControl,
    upsert: istek.upsert ?? false,
  });
  if (error) {
    throw new Error(error.message || "Depoya yuklenemedi.");
  }
  const { data } = istek.admin.storage.from(KOVA).getPublicUrl(istek.yol);
  return data.publicUrl;
}

function paylasimliOnekMi(deger: string): boolean {
  const temiz = deger.trim().replace(/^\/+/, "").toLowerCase();
  return temiz === "_shared" || temiz.startsWith(PAYLASIMLI_R2_ONEK);
}

function guvenliR2OnekiHazirla(onek: string): string | null {
  const ham = onek.trim().replace(/^\/+/, "");
  if (!ham) return null;
  if (ham.includes("..") || /%2e/i.test(ham) || ham.includes("\\") || /[?#\s]/.test(ham)) {
    return null;
  }
  const parcalar = ham.split("/").filter(Boolean);
  if (parcalar.length === 0) return null;
  if (parcalar.some((parca) => !/^[a-zA-Z0-9_-]+$/.test(parca))) {
    return null;
  }
  return `${parcalar.join("/")}/`;
}

export async function paylasimliR2GorselSil(
  yolVeyaUrl: string,
  fetcher?: typeof fetch,
): Promise<boolean> {
  let aday = String(yolVeyaUrl ?? "").trim();
  if (!aday) return false;
  if (aday.startsWith("https://") || aday.startsWith("http://")) {
    try {
      aday = new URL(aday).pathname.replace(/^\/+/, "");
    } catch {
      return false;
    }
  }
  const temiz = aday.replace(/^\/+/, "");
  const eslesme = /^_shared\/products\/fatura\/(u-[a-f0-9]{24}\.(?:jpg|jpeg|png|webp|avif))$/.exec(temiz);
  if (!eslesme) return false;
  const anahtar = `_shared/products/fatura/${eslesme[1]}`;
  let r2: R2Yapilandirmasi | null;
  try {
    r2 = r2Yapilandirmasi();
  } catch {
    return false;
  }
  if (!r2) return false;
  const client = s3ClientOlustur(r2, fetcher);
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: r2.bucketName,
        Key: anahtar,
      }),
    );
    return true;
  } catch (hata) {
    const durum =
      typeof (hata as { $metadata?: { httpStatusCode?: unknown } })?.$metadata?.httpStatusCode === "number"
        ? (hata as { $metadata: { httpStatusCode: number } }).$metadata.httpStatusCode
        : 0;
    if (durum === 404) return true;
    console.error("r2_paylasimli_silme_hatasi", hata instanceof Error ? hata.message : "bilinmeyen");
    return false;
  }
}

export async function vitrinR2OnekSil(
  onek: string,
  fetcher?: typeof fetch,
): Promise<number> {
  if (paylasimliOnekMi(onek)) return 0;
  const prefix = guvenliR2OnekiHazirla(onek);
  if (!prefix || paylasimliOnekMi(prefix)) return 0;

  try {
    const r2 = r2Yapilandirmasi();
    if (!r2) return 0;

    const client = s3ClientOlustur(r2, fetcher);
    const silinecekler: string[] = [];
    let continuationToken: string | undefined;

    for (let sayfa = 0; sayfa < S3_MAX_SAYFA; sayfa++) {
      const liste = await client.send(
        new ListObjectsV2Command({
          Bucket: r2.bucketName,
          Prefix: prefix,
          MaxKeys: S3_LIST_LIMIT,
          ContinuationToken: continuationToken,
        }),
      );
      const anahtarlar = (liste.Contents ?? [])
        .map((nesne) => (typeof nesne.Key === "string" ? nesne.Key : ""))
        .filter((anahtar) => anahtar.startsWith(prefix));
      silinecekler.push(...anahtarlar);

      if (!liste.IsTruncated || !liste.NextContinuationToken) break;
      continuationToken = liste.NextContinuationToken;
    }

    if (silinecekler.length === 0) return 0;

    let toplamSilinen = 0;
    for (let i = 0; i < silinecekler.length; i += S3_LIST_LIMIT) {
      const parca = silinecekler.slice(i, i + S3_LIST_LIMIT);
      const sonuc = await client.send(
        new DeleteObjectsCommand({
          Bucket: r2.bucketName,
          Delete: {
            Objects: parca.map((anahtar) => ({ Key: anahtar })),
            Quiet: false,
          },
        }),
      );
      const silinenSayisi = (sonuc.Deleted ?? []).length;
      const hataSayisi = (sonuc.Errors ?? []).length;
      toplamSilinen += silinenSayisi > 0 ? silinenSayisi : Math.max(0, parca.length - hataSayisi);
    }

    return toplamSilinen;
  } catch (hata) {
    console.error("r2_onek_silme_hatasi", hata instanceof Error ? hata.message : "bilinmeyen");
    return 0;
  }
}

export async function vitrinR2GorselleriniSil(
  slug: string,
  _fetcher?: typeof fetch,
): Promise<number> {
  if (paylasimliOnekMi(slug)) return 0;
  const guvenliSlug = slug.replace(/[^a-zA-Z0-9-]/g, "");
  if (!guvenliSlug) return 0;
  return vitrinR2OnekSil(`${guvenliSlug}/`, _fetcher);
}
