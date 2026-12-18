"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type YoneticiBasvuru = {
  id: string;
  takipKodu: string;
  markaAdi: string;
  kapsam: string;
  durum: string;
  hedefUrl: string;
  hedefAlanAdi: string | null;
  hedefR2Anahtari: string | null;
  basvuranAdSoyad: string;
  basvuranSifat: string;
  basvuranEposta: string;
  basvuranTelefon: string;
  hakSahipligiKaniti: string;
  olusturulmaTarihi: string;
  sonuclanmaTarihi: string | null;
  kararNotu: string | null;
  etkilenenUrunSayisi: number;
};

type DurumSonucu = {
  takipKodu: string;
  markaAdi: string;
  kapsam: string;
  durum: string;
  olusturulmaTarihi: string;
  sonuclanmaTarihi: string | null;
  kararNotu: string | null;
};

const KAPSAM_SECENEKLERI = [
  { value: "single_image", label: "Belirli Ürün / Görsel Bağlantısı" },
  { value: "entire_domain", label: "Üretici Alan Adının Tamamı — Otomatik Görsel Çekimini Kapat" },
] as const;

function durumEtiketi(durum: string): string {
  if (durum === "approved") return "Onaylandı";
  if (durum === "rejected") return "Reddedildi";
  return "İnceleniyor";
}

function kapsamEtiketi(kapsam: string): string {
  if (kapsam === "entire_domain") return "Üretici Alan Adının Tamamı";
  return "Belirli Ürün / Görsel";
}

function sifatEtiketi(sifat: string): string {
  if (sifat === "authorized_representative") return "Yetkili Vekil / Avukat";
  return "Marka / Eser Sahibi";
}

function tarihGoster(deger: string | null): string {
  if (!deger) return "-";
  const tarih = new Date(deger);
  if (Number.isNaN(tarih.getTime())) return deger;
  return tarih.toLocaleString("tr-TR");
}

type AlindiOzet = {
  takipKodu: string;
  markaAdi: string;
  kapsam: string;
  hedef: string;
  olusturulmaTarihi: string;
  durum: string;
  sonuclanmaTarihi?: string | null;
  kararNotu?: string | null;
};

function baslangicParametreleri() {
  if (typeof window === "undefined") {
    return { kapsam: "single_image" as const, hedef: "", alan: "", marka: "", takip: "" };
  }
  const params = new URLSearchParams(window.location.search);
  const kapsamParam = params.get("kapsam");
  const hedef = params.get("hedef") || "";
  const alan = params.get("alan") || "";
  const marka = params.get("marka") || "";
  const takip = params.get("takip") || "";
  if (kapsamParam === "entire_domain" || (alan && kapsamParam !== "single_image")) {
    return { kapsam: "entire_domain" as const, hedef, alan, marka, takip };
  }
  return { kapsam: "single_image" as const, hedef, alan, marka, takip };
}

export function TelifBildirimiClient() {
  const [baslangic] = useState(baslangicParametreleri);
  const [requesterName, setRequesterName] = useState("");
  const [requesterRole, setRequesterRole] = useState("brand_owner");
  const [requesterEmail, setRequesterEmail] = useState("");
  const [requesterPhone, setRequesterPhone] = useState("");
  const [brandName, setBrandName] = useState(baslangic.marka);
  const [ownershipProof, setOwnershipProof] = useState("");
  const [scope, setScope] = useState<"single_image" | "entire_domain">(baslangic.kapsam);
  const [targetUrl, setTargetUrl] = useState(baslangic.kapsam === "single_image" ? baslangic.hedef : "");
  const [targetDomain, setTargetDomain] = useState(baslangic.kapsam === "entire_domain" ? (baslangic.alan || baslangic.hedef || "") : "");
  const [goodFaithDeclared, setGoodFaithDeclared] = useState(false);
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [formHatasi, setFormHatasi] = useState<string | null>(null);
  const [alindiTakipKodu, setAlindiTakipKodu] = useState<string | null>(null);
  const [alindiTarih, setAlindiTarih] = useState<string | null>(null);
  const [alindiOzet, setAlindiOzet] = useState<AlindiOzet | null>(null);
  const [kopyalandiKod, setKopyalandiKod] = useState<string | null>(null);

  const [sorguKodu, setSorguKodu] = useState(baslangic.takip);
  const [sorguYukleniyor, setSorguYukleniyor] = useState(Boolean(baslangic.takip));
  const [sorguHatasi, setSorguHatasi] = useState<string | null>(null);
  const [sorguSonucu, setSorguSonucu] = useState<DurumSonucu | null>(null);

  const [yonetici, setYonetici] = useState(false);
  const [yoneticiYukleniyor, setYoneticiYukleniyor] = useState(true);
  const [yoneticiHatasi, setYoneticiHatasi] = useState<string | null>(null);
  const [basvurular, setBasvurular] = useState<YoneticiBasvuru[]>([]);
  const [islemYapanId, setIslemYapanId] = useState<string | null>(null);
  const [kararNotlari, setKararNotlari] = useState<Record<string, string>>({});

  async function yoneticiTokenAl(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  async function yoneticiBasvurulariniYukle() {
    setYoneticiYukleniyor(true);
    setYoneticiHatasi(null);
    try {
      const token = await yoneticiTokenAl();
      if (!token) {
        setYonetici(false);
        setBasvurular([]);
        return;
      }
      const yanit = await fetch("/api/copyright-takedown", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const veri = (await yanit.json().catch(() => null)) as
        | { yonetici?: boolean; basvurular?: YoneticiBasvuru[]; hata?: string }
        | null;
      if (!yanit.ok || !veri?.yonetici) {
        setYonetici(false);
        setBasvurular([]);
        return;
      }
      setYonetici(true);
      setBasvurular(Array.isArray(veri.basvurular) ? veri.basvurular : []);
    } catch {
      setYonetici(false);
      setBasvurular([]);
    } finally {
      setYoneticiYukleniyor(false);
    }
  }

  useEffect(() => {
    const baslangic = baslangicParametreleri();
    queueMicrotask(() => {
      setBrandName(baslangic.marka);
      setScope(baslangic.kapsam);
      if (baslangic.kapsam === "entire_domain") {
        setTargetDomain(baslangic.alan || baslangic.hedef || "");
        setTargetUrl("");
      } else {
        setTargetUrl(baslangic.hedef);
        setTargetDomain("");
      }
      if (baslangic.takip) {
        setSorguKodu(baslangic.takip);
        setSorguYukleniyor(true);
      }
    });
    if (!baslangic.takip) return;
    let iptal = false;
    void (async () => {
      try {
        const yanit = await fetch(`/api/copyright-takedown?takipKodu=${encodeURIComponent(baslangic.takip)}`, {
          method: "GET",
          cache: "no-store",
        });
        const veri = (await yanit.json().catch(() => null)) as { basvuru?: DurumSonucu; hata?: string } | null;
        if (iptal) return;
        if (!yanit.ok || !veri?.basvuru) {
          setSorguHatasi(veri?.hata || "Başvuru bulunamadı.");
          return;
        }
        setSorguSonucu(veri.basvuru);
      } catch {
        if (!iptal) setSorguHatasi("Başvuru durumu okunamadı.");
      } finally {
        if (!iptal) setSorguYukleniyor(false);
      }
    })();
    return () => {
      iptal = true;
    };
  }, []);

  useEffect(() => {
    let iptal = false;
    async function yukle() {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token ?? null;
        if (iptal) return;
        if (!token) {
          if (!iptal) {
            setYonetici(false);
            setBasvurular([]);
          }
          return;
        }
        const yanit = await fetch("/api/copyright-takedown", {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const veri = (await yanit.json().catch(() => null)) as
          | { yonetici?: boolean; basvurular?: YoneticiBasvuru[]; hata?: string }
          | null;
        if (iptal) return;
        if (!yanit.ok || !veri?.yonetici) {
          if (!iptal) {
            setYonetici(false);
            setBasvurular([]);
          }
          return;
        }
        if (!iptal) {
          setYonetici(true);
          setBasvurular(Array.isArray(veri.basvurular) ? veri.basvurular : []);
        }
      } catch {
        if (!iptal) {
          setYonetici(false);
          setBasvurular([]);
        }
      } finally {
        if (!iptal) {
          setYoneticiYukleniyor(false);
        }
      }
    }
    void yukle();
    return () => {
      iptal = true;
    };
  }, []);

  function takipBaglantisi(kod: string): string {
    if (typeof window === "undefined") return `/telif-bildirimi?takip=${encodeURIComponent(kod)}`;
    return `${window.location.origin}/telif-bildirimi?takip=${encodeURIComponent(kod)}`;
  }

  function tutanakMetni(ozet: AlindiOzet): string {
    const satirlar = [
      "Vixrex Resmî Uyar-Kaldır Başvuru ve Kayıt Tutanağı",
      "Dayanak: 5846 Sayılı FSEK Ek Madde 4 ve 6563 Sayılı Kanun m. 9",
      "",
      `Takip Kodu: ${ozet.takipKodu}`,
      `Marka Adı: ${ozet.markaAdi}`,
      `Kapsam: ${kapsamEtiketi(ozet.kapsam)}`,
      `Hedef: ${ozet.hedef}`,
      `Durum: ${durumEtiketi(ozet.durum)}`,
      `Oluşturulma: ${tarihGoster(ozet.olusturulmaTarihi)}`,
    ];
    if (ozet.sonuclanmaTarihi) satirlar.push(`Sonuçlanma: ${tarihGoster(ozet.sonuclanmaTarihi)}`);
    if (ozet.kararNotu) satirlar.push(`Karar Notu: ${ozet.kararNotu}`);
    satirlar.push(`Takip Adresi: ${takipBaglantisi(ozet.takipKodu)}`);
    return satirlar.join("\n");
  }

  function tutanakIndir(ozet: AlindiOzet) {
    const blob = new Blob([tutanakMetni(ozet)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const baglanti = document.createElement("a");
    baglanti.href = url;
    baglanti.download = `Vixrex-Telif-Kaydi-${ozet.takipKodu}.txt`;
    document.body.appendChild(baglanti);
    baglanti.click();
    document.body.removeChild(baglanti);
    URL.revokeObjectURL(url);
  }

  async function takipBaglantisiniKopyala(kod: string) {
    const metin = takipBaglantisi(kod);
    try {
      await navigator.clipboard.writeText(metin);
    } catch {
      const alan = document.createElement("textarea");
      alan.value = metin;
      document.body.appendChild(alan);
      alan.select();
      document.execCommand("copy");
      document.body.removeChild(alan);
    }
    setKopyalandiKod(kod);
    window.setTimeout(() => setKopyalandiKod((mevcut) => (mevcut === kod ? null : mevcut)), 2000);
  }

  async function formGonder() {
    setFormHatasi(null);
    setAlindiTakipKodu(null);
    setAlindiTarih(null);
    setAlindiOzet(null);

    if (!requesterName.trim()) {
      setFormHatasi("Ad soyad veya ticari unvan zorunludur.");
      return;
    }
    if (!requesterEmail.trim()) {
      setFormHatasi("Kurumsal e-posta zorunludur.");
      return;
    }
    if (!requesterPhone.trim()) {
      setFormHatasi("Telefon zorunludur.");
      return;
    }
    if (!brandName.trim()) {
      setFormHatasi("Marka adı zorunludur.");
      return;
    }
    if (ownershipProof.trim().length < 5) {
      setFormHatasi("Hak sahipliği beyanı zorunludur.");
      return;
    }
    if (scope === "single_image" && !targetUrl.trim()) {
      setFormHatasi("Ürün veya görsel bağlantısı zorunludur.");
      return;
    }
    if (scope === "entire_domain" && !targetDomain.trim()) {
      setFormHatasi("Üretici alan adı zorunludur.");
      return;
    }
    if (!goodFaithDeclared) {
      setFormHatasi("Hukuki doğruluk beyanını onaylamanız gerekir.");
      return;
    }

    setGonderiliyor(true);
    try {
      const yanit = await fetch("/api/copyright-takedown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requesterName,
          requesterRole,
          requesterEmail,
          requesterPhone,
          brandName,
          ownershipProof,
          scope,
          targetUrl: scope === "entire_domain" ? targetDomain : targetUrl,
          targetDomain: scope === "entire_domain" ? targetDomain : "",
          goodFaithDeclared,
        }),
      });
      const veri = (await yanit.json().catch(() => null)) as
        | { basarili?: boolean; takipKodu?: string; olusturulmaTarihi?: string; hata?: string }
        | null;
      if (!yanit.ok || !veri?.basarili || !veri.takipKodu) {
        setFormHatasi(veri?.hata || "Başvuru gönderilemedi.");
        return;
      }
      const hedefKaydi = scope === "entire_domain" ? targetDomain.trim() : targetUrl.trim();
      const markaKaydi = brandName.trim();
      const kapsamKaydi = scope;
      setAlindiTakipKodu(veri.takipKodu);
      setAlindiTarih(veri.olusturulmaTarihi ?? null);
      setAlindiOzet({
        takipKodu: veri.takipKodu,
        markaAdi: markaKaydi,
        kapsam: kapsamKaydi,
        hedef: hedefKaydi,
        olusturulmaTarihi: veri.olusturulmaTarihi ?? new Date().toISOString(),
        durum: "pending",
      });
      setRequesterName("");
      setRequesterEmail("");
      setRequesterPhone("");
      setBrandName("");
      setOwnershipProof("");
      setTargetUrl("");
      setTargetDomain("");
      setGoodFaithDeclared(false);
    } catch {
      setFormHatasi("Başvuru gönderilemedi.");
    } finally {
      setGonderiliyor(false);
    }
  }

  async function durumSorgula() {
    const kod = sorguKodu.trim();
    if (!kod) {
      setSorguHatasi("Takip kodunu girin.");
      setSorguSonucu(null);
      return;
    }
    setSorguYukleniyor(true);
    setSorguHatasi(null);
    setSorguSonucu(null);
    try {
      const yanit = await fetch(`/api/copyright-takedown?takipKodu=${encodeURIComponent(kod)}`, {
        method: "GET",
        cache: "no-store",
      });
      const veri = (await yanit.json().catch(() => null)) as
        | { basvuru?: DurumSonucu; hata?: string }
        | null;
      if (!yanit.ok || !veri?.basvuru) {
        setSorguHatasi(veri?.hata || "Başvuru bulunamadı.");
        return;
      }
      setSorguSonucu(veri.basvuru);
    } catch {
      setSorguHatasi("Başvuru durumu okunamadı.");
    } finally {
      setSorguYukleniyor(false);
    }
  }

  async function basvuruKararVer(requestId: string, karar: "approved" | "rejected") {
    const token = await yoneticiTokenAl();
    if (!token) {
      setYoneticiHatasi("Oturum bulunamadı.");
      return;
    }
    setIslemYapanId(requestId);
    setYoneticiHatasi(null);
    try {
      const yanit = await fetch("/api/copyright-takedown", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ requestId, karar, kararNotu: (kararNotlari[requestId] ?? "").trim() }),
      });
      const veri = (await yanit.json().catch(() => null)) as { hata?: string } | null;
      if (!yanit.ok) {
        setYoneticiHatasi(veri?.hata || "İşlem tamamlanamadı.");
        return;
      }
      await yoneticiBasvurulariniYukle();
    } catch {
      setYoneticiHatasi("İşlem tamamlanamadı.");
    } finally {
      setIslemYapanId(null);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      {!yoneticiYukleniyor && yonetici ? (
        <section className="space-y-4 rounded-2xl border border-lp-border bg-lp-surface p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">Yönetici Onay Kutusu</p>
              <h2 className="mt-1 text-lg font-black text-lp-text">Gelen Telif Başvuruları</h2>
            </div>
            <button
              type="button"
              onClick={() => void yoneticiBasvurulariniYukle()}
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-lp-border bg-lp-bg-light px-4 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
            >
              Yenile
            </button>
          </div>
          {yoneticiHatasi ? (
            <div className="rounded-xl border border-lp-primary/40 bg-lp-bg-light px-4 py-3 text-sm font-semibold text-lp-text">
              {yoneticiHatasi}
            </div>
          ) : null}
          {basvurular.length === 0 ? (
            <p className="text-sm text-lp-muted">Bekleyen veya sonuçlanan başvuru yok.</p>
          ) : (
            <div className="space-y-3">
              {basvurular.map((basvuru) => (
                <div key={basvuru.id} className="rounded-xl border border-lp-border bg-lp-bg-light p-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-sm font-black text-lp-text">{basvuru.markaAdi}</p>
                        <p className="text-xs text-lp-muted">{basvuru.takipKodu} · {kapsamEtiketi(basvuru.kapsam)}</p>
                        <p className="text-xs text-lp-muted">Durum: {durumEtiketi(basvuru.durum)} · {tarihGoster(basvuru.olusturulmaTarihi)}</p>
                        {basvuru.durum === "approved" ? (
                          <p className="text-xs font-semibold text-lp-primary">Etkilenen ürün: {basvuru.etkilenenUrunSayisi}</p>
                        ) : null}
                      </div>
                      <span className="inline-flex min-h-8 items-center rounded-lg border border-lp-border bg-lp-surface px-3 text-[11px] font-black text-lp-text">
                        {durumEtiketi(basvuru.durum)}
                      </span>
                    </div>
                    <div className="grid gap-2 text-xs text-lp-muted sm:grid-cols-2">
                      <p><span className="font-black text-lp-text">Başvuran:</span> {basvuru.basvuranAdSoyad} · {sifatEtiketi(basvuru.basvuranSifat)}</p>
                      <p><span className="font-black text-lp-text">E-posta:</span> {basvuru.basvuranEposta} · <span className="font-black text-lp-text">Tel:</span> {basvuru.basvuranTelefon}</p>
                    </div>
                    <div className="space-y-1 text-xs text-lp-muted">
                      <p className="break-all"><span className="font-black text-lp-text">Hedef bağlantı:</span> {basvuru.hedefUrl}</p>
                      {basvuru.hedefAlanAdi ? <p><span className="font-black text-lp-text">Alan adı:</span> {basvuru.hedefAlanAdi}</p> : null}
                    </div>
                    <div className="rounded-xl border border-lp-border bg-lp-surface p-3">
                      <p className="text-[11px] font-black uppercase tracking-wide text-lp-primary">Hak Sahipliği / Tescil Beyanı</p>
                      <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-lp-text">{basvuru.hakSahipligiKaniti}</p>
                    </div>
                    {basvuru.durum === "pending" ? (
                      <div className="space-y-3 border-t border-lp-border pt-3">
                        <div>
                          <label htmlFor={`karar-notu-${basvuru.id}`} className="block text-[11px] font-black uppercase tracking-wide text-lp-muted">
                            Karar / Açıklama Notu (isteğe bağlı)
                          </label>
                          <input
                            id={`karar-notu-${basvuru.id}`}
                            type="text"
                            value={kararNotlari[basvuru.id] ?? ""}
                            onChange={(e) => setKararNotlari((onceki) => ({ ...onceki, [basvuru.id]: e.target.value }))}
                            className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={islemYapanId === basvuru.id}
                            onClick={() => void basvuruKararVer(basvuru.id, "approved")}
                            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-lp-primary px-4 text-xs font-black text-lp-on-primary transition hover:brightness-110 disabled:opacity-60"
                          >
                            {islemYapanId === basvuru.id ? "İşleniyor..." : "Onayla ve Görseli Kaldır"}
                          </button>
                          <button
                            type="button"
                            disabled={islemYapanId === basvuru.id}
                            onClick={() => void basvuruKararVer(basvuru.id, "rejected")}
                            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-lp-border bg-lp-bg-editor px-4 text-xs font-extrabold text-lp-text transition hover:border-lp-primary disabled:opacity-60"
                          >
                            Reddet
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {basvuru.durum !== "pending" && basvuru.kararNotu ? (
                      <p className="text-xs text-lp-muted"><span className="font-black text-lp-text">Karar notu:</span> {basvuru.kararNotu}</p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <section className="space-y-4 rounded-2xl border border-lp-border bg-lp-surface p-5 sm:p-6">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">Hak Sahibi Başvurusu</p>
          <h2 className="mt-1 text-lg font-black text-lp-text">Görsel Kaldırma Başvuru Formu</h2>
        </div>

        {alindiTakipKodu ? (
          <div className="rounded-2xl border border-lp-primary/30 bg-lp-primary/10 p-4">
            <p className="text-sm font-black text-lp-text">Başvurunuz alındı.</p>
            <p className="mt-2 text-sm text-lp-text">
              Takip kodunuz: <span className="font-black text-lp-primary">{alindiTakipKodu}</span>
            </p>
            <p className="mt-1 text-xs text-lp-muted">Oluşturulma zamanı: {tarihGoster(alindiTarih)}</p>
            <p className="mt-2 text-xs leading-relaxed text-lp-muted">
              Başvurunuz kayıt altına alındı. Doğrulama sonrası yasal süre içinde sonuçlandırılır.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (alindiOzet) tutanakIndir(alindiOzet);
                }}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-lp-border bg-lp-bg-light px-4 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
              >
                Resmî Kayıt Tutanağını İndir
              </button>
              <button
                type="button"
                onClick={() => void takipBaglantisiniKopyala(alindiTakipKodu)}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-lp-border bg-lp-bg-light px-4 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
              >
                {kopyalandiKod === alindiTakipKodu ? "Bağlantı Kopyalandı" : "Takip Bağlantısını Kopyala"}
              </button>
            </div>
          </div>
        ) : null}

        {formHatasi ? (
          <div className="rounded-xl border border-lp-primary/40 bg-lp-bg-light px-4 py-3 text-sm font-semibold text-lp-text">
            {formHatasi}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="telif-ad-soyad" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
              Ad Soyad / Ticari Unvan *
            </label>
            <input
              id="telif-ad-soyad"
              type="text"
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
            />
          </div>
          <div>
            <label htmlFor="telif-sifat" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
              Başvuran Sıfatı *
            </label>
            <select
              id="telif-sifat"
              value={requesterRole}
              onChange={(e) => setRequesterRole(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
            >
              <option value="brand_owner">Marka / Eser Sahibi</option>
              <option value="authorized_representative">Yetkili Vekil / Avukat</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="telif-eposta" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
              Kurumsal E-posta *
            </label>
            <input
              id="telif-eposta"
              type="email"
              value={requesterEmail}
              onChange={(e) => setRequesterEmail(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
            />
          </div>
          <div>
            <label htmlFor="telif-telefon" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
              Telefon *
            </label>
            <input
              id="telif-telefon"
              type="text"
              value={requesterPhone}
              onChange={(e) => setRequesterPhone(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
            />
          </div>
        </div>

        <div>
          <label htmlFor="telif-marka" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
            Marka Adı *
          </label>
          <input
            id="telif-marka"
            type="text"
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
          />
        </div>

        <div>
          <label htmlFor="telif-beyan" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
            Hak Sahipliği / TÜRKPATENT Tescil Beyanı *
          </label>
          <textarea
            id="telif-beyan"
            rows={4}
            value={ownershipProof}
            onChange={(e) => setOwnershipProof(e.target.value)}
            placeholder="Marka veya eser üzerindeki hak sahipliğinizi, varsa tescil numarasını ve yetki belgenizi açıklayın."
            className="mt-1.5 w-full rounded-xl border border-lp-border bg-lp-bg-light p-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="telif-kapsam" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
              Talep Kapsamı *
            </label>
            <select
              id="telif-kapsam"
              value={scope}
              onChange={(e) => setScope(e.target.value === "entire_domain" ? "entire_domain" : "single_image")}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
            >
              {KAPSAM_SECENEKLERI.map((secenek) => (
                <option key={secenek.value} value={secenek.value}>
                  {secenek.label}
                </option>
              ))}
            </select>
          </div>
          {scope === "entire_domain" ? (
            <div>
              <label htmlFor="telif-alan-adi" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
                Üretici Alan Adı *
              </label>
              <input
                id="telif-alan-adi"
                type="text"
                value={targetDomain}
                onChange={(e) => setTargetDomain(e.target.value)}
                placeholder="ornekmarka.com"
                className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="telif-hedef" className="block text-xs font-black uppercase tracking-wide text-lp-muted">
                Ürün veya Görsel Bağlantısı *
              </label>
              <input
                id="telif-hedef"
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://vixrex.com/v/ornek/urun/ornek-urun veya https://ornekmarka.com/urun"
                className="mt-1.5 min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
              />
            </div>
          )}
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-lp-border bg-lp-bg-light p-3.5 text-xs leading-relaxed text-lp-muted">
          <input
            type="checkbox"
            checked={goodFaithDeclared}
            onChange={(e) => setGoodFaithDeclared(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-lp-border"
          />
          <span>
            Bu bildirimin doğru olduğunu, ilgili marka veya eser üzerinde hak sahibi ya da yetkili temsilci olduğumu ve kötü niyetli başvurunun hukuki sorumluluğunu kabul ettiğimi beyan ederim.
          </span>
        </label>

        <div className="pt-1">
          <button
            type="button"
            disabled={gonderiliyor}
            onClick={() => void formGonder()}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-lp-primary px-5 text-xs font-black text-lp-on-primary transition hover:brightness-110 disabled:opacity-60"
          >
            {gonderiliyor ? "Gönderiliyor..." : "Başvuruyu Gönder"}
          </button>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-lp-border bg-lp-surface p-5 sm:p-6">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-lp-primary">Başvuru Durumu</p>
          <h2 className="mt-1 text-lg font-black text-lp-text">Takip Kodu ile Sorgula</h2>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={sorguKodu}
            onChange={(e) => setSorguKodu(e.target.value)}
            placeholder="VXR-TLF-..."
            className="min-h-11 w-full rounded-xl border border-lp-border bg-lp-bg-light px-3.5 text-sm font-semibold text-lp-text outline-none focus:border-lp-primary"
          />
          <button
            type="button"
            disabled={sorguYukleniyor}
            onClick={() => void durumSorgula()}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-lp-border bg-lp-bg-editor px-5 text-xs font-extrabold text-lp-text transition hover:border-lp-primary disabled:opacity-60"
          >
            {sorguYukleniyor ? "Sorgulanıyor..." : "Durumu Sorgula"}
          </button>
        </div>
        {sorguHatasi ? (
          <div className="rounded-xl border border-lp-primary/40 bg-lp-bg-light px-4 py-3 text-sm font-semibold text-lp-text">
            {sorguHatasi}
          </div>
        ) : null}
        {sorguSonucu ? (
          <div className="rounded-xl border border-lp-border bg-lp-bg-light p-4 text-sm text-lp-text">
            <p><span className="font-black">Takip kodu:</span> {sorguSonucu.takipKodu}</p>
            <p className="mt-1"><span className="font-black">Marka:</span> {sorguSonucu.markaAdi}</p>
            <p className="mt-1"><span className="font-black">Kapsam:</span> {kapsamEtiketi(sorguSonucu.kapsam)}</p>
            <p className="mt-1"><span className="font-black">Durum:</span> {durumEtiketi(sorguSonucu.durum)}</p>
            <p className="mt-1"><span className="font-black">Oluşturulma:</span> {tarihGoster(sorguSonucu.olusturulmaTarihi)}</p>
            <p className="mt-1"><span className="font-black">Sonuçlanma:</span> {tarihGoster(sorguSonucu.sonuclanmaTarihi)}</p>
            {sorguSonucu.kararNotu ? <p className="mt-1"><span className="font-black">Not:</span> {sorguSonucu.kararNotu}</p> : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  tutanakIndir({
                    takipKodu: sorguSonucu.takipKodu,
                    markaAdi: sorguSonucu.markaAdi,
                    kapsam: sorguSonucu.kapsam,
                    hedef: alindiOzet?.takipKodu === sorguSonucu.takipKodu ? alindiOzet.hedef : "-",
                    olusturulmaTarihi: sorguSonucu.olusturulmaTarihi,
                    durum: sorguSonucu.durum,
                    sonuclanmaTarihi: sorguSonucu.sonuclanmaTarihi,
                    kararNotu: sorguSonucu.kararNotu,
                  })
                }
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-lp-border bg-lp-surface px-4 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
              >
                Resmî Kayıt Tutanağını İndir
              </button>
              <button
                type="button"
                onClick={() => void takipBaglantisiniKopyala(sorguSonucu.takipKodu)}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-lp-border bg-lp-surface px-4 text-xs font-extrabold text-lp-text transition hover:border-lp-primary"
              >
                {kopyalandiKod === sorguSonucu.takipKodu ? "Bağlantı Kopyalandı" : "Takip Bağlantısını Kopyala"}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {!yoneticiYukleniyor && !yonetici ? (
        <p className="text-center text-xs text-lp-muted">
          <Link href="/giris?next=/telif-bildirimi" className="font-black text-lp-primary underline">
            Yönetici Girişi
          </Link>
        </p>
      ) : null}
    </div>
  );
}
