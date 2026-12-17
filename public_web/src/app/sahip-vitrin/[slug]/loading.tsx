export default function SahipVitrinYukleniyor() {
  return (
    <main
      className="min-h-screen bg-[#050B1A] px-4 py-6 sm:px-6"
      role="status"
      aria-label="Vitrin düzenleyici yükleniyor"
    >
      <div className="mx-auto w-full max-w-[1200px] animate-pulse motion-reduce:animate-none">
        <div className="flex h-14 items-center justify-between rounded-2xl border border-[#294D88]/40 bg-[#0B1730] px-4">
          <div className="h-5 w-28 sm:w-44 rounded-lg bg-[#112448]" />
          <div className="flex gap-2">
            <div className="h-9 w-24 rounded-full border border-white/10 bg-[#112448]" />
            <div className="h-9 w-24 rounded-full bg-[#112448]" />
          </div>
        </div>
        <div className="mt-4 overflow-hidden rounded-[18px] border border-white/10 bg-[#0B1730]">
          <div className="h-40 bg-[#112448] sm:h-52" />
          <div className="space-y-3 px-4 py-5 sm:px-6">
            <div className="h-6 w-56 max-w-full rounded-lg bg-[#112448]" />
            <div className="h-4 w-full max-w-xl rounded-md bg-[#112448]" />
            <div className="grid grid-cols-2 gap-3 pt-2 md:grid-cols-3 lg:grid-cols-4">
              {[0, 1, 2, 3].map((index) => (
                <div
                  key={index}
                  className="h-[120px] rounded-2xl border border-white/10 bg-[#112448]"
                />
              ))}
            </div>
          </div>
        </div>
        <span className="sr-only">Vitrin düzenleyici yükleniyor.</span>
      </div>
    </main>
  );
}
