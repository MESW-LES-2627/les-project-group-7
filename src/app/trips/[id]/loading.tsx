const PULSE = "animate-pulse rounded bg-slate-200 motion-reduce:animate-none";

export default function Loading() {
  return (
    <main className="px-4 py-8 sm:px-6 lg:px-8" role="status" aria-busy="true">
      <span className="sr-only">Loading your trip</span>

      <div className={`h-8 w-56 ${PULSE}`} />
      <div className={`mb-6 mt-2 h-4 w-80 max-w-full ${PULSE}`} />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div className={`h-10 w-full ${PULSE}`} />
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className={`h-4 w-2/3 ${PULSE}`} />
              <div className={`mt-3 h-3.5 w-1/2 ${PULSE}`} />
            </div>
          ))}
        </div>
        <div className={`h-[440px] ${PULSE}`} />
      </div>
    </main>
  );
}
