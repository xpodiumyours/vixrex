"use client";

import { useState } from "react";
import {
  EK_FATURA_PAKET_LISTESI,
  KATMAN_SOZLESMELERI,
  UCRETLI_PAKET_LISTESI,
  kurusTLMetni,
  type KatmanSozlesmesi,
} from "@/lib/fiyatlandirma";

function katmanHaklari(katman: KatmanSozlesmesi): string[] {
  const haklar = [
    `${katman.kotalar.faturaAdet} fatura okuma · ${katman.kotalar.faturaSatir} ürün satırı`,
    `${katman.kotalar.aktifUrun} yayındaki ürün`,
    `${katman.kotalar.blogYazisi} mağaza rehber yazısı`,
    `${katman.kotalar.asistanMesaj} mağaza asistanı düzenlemesi`,
    katman.kotalar.raftaAyirt ? "2 Saat Rafta Ayırt" : "Temel kartvizit sınırı",
  ];
  if (katman.kotalar.googleMerchant) haklar.push("Google Yerel Mağaza Rafı");
  if (katman.kotalar.tamGeoDizin) haklar.push("İlçe & Marka Keşfet");
  return haklar;
}

export function FiyatlandirmaKartlari() {
  const [donem, setDonem] = useState<"aylik" | "yillik">("aylik");
  const aylikMi = donem === "aylik";
  const deneme = KATMAN_SOZLESMELERI.tanisma;
  const pasif = KATMAN_SOZLESMELERI.pasif_kartvizit;
  const denemeMetni = `Kredi kartı gerekmeden ${deneme.denemeGun ?? 14} gün boyunca ${deneme.kotalar.faturaAdet} fatura (${deneme.kotalar.faturaSatir} satır), ${deneme.kotalar.aktifUrun} ürün ve 2 Saat Rafta Ayırt ile mağazanı kur. Abone olmazsan hiçbir verin silinmez; mağazan ${pasif.kotalar.aktifUrun} ürünlük ${pasif.ad} olarak yayında kalır.`;

  return (
    <div className="min-w-0">
      <div
        role="group"
        aria-label="Ödeme dönemi"
        className="mt-4 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-lp-border bg-lp-surface p-1.5 sm:mt-6"
      >
        <button
          type="button"
          aria-pressed={aylikMi}
          onClick={() => setDonem("aylik")}
          className={`min-w-0 rounded-xl px-3 py-2 text-xs font-extrabold transition ${aylikMi ? "bg-lp-primary text-lp-on-primary" : "text-lp-text-alt hover:bg-lp-surface-soft"}`}
        >
          Aylık Ödeme
        </button>
        <button
          type="button"
          aria-pressed={!aylikMi}
          onClick={() => setDonem("yillik")}
          className={`min-w-0 rounded-xl px-3 py-2 text-xs font-extrabold transition ${!aylikMi ? "bg-lp-primary text-lp-on-primary" : "text-lp-text-alt hover:bg-lp-surface-soft"}`}
        >
          Yıllık Peşin (2 Ay Bizden)
        </button>
      </div>

      <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 sm:mt-5 md:grid-cols-3">
        {UCRETLI_PAKET_LISTESI.map((katman) => (
          <article
            key={katman.kod}
            className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border p-4 sm:p-6 ${katman.oneCikan ? "border-lp-primary bg-lp-surface-soft" : "border-lp-border bg-lp-surface"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="min-w-0 text-[15px] font-black text-lp-text sm:text-lg">{katman.ad}</h3>
              {katman.oneCikan ? (
                <span className="rounded-full bg-lp-primary px-2.5 py-1 text-[10px] font-black text-lp-on-primary">
                  En Çok Tercih Edilen
                </span>
              ) : null}
            </div>
            {katman.aciklama ? (
              <p className="mt-2 text-[11.5px] leading-[18px] text-lp-muted sm:text-xs sm:leading-5">{katman.aciklama}</p>
            ) : null}
            <p className="mt-3 break-words text-[22px] font-black text-lp-secondary sm:mt-4 sm:text-3xl">
              {kurusTLMetni(aylikMi ? katman.lansmanAylikKurus : katman.lansmanYillikKurus)}
              <span className="text-xs font-bold text-lp-text-alt sm:text-sm">
                {" "}/ {aylikMi ? "ay" : "yıl"}
              </span>
            </p>
            <p className="mt-1 text-[11px] font-bold text-lp-muted sm:text-xs">
              {aylikMi
                ? `Yıllık peşin: ${kurusTLMetni(katman.lansmanYillikKurus)} / yıl (2 ay bizden)`
                : `Aylık ödeme: ${kurusTLMetni(katman.lansmanAylikKurus)} / ay`}
            </p>
            <p className="mt-1 text-[11px] font-extrabold text-lp-secondary sm:text-xs">%0 satış komisyonu</p>
            <ul className="mt-3 min-w-0 flex-1 space-y-1.5 text-[11.5px] leading-[18px] text-lp-text-alt sm:text-xs sm:leading-5">
              {katmanHaklari(katman).map((hak) => (
                <li key={hak}>{hak}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <section
        aria-labelledby="kartsiz-baslangic-basligi"
        className="mt-5 min-w-0 rounded-2xl border border-lp-primary/40 bg-lp-surface p-4 sm:mt-6 sm:p-5"
      >
        <h2 id="kartsiz-baslangic-basligi" className="text-sm font-black text-lp-text sm:text-base">
          14 Gün Kartsız Başlangıç
        </h2>
        <p className="mt-2 text-[12px] leading-relaxed text-lp-muted sm:text-sm">{denemeMetni}</p>
      </section>

      <section aria-labelledby="ek-paket-basligi" className="mt-5 min-w-0 sm:mt-6">
        <h2 id="ek-paket-basligi" className="text-sm font-black text-lp-text sm:text-base">
          Sezonluk Ek Fatura Paketleri
        </h2>
        <p className="mt-1 text-[12px] text-lp-muted sm:text-sm">Aylık sıfırlanmaz, kullanıldıkça düşer.</p>
        <ul className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
          {EK_FATURA_PAKET_LISTESI.map((ekPaket) => (
            <li
              key={ekPaket.kod}
              className="min-w-0 overflow-hidden rounded-2xl border border-lp-border bg-lp-surface px-4 py-3 sm:px-5 sm:py-4"
            >
              <p className="break-words text-[12px] font-extrabold text-lp-text sm:text-sm">
                {ekPaket.ad}:{" "}
                <span className="text-lp-secondary">{kurusTLMetni(ekPaket.lansmanKurus)}</span>
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
