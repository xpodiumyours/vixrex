import Image from "next/image";
import Link from "next/link";

export interface YazmaSonucu {
  tuketiciDogrulandi?: boolean;
  toplam: number;
  yayinda: number;
  hazir?: number;
  taslak: number;
  hatali: number;
  satirlar: Array<{ sira: number; ad: string; durum: string; sebep?: string; id?: string; gorsel?: string | null }>;
}

export interface FaturaSonucKarti {
  sira: number;
  ad: string;
  fiyat: string;
  gorsel: string | null;
  durum?: "yayinda" | "hazir";
}

interface FaturaIslemSonucuProps {
  sonuc: YazmaSonucu;
  kartlar: FaturaSonucKarti[];
  storeSlug: string;
  storePublished?: boolean;
  hata: string | null;
  yukleniyor: boolean;
  baglantiKopyalandi: boolean;
  onYayinla: () => void;
  onPaylas: () => void;
  onKartlaraDon: () => void;
  onYeniFatura: () => void;
  onClose?: () => void;
}

export function FaturaIslemSonucu({ sonuc, kartlar, storeSlug, storePublished = true, hata, yukleniyor, baglantiKopyalandi,
  onYayinla, onPaylas, onKartlaraDon, onYeniFatura, onClose }: FaturaIslemSonucuProps) {
  const yayinlanabilirTaslak = sonuc.satirlar.filter((satir) => satir.durum === "taslak" && satir.id).length;
  return (
    <>
      {kartlar.length > 0 && (
        <section className="fatura-vitrin-hazir">
          <h4>Hazırlanan ürünler</h4>
          <ul className="fatura-vitrin-izgara">
            {kartlar.map((kart) => (
              <li key={kart.sira}>
                {kart.gorsel ? <Image src={kart.gorsel} alt={kart.ad} width={64} height={64} loading="lazy" unoptimized />
                  : <div className="fatura-kart-gorselsiz">Görsel bulunamadı</div>}
                <span>{kart.ad}</span>
                {kart.fiyat && <strong>{kart.fiyat} TL</strong>}
                {kart.durum === "hazir" && <small>İzin bekliyor — tüketici vitrininde görünmüyor</small>}
              </li>
            ))}
          </ul>
          <div className="fatura-araclar">
            {storePublished ? (
              <>
                <a className="fatura-birincil" href={`/v/${encodeURIComponent(storeSlug)}`} target="_blank" rel="noreferrer">Vitrini aç</a>
                <button type="button" onClick={onPaylas} disabled={yukleniyor}>
                  {baglantiKopyalandi ? "Bağlantı kopyalandı" : "Vitrini paylaş"}
                </button>
              </>
            ) : (
              <Link className="fatura-birincil" href="/app/vixrex">
                Vitrini Tamamla ve Yayınla →
              </Link>
            )}
          </div>
        </section>
      )}
      <ul className="fatura-ozet" role="status">
        {sonuc.yayinda > 0 && <li><strong>{sonuc.yayinda}</strong> ürün {!storePublished
          ? "hazır — vitrinini yayınladığında müşterilere görünecek"
          : sonuc.tuketiciDogrulandi
            ? "vitrinde görünüyor"
            : "için yayın kaydı alındı; tüketici görünümü doğrulanamadı"}</li>}
        {(sonuc.hazir ?? 0) > 0 && <li><strong>{sonuc.hazir}</strong> ürün hazır — üretici görsel izni
          doğrulanınca vitrinde görünecek; şu an tüketiciye gösterilmiyor</li>}
        {sonuc.taslak > 0 && <li><strong>{sonuc.taslak}</strong> ürün taslak — yayınlamadan görünmez</li>}
        {sonuc.hatali > 0 && <li><strong>{sonuc.hatali}</strong> satır eklenemedi</li>}
      </ul>
      <ul className="fatura-satir-ozet">
        {sonuc.satirlar.filter((satir) => satir.durum !== "yayinda" && satir.durum !== "hazir").map((satir) => (
          <li key={satir.sira}>{satir.ad} — {satir.sebep ?? satir.durum}</li>
        ))}
      </ul>
      {hata && <p className="fatura-hata" role="alert">{hata}</p>}
      <div className="fatura-sonuc-islemleri">
        {!storePublished && (
          <Link className="fatura-birincil" href="/app/vixrex">
            Vitrini Tamamla ve Yayınla →
          </Link>
        )}
        {yayinlanabilirTaslak > 0 && (
          <button type="button" className={storePublished ? "fatura-birincil" : "fatura-ikincil"} onClick={onYayinla} disabled={yukleniyor}>
            {yukleniyor ? "Yayınlanıyor…" : storePublished ? `${yayinlanabilirTaslak} ürünü yayınla` : `${yayinlanabilirTaslak} ürünü yayına hazırla`}
          </button>
        )}
        <button type="button" className="fatura-ikincil" onClick={onKartlaraDon} disabled={yukleniyor}>Kartları düzenle</button>
        <button type="button" className="fatura-ikincil" onClick={onYeniFatura} disabled={yukleniyor}>Başka fatura ekle</button>
        {onClose && <button type="button" className="fatura-ikincil" onClick={onClose} disabled={yukleniyor}>Kapat</button>}
      </div>
    </>
  );
}
