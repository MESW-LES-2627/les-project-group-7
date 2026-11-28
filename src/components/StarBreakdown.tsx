import type { StarCount } from "@/domain/reviews/review-filter";

/**
 * The reviews of a place by stars, as bars (#187): one row for each of the five ratings, its bar against
 * the rating with the most reviews, and its count. A picture only: the filter of the reviews is the row of
 * buttons below it.
 */
export default function StarBreakdown({
  counts,
}: {
  counts: readonly StarCount[];
}) {
  const most = Math.max(1, ...counts.map((entry) => entry.count));

  return (
    <figure aria-label="Reviews by stars" className="max-w-sm">
      <ul className="space-y-1" role="list">
        {counts.map(({ stars, count }) => (
          <li key={stars}>
            <div
              role="img"
              aria-label={`${stars} ${stars === 1 ? "star" : "stars"}: ${count} ${count === 1 ? "review" : "reviews"}`}
              className={
                count > 0
                  ? "flex items-center gap-2 text-xs text-slate-700"
                  : "flex items-center gap-2 text-xs text-slate-400"
              }
            >
              <span className="w-8 shrink-0 tabular-nums">{stars} ★</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <span
                  className="block h-full rounded-full bg-amber-400"
                  style={{ width: `${Math.round((count * 100) / most)}%` }}
                />
              </span>
              <span className="w-6 shrink-0 text-right tabular-nums">
                {count}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}
