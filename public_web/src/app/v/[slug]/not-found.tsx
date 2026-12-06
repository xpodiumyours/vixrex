import Link from "next/link";

export default function VitrinNotFound() {
  return (
    <main className="vixrex-koyu-yuzey flex min-h-[80vh] flex-col items-center justify-center bg-[#0B1120] px-6 py-16 text-center text-[#F8FAFC]">
      <div className="mx-auto max-w-md rounded-3xl border border-blue-500/20 bg-[#111C33]/75 px-7 py-10 shadow-2xl backdrop-blur-xl">
        <p className="inline-block rounded-full border border-blue-400/30 bg-blue-500/15 px-3.5 py-1 text-xs font-extrabold tracking-widest text-blue-300">
          404
        </p>
        <h1 className="mt-4 text-2xl font-extrabold leading-snug tracking-tight text-white sm:text-3xl">
          Bu vitrin bulunamadı veya yayında değil
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          Aradığınız vitrin adresi değişmiş, yayından kaldırılmış veya henüz yayınlanmamış olabilir.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/kesfet"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#147DFF] px-6 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-[#147DFF]/30 transition hover:bg-blue-500"
          >
            Keşfet&apos;e dön
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] px-5 py-2.5 text-sm font-bold text-slate-200 transition hover:bg-white/10 hover:text-white"
          >
            Ana sayfaya git
          </Link>
        </div>
      </div>
    </main>
  );
}
