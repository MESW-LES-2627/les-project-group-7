const PULSE = "animate-pulse rounded bg-slate-200 motion-reduce:animate-none";

/** Shown by any page without its own loading.tsx while it fetches. */
export default function Loading() {
  return (
    <main className="px-4 py-8 sm:px-6 lg:px-8" role="status" aria-busy="true">
      <span className="sr-only">Loading</span>

      <div className="mb-8">
        <div className={`h-8 w-48 ${PULSE}`} />
        <div className={`mt-2 h-4 w-72 ${PULSE}`} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className={`h-5 w-3/4 ${PULSE}`} />
            <div className={`mt-3 h-4 w-1/2 ${PULSE}`} />
          </div>
        ))}
      </div>
    </main>
  );
}
