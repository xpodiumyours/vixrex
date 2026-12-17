export default function PanelYukleniyor() {
  return (
    <main
      className="min-h-screen bg-[#050B1A] px-4 py-6 sm:px-6"
      role="status"
      aria-label="Panel yükleniyor"
    >
      <div className="mx-auto w-full max-w-[1200px] animate-pulse motion-reduce:animate-none">
        <div className="h-10 w-56 max-w-full rounded-xl bg-[#0B1730]" />
        <div className="mt-3 h-5 w-full max-w-md rounded-lg bg-[#0B1730]" />
        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="rounded-[18px] border border-white/10 bg-[#0B1730] px-4 py-5"
            >
              <div className="h-10 w-10 rounded-xl border border-[#294D88]/40 bg-[#112448]" />
              <div className="mt-4 h-4 w-2/3 rounded-md bg-[#112448]" />
              <div className="mt-2 h-3 w-full rounded-md bg-[#112448]" />
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          <div className="h-40 rounded-[18px] border border-white/10 bg-[#0B1730] lg:col-span-2" />
          <div className="h-40 rounded-[18px] border border-white/10 bg-[#0B1730]" />
        </div>
        <span className="sr-only">Panel yükleniyor.</span>
      </div>
    </main>
  );
}
