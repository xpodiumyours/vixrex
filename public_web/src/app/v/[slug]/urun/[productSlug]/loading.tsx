export default function UrunDetayYukleniyor() {
  return (
    <main
      className="min-h-screen bg-[#050B1A] px-4 py-6 sm:px-6"
      role="status"
      aria-label="Ürün yükleniyor"
    >
      <div className="mx-auto w-full max-w-[1200px] animate-pulse motion-reduce:animate-none">
        <div className="h-6 w-40 rounded-lg bg-[#0B1730]" />
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="overflow-hidden rounded-[18px] border border-white/10 bg-[#0B1730]">
            <div className="h-[320px] bg-[#112448] sm:h-[420px]" />
            <div className="flex gap-2 px-3 py-3">
              {[0, 1, 2].map((index) => (
                <div
                  key={index}
                  className="h-16 w-16 shrink-0 rounded-xl border border-[#294D88]/40 bg-[#112448]"
                />
              ))}
            </div>
          </div>
          <div className="rounded-[18px] border border-white/10 bg-[#0B1730] px-5 py-6">
            <div className="h-4 w-28 rounded-md bg-[#112448]" />
            <div className="mt-4 h-8 w-full rounded-lg bg-[#112448]" />
            <div className="mt-3 h-8 w-2/3 rounded-lg bg-[#112448]" />
            <div className="mt-6 h-6 w-40 rounded-md bg-[#112448]" />
            <div className="mt-8 flex gap-2">
              <div className="h-11 flex-1 rounded-xl bg-[#112448]" />
              <div className="h-11 w-32 rounded-xl border border-[#294D88]/40 bg-[#112448]" />
            </div>
            <div className="mt-4 h-11 w-full rounded-xl bg-[#112448]" />
          </div>
        </div>
        <span className="sr-only">Ürün yükleniyor.</span>
      </div>
    </main>
  );
}
