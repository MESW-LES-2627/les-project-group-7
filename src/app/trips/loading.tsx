export default function Loading() {
  return (
    <main className="px-4 py-8 sm:px-6 lg:px-8" role="status" aria-busy="true">
      <span className="sr-only">Loading your trips</span>

      <div className="mb-8">
        <div className="h-8 w-40 animate-pulse rounded bg-slate-200" />
        <div className="mt-2 h-4 w-72 animate-pulse rounded bg-slate-200" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="h-5 w-3/4 animate-pulse rounded bg-slate-200" />
          <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-slate-200" />
          <div className="mt-4 h-3.5 w-2/3 animate-pulse rounded bg-slate-200" />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="h-5 w-3/4 animate-pulse rounded bg-slate-200" />
          <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-slate-200" />
          <div className="mt-4 h-3.5 w-2/3 animate-pulse rounded bg-slate-200" />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="h-5 w-3/4 animate-pulse rounded bg-slate-200" />
          <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-slate-200" />
          <div className="mt-4 h-3.5 w-2/3 animate-pulse rounded bg-slate-200" />
        </div>
      </div>
    </main>
  );
}
