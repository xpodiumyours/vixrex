"use client";

import { useCallback, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

/**
 * Hakkımızda düzenleyici — Flutter Web AboutEditorSheet'in Next.js karşılığı.
 *
 * Yönetim alanları: kicker, title, body, imageUrl, values (max 3)
 * DB: about_kicker, about_title, corporate_bio, about_image_url,
 *     about_values (jsonb array)
 */

interface AboutValue {
  id: string;
  title: string;
  description: string;
}

interface Props {
  slug: string;
  mevcut: {
    kicker: string;
    title: string;
    body: string;
    imageUrl: string;
    values: AboutValue[];
  };
  onClose: () => void;
  onSaved?: (data: {
    kicker: string | null;
    title: string | null;
    body: string | null;
    imageUrl: string | null;
    values: AboutValue[];
  }) => void;
  inline?: boolean;
}

export interface HakkimizdaGorselYaniti {
  ok: boolean;
  json: () => Promise<unknown>;
}

export type HakkimizdaGorselYukleme =
  | { tamam: true; url: string }
  | { tamam: false; hata: string };

export async function hakkimizdaGorseliYukle(
  slug: string,
  dosya: File,
  fetcher: (
    girdi: string,
    secenekler?: RequestInit,
  ) => Promise<HakkimizdaGorselYaniti> = fetch,
): Promise<HakkimizdaGorselYukleme> {
  try {
    const form = new FormData();
    form.append("slug", slug);
    form.append("anahtar", "hakkindaGorsel");
    form.append("dosya", dosya);
    const yanit = await fetcher("/api/owner-upload", {
      method: "POST",
      body: form,
    });
    const govde = (await yanit.json().catch(() => null)) as {
      hata?: unknown;
      url?: unknown;
    } | null;
    if (!yanit.ok) {
      return {
        tamam: false,
        hata:
          typeof govde?.hata === "string" && govde.hata
            ? govde.hata
            : "Görsel yüklenemedi.",
      };
    }
    if (typeof govde?.url !== "string" || !govde.url) {
      return { tamam: false, hata: "Görsel yüklenemedi." };
    }
    return { tamam: true, url: govde.url };
  } catch {
    return { tamam: false, hata: "Bağlantı kurulamadı." };
  }
}

export function AboutEditor({ slug, mevcut, onClose, onSaved, inline = false }: Props) {
  const router = useRouter();
  const [kicker, setKicker] = useState(mevcut.kicker);
  const [title, setTitle] = useState(mevcut.title);
  const [body, setBody] = useState(mevcut.body);
  const [imageUrl, setImageUrl] = useState(mevcut.imageUrl);
  const [values, setValues] = useState<AboutValue[]>(
    mevcut.values.length > 0
      ? mevcut.values
      : [
          { id: "about-value-1", title: "", description: "" },
          { id: "about-value-2", title: "", description: "" },
          { id: "about-value-3", title: "", description: "" },
        ]
  );
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  const valueGuncelle = useCallback((index: number, alan: "title" | "description", deger: string) => {
    setValues((prev) => prev.map((v, i) => (i === index ? { ...v, [alan]: deger } : v)));
  }, []);

  const dosyaYukle = useCallback(async (file: File) => {
    setYukleniyor(true);
    setMesaj(null);
    const sonuc = await hakkimizdaGorseliYukle(slug, file);
    if (sonuc.tamam) {
      setImageUrl(sonuc.url);
    } else {
      setMesaj(sonuc.hata);
    }
    setYukleniyor(false);
  }, [slug]);

  const kaydet = useCallback(async () => {
    setKaydediliyor(true);
    setMesaj(null);

    const temizValues = values
      .filter((v) => v.title.trim())
      .map((v) => ({
        id: v.id,
        title: v.title.trim(),
        description: v.description.trim(),
      }));

    // Hakkımızda metin alanları şemadaki anahtarlarla owner-draft üzerinden,
    // değer kartları ise JSONB kolon olarak structured-field üzerinden kaydedilir.
    const alanlar: [string, string | null][] = [
      ["hakkindaUstBaslik", kicker.trim() || null],
      ["hakkindaBaslik", title.trim() || null],
      ["hakkindaMetin", body.trim() || null],
      ["hakkindaGorsel", imageUrl.trim() || null],
    ];

    try {
      const batchRes = await fetch("/api/owner-draft-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          commandId: crypto.randomUUID(),
          degisiklikler: alanlar.map(([anahtar, deger]) => ({ anahtar, deger })),
          clientId: null,
        }),
      });
      if (!batchRes.ok) {
        const govde = await batchRes.json();
        setMesaj(govde?.hata ?? "Kaydedilemedi.");
        return;
      }
      // about_values JSONB — şemada yok, yapılandırılmış alan yolu
      const valuesRes = await fetch("/api/owner-structured-field", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, kolon: "about_values", deger: temizValues }),
      });
      if (!valuesRes.ok) {
        const govde = await valuesRes.json();
        setMesaj(govde?.hata ?? "Kaydedilemedi.");
        return;
      }
      onSaved?.({
        kicker: kicker.trim() || null,
        title: title.trim() || null,
        body: body.trim() || null,
        imageUrl: imageUrl.trim() || null,
        values: temizValues,
      });
      router.refresh();
      onClose();
    } catch {
      setMesaj("Bağlantı kurulamadı.");
    } finally {
      setKaydediliyor(false);
    }
  }, [slug, kicker, title, body, imageUrl, values, router, onClose, onSaved]);

  const content = (
    <>
        <div className={`sticky top-0 z-10 flex items-center justify-between border-b px-5 py-4 ${inline ? "border-lp-border bg-lp-surface" : "border-white/10 bg-[#0B1120]"}`}>
          <div>
            <h2 className={`text-lg font-extrabold ${inline ? "text-lp-text" : "text-white"}`}>Hakkımızda</h2>
            <p className={`text-[11px] ${inline ? "text-lp-muted" : "text-white/40"}`}>Boş bırakırsan vitrinde bu bölüm gizlenir.</p>
          </div>
          {!inline && <button onClick={onClose} className="text-white/40 hover:text-white text-xl">✕</button>}
        </div>

        <div className="space-y-4 px-5 py-4">
          <Field label="Üst etiket" value={kicker} onChange={setKicker} placeholder="Örn: Atmosfer'in hikâyesi" />
          <Field label="Başlık" value={title} onChange={setTitle} placeholder="Kısa, güçlü bir cümle" />
          <Field label="Hikâye" value={body} onChange={setBody} placeholder="İşletmeni anlatan metin" multiline rows={5} />
          <div>
            <label className="mb-1 block text-xs font-bold text-white/60">Görsel</label>
            {imageUrl.trim() ? (
              <div className="mb-2 overflow-hidden rounded-xl border border-white/10">
                <div className="relative aspect-[16/10] w-full bg-white/5">
                  <Image
                    src={imageUrl}
                    alt="Hakkımızda görseli"
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setImageUrl("")}
                  className="mt-2 w-full rounded-lg border border-white/20 py-1.5 text-[11px] font-bold text-white/70 transition hover:bg-white/5"
                >
                  Görseli Kaldır
                </button>
              </div>
            ) : null}
            <div className="flex gap-2">
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className="min-w-0 flex-1 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
              />
              <label className={`flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-white/20 bg-white/5 px-3 text-xs font-semibold text-white/60 transition hover:bg-white/10 ${yukleniyor ? "pointer-events-none opacity-50" : ""}`}>
                {yukleniyor ? "Fotoğraf yükleniyor…" : "📷 Cihazdan Fotoğraf Yükle"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void dosyaYukle(f);
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-white/60">Değer kartları (en fazla 3)</p>
            {values.map((v, i) => (
              <div key={v.id} className="mb-3 rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                <span className="text-[10px] font-bold text-white/40">Kart {i + 1}</span>
                <input
                  type="text"
                  value={v.title}
                  onChange={(e) => valueGuncelle(i, "title", e.target.value)}
                  placeholder="Başlık"
                  className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
                />
                <input
                  type="text"
                  value={v.description}
                  onChange={(e) => valueGuncelle(i, "description", e.target.value)}
                  placeholder="Kısa açıklama"
                  className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
                />
              </div>
            ))}
          </div>
        </div>

        <div className={`sticky bottom-0 border-t px-5 py-3 ${inline ? "border-lp-border bg-lp-surface" : "border-white/10 bg-[#0B1120]"}`}>
          {mesaj && (
            <p role="alert" className="mb-2 text-[11px] font-semibold text-red-400">{mesaj}</p>
          )}
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className={`flex-1 rounded-xl border py-2.5 text-xs font-bold transition ${inline ? "border-lp-border text-lp-muted hover:bg-lp-surface-soft" : "border-white/20 text-white/60 hover:bg-white/5"}`}
            >
              İptal
            </button>
            <button
              onClick={kaydet}
              disabled={kaydediliyor}
              className="flex-1 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-500 transition disabled:opacity-50"
            >
              {kaydediliyor ? "Kaydediliyor…" : "Kaydet"}
            </button>
          </div>
        </div>
      </>
  );

  if (inline) {
    return <div className="w-full overflow-hidden rounded-xl border border-lp-border bg-lp-surface shadow-sm">{content}</div>;
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/60" onClick={onClose}>
      <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#0B1120] border border-white/10 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {content}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  multiline,
  rows = 2,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-bold text-white/60">{label}</label>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={rows}
          className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 resize-none"
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
        />
      )}
    </div>
  );
}
