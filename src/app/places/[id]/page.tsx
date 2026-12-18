import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Star, MapPin, Clock, Ticket } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { getCategoryConfig } from "@/domain/catalog/categories";
import { CategorySymbol } from "@/components/CategorySymbol";
import { isPriceLevel } from "@/domain/reviews/rating";
import {
  formatAverageRating,
  formatReviewCount,
  newestFirst,
  ownReviewsFirst,
} from "@/domain/catalog/place-details";
import type { PlaceItem } from "@/components/PlaceExplorer";
import WriteReviewButton from "./WriteReviewButton";
import SavedPlacesProvider from "@/components/SavedPlacesProvider";
import SavePlaceButtons from "@/components/SavePlaceButtons";
import SavedListsProvider from "@/components/SavedListsProvider";
import AddToListButton from "@/components/AddToListButton";
import {
  openingHoursGroups,
  openingHoursRows,
} from "@/domain/osm/opening-hours-rows";
import ReviewActions from "@/components/ReviewActions";
import HelpfulVoteButton from "@/components/HelpfulVoteButton";
import { placeLocation } from "@/domain/catalog/place-location";
import PageLinks from "@/components/PageLinks";
import { pageView } from "@/domain/catalog/pages";
import {
  chosenStars,
  starBreakdown,
  starCounts,
} from "@/domain/reviews/review-filter";
import StarBreakdown from "@/components/StarBreakdown";
import FilterLinks from "@/components/FilterLinks";
import PlaceMap from "@/components/PlaceMap";
import PriceText from "@/components/PriceText";
import { parseCharge } from "@/domain/osm/osm";
import { formatDay } from "@/lib/format-date";

export const dynamic = "force-dynamic";

interface PlacePageProps {
  params: Promise<{ id: string }>;
  /** `?page=2`: the page of the reviews (#187). */
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

/** Reviews on each page of a place (#187). */
const REVIEWS_PER_PAGE = 10;

/**
 * Place page server component (US-B4-01, #29).
 * Renders catalog place details, rating summary, price level and reviews.
 */
export default async function PlacePage({
  params,
  searchParams,
}: PlacePageProps) {
  const { id } = await params;
  const query = (await searchParams) ?? {};
  const session = await auth.api
    .getSession({ headers: await headers() })
    .catch((error) => {
      console.error("getSession failed:", error);
      return null;
    });

  const place = await prisma.place.findUnique({
    where: { id },
    include: {
      city: { select: { id: true, name: true, country: true } },
      reviews: {
        include: {
          user: {
            select: {
              username: true,
              displayUsername: true,
            },
          },
          _count: {
            select: {
              helpfulVotes: true,
            },
          },
          helpfulVotes: {
            where: {
              userId: session?.user.id ?? "",
            },
            select: {
              userId: true,
            },
          },
        },
      },
    },
  });

  if (!place) {
    notFound();
  }

  const currentUsername = session
    ? (session.user.displayUsername ?? session.user.username ?? null)
    : null;

  // A visit is saved with each review the user posts
  const isVisited = session
    ? (await prisma.visit.findUnique({
        where: { userId_placeId: { userId: session.user.id, placeId: id } },
      })) !== null
    : false;

  const categoryConfig = getCategoryConfig(place.category);

  const formattedRating = formatAverageRating(place.averageRating);
  const formattedCount = formatReviewCount(place.reviewCount);

  const savedSummary = {
    id: place.id,
    name: place.name,
    category: place.category,
    address: place.address,
    averageRating: place.averageRating,
    reviewCount: place.reviewCount,
    priceLevel: place.priceLevel,
    city: { name: place.city.name, country: place.city.country },
  };

  const placeItem: PlaceItem = {
    id: place.id,
    cityId: place.cityId,
    name: place.name,
    description: place.description,
    category: place.category,
    address: place.address,
    latitude: place.latitude,
    longitude: place.longitude,
    priceLevel: place.priceLevel,
    averageRating: place.averageRating,
    reviewCount: place.reviewCount,
    city: place.city,
    isVisited,
  };

  // shortcut: all reviews of a place are loaded and sorted in memory, then cut into pages of 10 (#187); ask the
  // database for one page when a place passes ~100 reviews.
  // The review of the logged-in user comes first, then the others: newest first, or the most helpful first
  // and the newest first among equals (US-S9-01)
  const reviewSort = query.sort === "most_helpful" ? "most_helpful" : "newest";
  const byDate = newestFirst(place.reviews);
  const orderedReviews = ownReviewsFirst(
    reviewSort === "most_helpful"
      ? byDate.sort((a, b) => b._count.helpfulVotes - a._count.helpfulVotes)
      : byDate,
    (rev) => session !== null && rev.userId === session.user.id
  );
  // All reviews, or only the ones of the rating chosen in the address (#187)
  const stars = starCounts(orderedReviews);
  const chosen = chosenStars(query.stars, stars);
  const listedReviews =
    chosen === null
      ? orderedReviews
      : orderedReviews.filter((rev) => rev.rating === chosen);
  // The hours read, a season of several rows under its own heading; the rules not read, apart
  const hoursGroups = openingHoursGroups(place.openingHours);
  const listedHours = openingHoursRows(place.openingHours).filter(
    (row) => !row.when
  );
  const reviewPage = pageView(
    listedReviews.length,
    query.page,
    REVIEWS_PER_PAGE
  );
  const pageReviews = listedReviews.slice(
    reviewPage.skip,
    reviewPage.skip + reviewPage.take
  );
  // The links land on the reviews, not on the top of the page; a rating keeps its pages, and choosing
  // one goes back to page 1

  const reviewsHref = (rating: number | null, page = 1, sort = reviewSort) => {
    const params = new URLSearchParams();

    if (rating !== null) {
      params.set("stars", String(rating));
    }

    if (sort === "most_helpful") {
      params.set("sort", "most_helpful");
    }

    if (page > 1) {
      params.set("page", String(page));
    }

    const search = params.toString();

    return `/places/${place.id}${search ? `?${search}` : ""}#reviews`;
  };
  // The ticket price of OpenStreetMap, when the place has one that can be read (US-S11-01). It takes the
  // place of the `€` level of the reviews, which could contradict it ("Free" next to "4 EUR")
  const ticketPrices = parseCharge(place.osmCharge);
  // One review per person and place: who wrote one changes it with Edit, there is nothing to write (#187)
  const hasOwnReview =
    session !== null &&
    place.reviews.some((rev) => rev.userId === session.user.id);

  // Full width, like the header and the other pages; no "Back to places" link, the header and the
  // browser take you back (#187)
  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <main className="space-y-8 [overflow-wrap:anywhere]">
        {/* The place (up to 480 px), its map (the rest) and its opening hours side by side from 1024 px (a
            laptop, also with a browser sidebar); on a phone and a tablet all one under the other (#187) */}
        <section className="grid gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-[minmax(0,26rem)_minmax(14rem,1fr)_18rem] xl:grid-cols-[minmax(0,30rem)_minmax(18rem,1fr)_22rem]">
          <div className="min-w-0 space-y-4">
            {/* The badges right after the name (#187) */}
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
                {place.name}
              </h1>

              <div className="flex items-center gap-2">
                {isVisited && (
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    Visited
                  </span>
                )}

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${categoryConfig.bgColor} ${categoryConfig.textColor} ${categoryConfig.borderColor} border`}
                >
                  <CategorySymbol
                    type={categoryConfig.iconType}
                    className="h-3.5 w-3.5"
                  />
                  {categoryConfig.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              <span>
                {placeLocation(
                  place.address,
                  place.city.name,
                  place.city.country
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm">
              <div className="flex items-center gap-1.5 font-medium text-slate-900">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />

                <span>{formattedRating}</span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-600">{formattedCount}</span>
              </div>

              {!ticketPrices && (
                <>
                  <span className="text-slate-300">|</span>

                  <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    <PriceText level={place.priceLevel} />
                  </span>
                </>
              )}
            </div>

            {ticketPrices && (
              <div className="flex items-start gap-1.5 text-sm text-slate-600">
                <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>Ticket price: {ticketPrices.join(" · ")}</span>
              </div>
            )}

            <SavedPlacesProvider loggedIn={session !== null}>
              <SavedListsProvider>
                <div className="flex flex-wrap items-center gap-1.5">
                  <SavePlaceButtons variant="full" place={savedSummary} />
                  <AddToListButton variant="full" place={savedSummary} />
                </div>
              </SavedListsProvider>
            </SavedPlacesProvider>

            <p className="text-base text-slate-700">
              {place.description ?? "No description yet."}
            </p>
          </div>

          {/* Where the place is: from 1024 px it fills the space between the place and its hours, and grows
              with the window, as tall as the card (#187) */}
          <div>
            <PlaceMap
              name={place.name}
              latitude={place.latitude}
              longitude={place.longitude}
              category={place.category}
            />
          </div>

          <aside
            aria-labelledby="hours-heading"
            className="h-fit rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm"
          >
            <h2
              id="hours-heading"
              className="flex items-center gap-2 font-semibold text-slate-900"
            >
              <Clock className="h-4 w-4 shrink-0 text-slate-400" />
              Opening hours
            </h2>

            {/* Nothing read: the hours are unknown, even when OpenStreetMap has a note */}
            {hoursGroups.length === 0 && (
              <p className="mt-2 text-slate-500">Hours unknown</p>
            )}

            {hoursGroups.map((group, groupIndex) => (
              // Each period is a block of its own: a line above it, and its name as a small label
              <div
                key={groupIndex}
                className={
                  groupIndex === 0
                    ? "hours-group mt-3"
                    : "hours-group mt-3 border-t border-slate-200 pt-3"
                }
              >
                {group.heading && (
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {group.heading}
                  </h3>
                )}
                <dl className="space-y-2">
                  {group.rows.map((row, index) => (
                    <div
                      key={index}
                      className="flex items-baseline justify-between gap-4"
                    >
                      <dt className="text-slate-600">{row.when}</dt>
                      <dd className="text-right font-medium tabular-nums text-slate-900">
                        {/* Each opening time on its own line, never broken in the middle */}
                        {row.hours.map((time, i) => (
                          <span
                            key={`${time}-${i}`}
                            className="block whitespace-nowrap"
                          >
                            {time}
                          </span>
                        ))}
                        {row.note && (
                          <span className="mt-0.5 block text-xs font-normal text-slate-500">
                            {row.note}
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}

            {/* The rules not read yet, as they are, so nothing is lost */}
            {listedHours.length > 0 && (
              <div
                className={
                  hoursGroups.length > 0
                    ? "mt-3 border-t border-slate-200 pt-3"
                    : "mt-3"
                }
              >
                <p className="text-xs text-slate-500">
                  As listed on OpenStreetMap:
                </p>
                <ul className="mt-1 space-y-1 text-xs text-slate-700">
                  {listedHours.map((row, index) => (
                    <li key={index} className="break-words">
                      {row.hours[0]}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </section>

        <section
          id="reviews"
          aria-labelledby="reviews-heading"
          className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          {/* The bars of the stars on the left under the title, the button on the right (#187) */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="w-full max-w-sm">
              <h2
                id="reviews-heading"
                className="text-xl font-bold tracking-tight text-slate-900"
              >
                Reviews
              </h2>

              <p className="text-xs text-slate-500">{formattedCount}</p>

              {orderedReviews.length > 0 && (
                <div className="mt-3">
                  <StarBreakdown counts={starBreakdown(orderedReviews)} />
                </div>
              )}
            </div>

            {!hasOwnReview && (
              <WriteReviewButton
                place={placeItem}
                currentUsername={currentUsername}
                isFirst={orderedReviews.length === 0}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-slate-700">
              Sort reviews:
            </span>

            <a
              href={reviewsHref(chosen, 1, "newest")}
              aria-current={reviewSort === "newest" ? "page" : undefined}
              className={`rounded-md border px-3 py-2 text-sm font-medium ${
                reviewSort === "newest"
                  ? "border-indigo-500 bg-indigo-600 text-white"
                  : "border-slate-300 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Newest
            </a>

            <a
              href={reviewsHref(chosen, 1, "most_helpful")}
              aria-current={reviewSort === "most_helpful" ? "page" : undefined}
              className={`rounded-md border px-3 py-2 text-sm font-medium ${
                reviewSort === "most_helpful"
                  ? "border-indigo-500 bg-indigo-600 text-white"
                  : "border-slate-300 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Most helpful
            </a>
          </div>

          {/* The filter of the reviews, apart from the bars of the header (#187) */}
          <FilterLinks
            options={stars.map((entry) => ({
              id: String(entry.stars),
              name: `${entry.stars} ★`,
              count: entry.count,
            }))}
            selectedId={chosen === null ? null : String(chosen)}
            hrefFor={(id) => reviewsHref(id === null ? null : Number(id))}
            label="Filter by stars"
            allLabel="All reviews"
          />

          {orderedReviews.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center">
              <p className="text-sm font-medium text-slate-600">
                No reviews yet
              </p>

              <p className="mt-1 text-xs text-slate-600">
                Be the first to share your experience with this place.
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-slate-100">
              {pageReviews.map((rev) => {
                const author =
                  rev.user.displayUsername ?? rev.user.username ?? "Anonymous";

                const hasPrice = isPriceLevel(rev.priceLevel);
                const hasText = rev.text && rev.text.trim().length > 0;
                const isOwnReview = session?.user.id === rev.userId;

                return (
                  <li key={rev.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {author}
                        </span>

                        <span
                          aria-label={`Rated ${rev.rating} out of 5`}
                          className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {rev.rating}/5
                        </span>

                        {hasPrice && (
                          <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                            <PriceText level={rev.priceLevel} />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <time
                          dateTime={rev.createdAt.toISOString()}
                          className="text-xs text-slate-600"
                        >
                          {formatDay(rev.createdAt)}
                        </time>

                        {isOwnReview && (
                          <ReviewActions
                            review={{
                              id: rev.id,
                              rating: rev.rating,
                              text: rev.text,
                              priceLevel: rev.priceLevel,
                            }}
                          />
                        )}
                      </div>
                    </div>

                    {/* About 65 letters a line: a long review stays easy to read on a big screen (#187) */}
                    {hasText && (
                      <p className="mt-2 max-w-prose text-sm text-slate-700">
                        {rev.text}
                      </p>
                    )}
                    <HelpfulVoteButton
                      reviewId={rev.id}
                      author={author}
                      initialCount={rev._count.helpfulVotes}
                      initiallyVoted={rev.helpfulVotes.length > 0}
                      canVote={session !== null}
                      isOwnReview={isOwnReview}
                    />
                  </li>
                );
              })}
            </ol>
          )}

          <PageLinks
            view={reviewPage}
            hrefFor={(page) => reviewsHref(chosen, page)}
            noun="reviews"
            label="Pages of the reviews"
          />
        </section>
      </main>
    </div>
  );
}
