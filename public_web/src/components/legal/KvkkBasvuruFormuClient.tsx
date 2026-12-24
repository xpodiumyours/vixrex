"use client";

import { useState } from "react";
import { RESMI_KUNYE } from "@/lib/resmiKunye";

const TALEP_KONULARI = [
  "Kişisel verilerimin işlenip işlenmediğini öğrenmek ve bilgi talep etmek (KVKK m. 11/1-a, b)",
  "İşlenme amacını ve yurt içi / yurt dışı aktarılan üçüncü kişileri öğrenmek (KVKK m. 11/1-c, ç)",
  "Eksik veya yanlış işlenen kişisel verilerimin düzeltilmesini istemek (KVKK m. 11/1-d)",
  "Kişisel verilerimin silinmesini veya yok edilmesini talep etmek (KVKK m. 11/1-e)",
  "Otomatik sistem analizine itiraz etmek veya kanuna aykırı işleme zararının giderilmesini talep etmek (KVKK m. 11/1-g, ğ)",
] as const;

export function KvkkBasvuruFormuClient() {
  const [adSoyad, setAdSoyad] = useState("");
  const [eposta, setEposta] = useState("");
  const [telefon, setTelefon] = useState("");
  const [iliskiTuru, setIliskiTuru] = useState("Vitrin Sahibi / İşletme Kullanıcısı");
  const [seciliKonu, setSeciliKonu] = useState<string>(TALEP_KONULARI[0]);
  const [aciklama, setAciklama] = useState("");
  const [yanitTercihi, setYanitTercihi] = useState("E-posta adresime gönderilsin");

  function epostaTaslagiOlustur(): string {
    const konu = "KVKK Bilgi ve Başvuru Talebi";
    const satirlar = [
      `Veri Sorumlusu: ${RESMI_KUNYE.ticaretUnvani}`,
      `Adres: ${RESMI_KUNYE.adres}`,
      "",
      `Başvuran Ad Soyad: ${adSoyad.trim() || "-"}`,
      `Kayıtlı E-posta: ${eposta.trim() || "-"}`,
      `Telefon: ${telefon.trim() || "-"}`,
      `Platform İlişki Türü: ${iliskiTuru}`,
      `Talep Konusu: ${seciliKonu}`,
      `Yanıt Bildirim Tercihi: ${yanitTercihi}`,
      "",
      "Talep Detayı:",
      aciklama.trim() || "-",
    ];
    return `mailto:${RESMI_KUNYE.eposta}?subject=${encodeURIComponent(konu)}&body=${encodeURIComponent(satirlar.join("\n"))}`;
  }

  return (
    <div className="mt-6 space-y-4 rounded-2xl border border-lp-border bg-lp-surface p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="kvkk-ad-soyad" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
            Ad Soyad *
          </label>
          <input
            id="kvkk-ad-soyad"
            type="text"
            value={adSoyad}
            onChange={(e) => setAdSoyad(e.target.value)}
            placeholder="Adınız ve soyadınız"
            className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
          />
        </div>
        <div>
          <label htmlFor="kvkk-eposta" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
            Kayıtlı E-posta Adresi *
          </label>
          <input
            id="kvkk-eposta"
            type="email"
            value={eposta}
            onChange={(e) => setEposta(e.target.value)}
            placeholder="ornek@eposta.com"
            className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="kvkk-telefon" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
            Telefon ve Tebligat Adresi
          </label>
          <input
            id="kvkk-telefon"
            type="text"
            value={telefon}
            onChange={(e) => setTelefon(e.target.value)}
            placeholder="05xx xxx xx xx / Yazılı tebligat adresi"
            className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
          />
        </div>
        <div>
          <label htmlFor="kvkk-iliski" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
            Vixrex ile İlişkiniz
          </label>
          <select
            id="kvkk-iliski"
            value={iliskiTuru}
            onChange={(e) => setIliskiTuru(e.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
          >
            <option value="Vitrin Sahibi / İşletme Kullanıcısı">Vitrin Sahibi / İşletme Kullanıcısı</option>
            <option value="Vitrin Ziyaretçisi / Rafta Ürün Ayırtma Müşterisi">Vitrin Ziyaretçisi / Rafta Ürün Ayırtma Müşterisi</option>
            <option value="Fatura veya İçerikte Adı Geçen Üçüncü Kişi">Fatura veya İçerikte Adı Geçen Üçüncü Kişi</option>
            <option value="Diğer İlgili Kişi">Diğer İlgili Kişi</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="kvkk-talep-konusu" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
          KVKK Madde 11 Kapsamındaki Talep Konusu
        </label>
        <select
          id="kvkk-talep-konusu"
          value={seciliKonu}
          onChange={(e) => setSeciliKonu(e.target.value)}
          className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
        >
          {TALEP_KONULARI.map((konu) => (
            <option key={konu} value={konu}>
              {konu}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="kvkk-aciklama" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
          Talebinizin Açıklaması (Varsa ilgili vitrin adresi) *
        </label>
        <textarea
          id="kvkk-aciklama"
          rows={4}
          value={aciklama}
          onChange={(e) => setAciklama(e.target.value)}
          placeholder="Talebinizi ve varsa ilgili vitrin bağlantısını (ör. vixrex.com/v/ornek-vitrin) açıkça yazınız..."
          className="mt-1.5 w-full rounded-xl border border-lp-border bg-lp-bg-light p-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
        />
      </div>

      <div>
        <label htmlFor="kvkk-yanit" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
          Yanıt Bildirim Yöntemi
        </label>
        <select
          id="kvkk-yanit"
          value={yanitTercihi}
          onChange={(e) => setYanitTercihi(e.target.value)}
          className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
        >
          {optionListesi().map((secenek) => (
            <option key={secenek} value={secenek}>
              {secenek}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-lp-border bg-lp-bg-light p-3.5 text-xs leading-relaxed text-lp-muted">
        <strong className="text-lp-text">Islak İmza Alanı (Yazılı Başvurular İçin):</strong> Başvuru Tarihi: ___ / ___ / 202_ · İmza: ____________________
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1 print:hidden">
        <a
          href={epostaTaslagiOlustur()}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-lp-primary px-5 text-xs font-black text-lp-on-primary transition hover:brightness-110"
        >
          Kayıtlı E-posta ile Gönder ({RESMI_KUNYE.eposta})
        </a>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-lp-border bg-lp-bg-light px-4 text-xs font-extrabold text-lp-text transition hover:border-lp-primary cursor-pointer"
        >
          Yazılı Başvuru İçin Yazdır / PDF Kaydet
        </button>
      </div>
    </div>
  );
}

function optionListesi(): readonly string[] {
  return ["E-posta adresime gönderilsin", "Tebligat adresime yazılı gönderilsin"];
}
