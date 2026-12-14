"use client";

import { VixrexAvatar } from "@/app/v/[slug]/components/VixrexAvatar";

interface OwnerKatalogAsistaniProps {
  onFaturaCikar: () => void;
  onBaslikOnerileri: () => void;
  onVitrinYenile?: () => void;
  vitrinYenileniyor?: boolean;
}

export function OwnerKatalogAsistani({
  onFaturaCikar,
  onBaslikOnerileri,
  onVitrinYenile,
  vitrinYenileniyor = false,
}: OwnerKatalogAsistaniProps) {
  return (
    <section className="rounded-2xl border border-[var(--owner-primary)]/20 bg-[var(--owner-bg-soft)] p-3 shadow-sm">
      <div className="flex items-center gap-2">
        <VixrexAvatar size={42} decorative />
        <p className="text-[11px] leading-4 text-[var(--owner-muted)]">
          {onVitrinYenile
            ? "Fatura fotoğrafı yükleyerek yeni ürün ekleyebilir veya faturasız eklediğin güncel raflarına göre vitrin tanıtımını, SSS, blog ve Google başlıklarını tek tıkla yenileyebilirsin."
            : "Fotoğrafı yükle. Kartlar hazırlanır. Satış fiyatını yazıp yayınlarsın."}
        </p>
      </div>
      {onVitrinYenile ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onFaturaCikar}
            className="owner-button-primary w-full"
            disabled={vitrinYenileniyor}
          >
            Fatura fotoğrafını yükle
          </button>
          <button
            type="button"
            onClick={onVitrinYenile}
            className="owner-button-secondary w-full border-[#147DFF]/50 text-[#F7FBFF]"
            disabled={vitrinYenileniyor}
          >
            {vitrinYenileniyor ? "Vitrin yenileniyor…" : "Vitrinimi Ürünlerime Göre Yenile"}
          </button>
        </div>
      ) : (
        <button type="button" onClick={onFaturaCikar} className="owner-button-primary mt-3 w-full">
          Fatura fotoğrafını yükle
        </button>
      )}
      <button type="button" onClick={onBaslikOnerileri} className="mt-2 w-full text-xs font-bold text-[var(--owner-muted)]">
        Vixrex önerileri
      </button>
    </section>
  );
}
