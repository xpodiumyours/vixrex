import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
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
const R2_BOLGE = "auto";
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
    throw new Error("R2_ACCOUNT_ID geçersiz.");
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(bucketName)) {
    throw new Error("R2_BUCKET_NAME geçersiz.");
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

function temizMetadata(metadata?: Record<string, string>): Record<string, string> | undefined {
  if (!metadata) return undefined;
  const temiz: Record<string, string> = {};
  for (const [hamAnahtar, hamDeger] of Object.entries(metadata)) {
    const anahtar = hamAnahtar.trim().toLowerCase();
    const deger = String(hamDeger ?? "").trim();
    if (!/^[a-z0-9_-]{1,64}$/.test(anahtar)) continue;
    if (!/^[\x20-\x7e]{1,256}$/.test(deger)) continue;
    temiz[anahtar] = deger;
  }
  return Object.keys(temiz).length > 0 ? temiz : undefined;
}

function r2S3IstemcisiOlustur(r2: R2Yapilandirmasi, fetcher?: typeof fetch): S3Client {
  const customFetch: typeof fetch = async (input, init) => {
    const aktifFetcher = fetcher ?? globalThis.fetch;
    if (input instanceof Request) {
      const basliklar: Record<string, string> = {};
      input.headers.forEach((deger, anahtar) => {
        basliklar[anahtar.toLowerCase()] = deger;
      });
      const metod = input.method.toUpperCase();
      let govde: BodyInit | undefined;
      if (metod !== "GET" && metod !== "HEAD") {
        const ab = await input.arrayBuffer();
        if (ab.byteLength > 0) {
          govde = metod === "POST" ? Buffer.from(ab).toString("utf8") : Buffer.from(ab);
        }
      }
      return aktifFetcher(input.url, {
        ...init,
        method: metod,
        headers: basliklar,
        ...(govde !== undefined ? { body: govde } : {}),
        signal: input.signal,
      });
    }
    return aktifFetcher(input, init);
  };

  const client = new S3Client({
    region: R2_BOLGE,
    endpoint: `https://${r2.accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    maxAttempts: 1,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
    },
    requestHandler: new FetchHttpHandler({ customFetch } as never),
  });
  client.middlewareStack.add(
    (next) => async (args) => {
      const req = args.request as { query?: Record<string, unknown> };
      if (req?.query && "x-id" in req.query) {
        delete req.query["x-id"];
      }
      return next(args);
    },
    { step: "build", priority: "low" },
  );
  return client;
}

function s3HataDurumKodu(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const meta = (err as { $metadata?: { httpStatusCode?: unknown } }).$metadata;
  return typeof meta?.httpStatusCode === "number" ? meta.httpStatusCode : null;
}

export async function gorselDepodaVarMi(istek: {
  yol: string;
  fetcher?: typeof fetch;
}): Promise<{ var: true; url: string; genislik?: number; yukseklik?: number } | { var: false }> {
  let r2: R2Yapilandirmasi | null;
  try {
    r2 = r2Yapilandirmasi();
  } catch {
    return { var: false };
  }
  if (!r2) return { var: false };
  const temizYol = istek.yol.replace(/^\/+/, "");
  if (!temizYol) return { var: false };

  const client = r2S3IstemcisiOlustur(r2, istek.fetcher);
  try {
    const yanit = await client.send(
      new HeadObjectCommand({
        Bucket: r2.bucketName,
        Key: temizYol,
      }),
    );
    const hamGenislik = Number(yanit.Metadata?.width);
    const hamYukseklik = Number(yanit.Metadata?.height);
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
  } finally {
    client.destroy();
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
      throw new Error("Depo yolu boş olamaz.");
    }
    const client = r2S3IstemcisiOlustur(r2, istek.fetcher);
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: r2.bucketName,
          Key: temizYol,
          Body: istek.bayt,
          ContentType: istek.contentType,
          CacheControl: `public, max-age=${istek.cacheControl}, immutable`,
          Metadata: temizMetadata(istek.metadata),
        }),
      );
      return `${r2.publicUrl}/${anahtarKodla(temizYol)}`;
    } catch (err) {
      const kod = s3HataDurumKodu(err);
      if (kod !== null) {
        throw new Error(`R2 yukleme hatasi: HTTP ${kod}`);
      }
      throw new Error("R2 yukleme hatasi");
    } finally {
      client.destroy();
    }
  }

  if (!istek.admin) {
    throw new Error("Depo istemcisi bulunamadı.");
  }

  const { error } = await istek.admin.storage.from(KOVA).upload(istek.yol, istek.bayt, {
    contentType: istek.contentType,
    cacheControl: istek.cacheControl,
    upsert: istek.upsert ?? false,
  });
  if (error) {
    throw new Error(error.message || "Depoya yüklenemedi.");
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

  const client = r2S3IstemcisiOlustur(r2, fetcher);
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: r2.bucketName,
        Key: anahtar,
      }),
    );
    return true;
  } catch (err) {
    return s3HataDurumKodu(err) === 404;
  } finally {
    client.destroy();
  }
}

export async function vitrinR2OnekSil(
  onek: string,
  fetcher?: typeof fetch,
): Promise<number> {
  if (paylasimliOnekMi(onek)) return 0;
  const prefix = guvenliR2OnekiHazirla(onek);
  if (!prefix || paylasimliOnekMi(prefix)) return 0;

  let client: S3Client | null = null;
  try {
    const r2 = r2Yapilandirmasi();
    if (!r2) return 0;

    client = r2S3IstemcisiOlustur(r2, fetcher);
    const silinecekler: string[] = [];
    const gorulenTokenlar = new Set<string>();
    let continuationToken: string | undefined;

    for (let sayfa = 0; sayfa < S3_MAX_SAYFA; sayfa++) {
      const listeYaniti = await client.send(
        new ListObjectsV2Command({
          Bucket: r2.bucketName,
          MaxKeys: S3_LIST_LIMIT,
          Prefix: prefix,
          ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
        }),
      );

      const anahtarlar = (listeYaniti.Contents ?? [])
        .map((nesne) => String(nesne.Key ?? "").trim())
        .filter((anahtar) => anahtar.length > 0 && anahtar.startsWith(prefix));
      silinecekler.push(...anahtarlar);

      const sonrakiToken = listeYaniti.NextContinuationToken?.trim();
      if (!listeYaniti.IsTruncated || !sonrakiToken || gorulenTokenlar.has(sonrakiToken)) break;
      gorulenTokenlar.add(sonrakiToken);
      continuationToken = sonrakiToken;
    }

    if (silinecekler.length === 0) return 0;

    let toplamSilinen = 0;
    for (let i = 0; i < silinecekler.length; i += S3_LIST_LIMIT) {
      const parca = silinecekler.slice(i, i + S3_LIST_LIMIT);
      const silmeYaniti = await client.send(
        new DeleteObjectsCommand({
          Bucket: r2.bucketName,
          Delete: {
            Objects: parca.map((Key) => ({ Key })),
          },
        }),
      );
      const silinenSayisi = silmeYaniti.Deleted?.length ?? 0;
      const hataSayisi = silmeYaniti.Errors?.length ?? 0;
      toplamSilinen +=
        silinenSayisi > 0 ? silinenSayisi : Math.max(0, parca.length - hataSayisi);
    }

    return toplamSilinen;
  } catch (hata) {
    const kod = s3HataDurumKodu(hata);
    console.error(
      "[gorsel-depo] R2 silme hatası:",
      kod !== null
        ? `R2 HTTP ${kod}`
        : hata instanceof Error
          ? hata.message
          : "bilinmeyen hata",
    );
    return 0;
  } finally {
    client?.destroy();
  }
}

export async function vitrinR2GorselleriniSil(
  slug: string,
  fetcher?: typeof fetch,
): Promise<number> {
  if (paylasimliOnekMi(slug)) return 0;
  const guvenliSlug = slug.replace(/[^a-zA-Z0-9-]/g, "");
  if (!guvenliSlug) return 0;
  return vitrinR2OnekSil(`${guvenliSlug}/`, fetcher);
}
