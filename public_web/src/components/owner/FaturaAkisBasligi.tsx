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

export function FaturaAkisBasligi({
  adim,
  baslik,
  aciklama,
  yayinDogrulandi = false,
  onAdimSec,
  okumaAktif = false,
  kartHazir = false,
}: FaturaAkisBasligiProps) {
  const secAktif = adim === "sec";
  const okumaVeKartAktif = !secAktif;
  const secTiklanabilir = Boolean(onAdimSec) && adim !== "yaziliyor";
  const okumaVeKartTiklanabilir =
    Boolean(onAdimSec) && adim !== "yaziliyor" && (okumaAktif || kartHazir);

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
          <button
            type="button"
            disabled={!secTiklanabilir && !secAktif}
            onClick={() => secTiklanabilir && onAdimSec?.("sec")}
            className={`fatura-sekme-hap${secAktif ? " fatura-sekme-aktif" : " fatura-sekme-tamam"}`}
            aria-current={secAktif ? "step" : undefined}
          >
            1. Fatura Girişi
          </button>
          <button
            type="button"
            disabled={!okumaVeKartTiklanabilir && !okumaVeKartAktif}
            onClick={() => {
              if (!okumaVeKartTiklanabilir) return;
              onAdimSec?.(okumaAktif ? "okunuyor" : "urunler");
            }}
            className={`fatura-sekme-hap${okumaVeKartAktif ? " fatura-sekme-aktif" : yayinDogrulandi ? " fatura-sekme-tamam" : ""}`}
            aria-current={okumaVeKartAktif ? "step" : undefined}
          >
            2. Okuma &amp; Ürün Kartları
          </button>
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
