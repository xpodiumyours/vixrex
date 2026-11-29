import { VixrexAvatar } from "@/app/v/[slug]/components/VixrexAvatar";

interface FaturaAkisBasligiProps {
  adim: "sec" | "okunuyor" | "urunler" | "yaziliyor" | "bitti";
  baslik: string;
  aciklama: string;
  yayinDogrulandi?: boolean;
  onAdimSec?: (hedef: "sec" | "okunuyor" | "urunler") => void;
  okumaAktif?: boolean;
  kartHazir?: boolean;
}

const ADIMLAR: Array<{ anahtar: "sec" | "okunuyor" | "urunler"; etiket: string }> = [
  { anahtar: "sec", etiket: "1. Yükleme" },
  { anahtar: "okunuyor", etiket: "2. Canlı Okuma" },
  { anahtar: "urunler", etiket: "3. Ürün Kartları" },
];

export function FaturaAkisBasligi({
  adim,
  baslik,
  aciklama,
  yayinDogrulandi = false,
  onAdimSec,
  okumaAktif = false,
  kartHazir = false,
}: FaturaAkisBasligiProps) {
  const aktifIndex = adim === "sec" ? 0 : adim === "okunuyor" ? 1 : 2;
  return (
    <header className="fatura-akis-basligi">
      <div className="fatura-ust-serit">
        <div className="fatura-marka-blok">
          <VixrexAvatar size={28} decorative />
          <div>
            <span className="fatura-asistan-adi">Vixrex</span>
            <span className="fatura-marka-alt">Faturadan Vitrine</span>
          </div>
        </div>

        <nav className="fatura-sayfa-sekmeleri" aria-label="Sayfa akışı">
          {ADIMLAR.map((item, index) => {
            const aktif = adim === item.anahtar || (item.anahtar === "urunler" && (adim === "yaziliyor" || adim === "bitti"));
            const tamam = index < aktifIndex || yayinDogrulandi;
            const tiklanabilir =
              Boolean(onAdimSec) &&
              ((item.anahtar === "sec" && adim !== "yaziliyor") ||
                (item.anahtar === "okunuyor" && okumaAktif) ||
                (item.anahtar === "urunler" && kartHazir && adim !== "yaziliyor"));
            return (
              <button
                key={item.anahtar}
                type="button"
                disabled={!tiklanabilir && !aktif}
                onClick={() => tiklanabilir && onAdimSec?.(item.anahtar)}
                className={`fatura-sekme-hap${aktif ? " fatura-sekme-aktif" : tamam ? " fatura-sekme-tamam" : ""}`}
                aria-current={aktif ? "step" : undefined}
              >
                {item.etiket}
              </button>
            );
          })}
        </nav>
      </div>

      {(baslik.trim() || aciklama.trim()) && (
        <div className="fatura-baslik-metin">
          {baslik.trim() && <h3>{baslik}</h3>}
          {aciklama.trim() && <p className="fatura-aciklama">{aciklama}</p>}
        </div>
      )}
    </header>
  );
}
