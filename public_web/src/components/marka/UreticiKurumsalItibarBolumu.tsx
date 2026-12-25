import type { UreticiKurumsalItibarSonucu } from "@/lib/ureticiKurumsalItibarPriz";

export interface UreticiKurumsalItibarBolumuProps {
  markaAdi: string;
  itibar: UreticiKurumsalItibarSonucu;
}

export function UreticiKurumsalItibarBolumu({
  markaAdi,
  itibar,
}: UreticiKurumsalItibarBolumuProps) {
  const { sayisalGercekler, sssMaddeleri } = itibar;
  const ornekUrunler = sayisalGercekler.ornekUrunler;
  const gosterilecekBolumVarMi = ornekUrunler.length > 0 || sssMaddeleri.length > 0;

  if (!gosterilecekBolumVarMi) return null;

  return (
    <section
      aria-labelledby="uretici-kurumsal-itibar-baslik"
      className="mt-10 rounded-2xl border border-[#294D88] bg-[#0B1730] p-6 text-[#F7FBFF] shadow-lp-card sm:p-7"
    >
      <div>
        <span className="inline-flex items-center rounded-full border border-[#147DFF]/45 bg-[#102B59] px-3 py-1 text-[11px] font-black tracking-[0.8px] text-[#57B7FF]">
          DOĞRULANMIŞ FİZİKSEL TEDARİK KANITI
        </span>
        <h2
          id="uretici-kurumsal-itibar-baslik"
          className="mt-3 text-[22px] font-black text-[#F7FBFF]"
        >
          {markaAdi} Doğrulanmış Fiziksel Mağaza ve Ürün Özeti
        </h2>
      </div>

      {ornekUrunler.length > 0 ? (
        <div className="mt-5">
          <p className="text-[12px] font-bold uppercase tracking-[0.8px] text-[#A9BBDA]">
            Doğrulanmış Ürün Çeşitleri
          </p>
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {ornekUrunler.map((urun) => (
              <li
                key={urun}
                className="rounded-full border border-[#294D88] bg-[#112448] px-3 py-1 text-[12px] font-semibold text-[#D9E7FF]"
              >
                {urun}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {sssMaddeleri.length > 0 ? (
        <div className="mt-6 space-y-3 border-t border-[#294D88]/70 pt-5">
          <h3 className="text-[16px] font-black text-[#F7FBFF]">
            {markaAdi} Fiziksel Tedarik ve Mağaza Bilgileri
          </h3>
          <dl className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sssMaddeleri.map((madde) => (
              <div
                key={madde.question}
                className="rounded-xl border border-[#294D88] bg-[#050B1A] p-4"
              >
                <dt className="text-[14px] font-black text-[#F7FBFF]">
                  {madde.question}
                </dt>
                <dd className="mt-1.5 text-[13px] leading-[1.55] text-[#D9E7FF]">
                  {madde.answer}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </section>
  );
}
