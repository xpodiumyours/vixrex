export default function VitrinYukleniyor() {
  return (
    <main
      className="min-h-screen bg-[#050B1A] px-4 py-6 sm:px-6"
      role="status"
      aria-label="Vitrin yükleniyor"
    >
      <div className="mx-auto w-full max-w-[1200px] animate-pulse motion-reduce:animate-none">
        <div className="flex h-16 items-center justify-between rounded-2xl border border-[#294D88]/40 bg-[#0B1730] px-4">
          <div className="h-5 w-40 rounded-lg bg-[#112448]" />
          <div className="h-9 w-28 rounded-full border border-white/10 bg-[#112448]" />
        </div>
        <div className="mt-4 flex gap-2 overflow-hidden">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-10 w-24 shrink-0 rounded-full border border-white/10 bg-[#0B1730]"
            />
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
            <div
              key={index}
              className="overflow-hidden rounded-[18px] border border-white/10 bg-[#0B1730]"
            >
              <div className="h-[155px] bg-[#112448] sm:h-[185px]" />
              <div className="space-y-2 px-3 py-3">
                <div className="h-3 w-2/3 rounded-md bg-[#112448]" />
                <div className="h-4 w-full rounded-md bg-[#112448]" />
                <div className="h-8 w-full rounded-xl bg-[#112448]" />
              </div>
            </div>
          ))}
        </div>
        <span className="sr-only">Vitrin yükleniyor.</span>
      </div>
    </main>
  );
}
