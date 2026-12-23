"use client";

/**
 * The dialog to rate a place: its details, "Posting as @username" (or a link to log in when
 * nobody is logged in), the rating and comment form, and the reviews already written. The data and
 * the sending are handled by the usePlaceReviews hook.
 */

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Star,
  User,
  CheckCircle2,
  AlertCircle,
  Send,
  MessageSquare,
  Landmark,
  Utensils,
  Building2,
  Trees,
  Coffee,
  Wine,
  MapPin,
  ExternalLink,
  ThumbsUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PriceLevelField, RatingField } from "@/components/ReviewFields";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import type { PlaceItem } from "./PlaceExplorer";
import { getCategoryConfig } from "@/domain/catalog/categories";
import { ownReviewsFirst } from "@/domain/catalog/place-details";
import {
  ALREADY_REVIEWED_MESSAGE,
  hasReviewedPlace,
} from "@/domain/reviews/one-review-rule";
import { type PriceLevel } from "@/domain/reviews/rating";
import { reviewFormErrors } from "@/domain/reviews/review-form";
import PriceText from "@/components/PriceText";
import TicketPrice from "@/components/TicketPrice";
import { parseCharge } from "@/domain/osm/osm";

export interface ReviewItem {
  id: string;
  rating: number;
  priceLevel?: string | null;
  text: string;
  createdAt: string;
  helpfulCount?: number;
  hasVoted?: boolean;
  user: {
    username: string;
  };
}

interface ReviewModalProps {
  place: PlaceItem | null;
  currentUsername: string | null;

  /**
   * Show the button that opens the page of the place. It is hidden on that page itself, where the
   * button would lead to the page the person is already on.
   */
  showPlaceLink?: boolean;

  reviews: ReviewItem[];
  isLoadingReviews: boolean;
  /** The reviews could not be loaded: the list says so, with a button to try again. */
  reviewsFailed?: boolean;
  onRetryReviews?: () => void;

  isSubmitting: boolean;
  submitSuccess: string | null;
  errorMessage: string | null;

  onClose: () => void;
  onSubmit: (rating: number, comment: string, priceLevel: PriceLevel) => void;

  onHelpfulVote?: (reviewId: string) => void;
  votingReviewId?: string | null;
  voteError?: string | null;

  reviewSort?: "newest" | "most_helpful";
  onReviewSortChange?: (sort: "newest" | "most_helpful") => void;
}

export default function ReviewModal({
  place,
  currentUsername,
  showPlaceLink = true,
  reviews,
  isLoadingReviews,
  reviewsFailed = false,
  onRetryReviews,
  isSubmitting,
  submitSuccess,
  errorMessage,
  onClose,
  onSubmit,
  onHelpfulVote,
  votingReviewId = null,
  voteError = null,
  reviewSort = "newest",
  onReviewSortChange,
}: ReviewModalProps) {
  // No defaults: the reviewer chooses the rating and the price level, the form does not guess them
  const [rating, setRating] = useState<number | null>(null);
  const [priceLevel, setPriceLevel] = useState<PriceLevel | null>(null);
  const [comment, setComment] = useState("");
  // The messages of the missing fields appear after the first try to post, not while typing (#187)
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    if (place) {
      setRating(null);
      setPriceLevel(null);
      setComment("");
      setShowErrors(false);
    }
  }, [place]);

  if (!place) {
    return null;
  }

  const errors = showErrors
    ? reviewFormErrors({ rating, priceLevel, text: comment })
    : {};

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isSubmitting) return;

    const missing = reviewFormErrors({
      rating,
      priceLevel,
      text: comment,
    });

    if (!rating || !priceLevel || Object.keys(missing).length > 0) {
      setShowErrors(true);
      // The focus goes to the first field that is missing, where its message is read
      const first = missing.rating
        ? "#review-rating button"
        : missing.priceLevel
          ? "#review-price-level button"
          : "#review-comment";

      document.querySelector<HTMLElement>(first)?.focus();
      return;
    }

    onSubmit(rating, comment.trim(), priceLevel);
  };

  const categoryConfig = getCategoryConfig(place.category);

  // The review of the logged-in user comes first (the usernames are compared without case, as for the
  // "already reviewed" notice)
  const isOwnReview = (review: ReviewItem) =>
    Boolean(currentUsername) &&
    review.user?.username?.toLowerCase() === currentUsername?.toLowerCase();

  return (
    <Dialog open={Boolean(place)} onOpenChange={(open) => !open && onClose()}>
      {/* Wider on bigger screens, up to 768 px (#187) */}
      <DialogContent
        onClose={onClose}
        className="p-5 [overflow-wrap:anywhere] sm:max-w-xl sm:p-6 lg:max-w-2xl 2xl:max-w-3xl"
      >
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${categoryConfig.bgColor} ${categoryConfig.textColor}`}
            >
              {categoryConfig.label}
            </span>

            {parseCharge(place.osmCharge) === null && (
              <Badge variant="outline" className="text-xs">
                <PriceText level={place.priceLevel} />
              </Badge>
            )}

            {place.isVisited && (
              <Badge
                variant="outline"
                className="border-emerald-200 bg-emerald-50 text-xs text-emerald-700"
              >
                Visited
              </Badge>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <DialogTitle className="text-base">{place.name}</DialogTitle>

              <DialogDescription className="mt-1 text-xs text-slate-500">
                {place.address}
              </DialogDescription>

              <TicketPrice charge={place.osmCharge} className="mt-1 text-xs" />
            </div>

            {/* A place that was only found on the map is not in the catalog yet, so it has no page */}
            {showPlaceLink && !place.isDiscovered && (
              <Button
                asChild
                size="sm"
                className="shrink-0 gap-1 self-end px-2.5 text-xs sm:self-auto"
              >
                <Link href={`/places/${place.id}`}>
                  <ExternalLink className="h-3 w-3" />
                  Open place page
                </Link>
              </Button>
            )}
          </div>
        </DialogHeader>

        {/* Active user session */}
        {currentUsername && (
          <Card className="mt-4 border-slate-200/80 bg-slate-50">
            <CardContent className="flex items-center gap-2 p-2.5 text-xs text-slate-700">
              <User className="h-4 w-4 shrink-0 text-indigo-600" />

              <span>
                Posting as:{" "}
                <strong className="text-slate-900">@{currentUsername}</strong>
              </span>
            </CardContent>
          </Card>
        )}

        {/* Feedback Alerts */}
        {submitSuccess && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{submitSuccess}</span>
          </div>
        )}

        {/* Review Form: one review per user and place, so a user who reviewed it sees a notice. While the
            reviews load it is not known yet, so a grey block holds the place of the form: the form does not jump in
            (the list below says it is loading). */}
        {currentUsername && isLoadingReviews ? (
          <div
            data-testid="review-form-skeleton"
            aria-hidden="true"
            className="mt-5 h-80 animate-pulse rounded-xl bg-slate-100"
          />
        ) : currentUsername && hasReviewedPlace(reviews, currentUsername) ? (
          <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            {ALREADY_REVIEWED_MESSAGE}
          </p>
        ) : currentUsername ? (
          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <RatingField
              id="review-rating"
              value={rating}
              onChange={setRating}
              disabled={isSubmitting}
              error={errors.rating}
              required
            />

            <PriceLevelField
              id="review-price-level"
              value={priceLevel}
              onChange={setPriceLevel}
              disabled={isSubmitting}
              error={errors.priceLevel}
              required
            />

            <div>
              <Label htmlFor="review-comment">
                Review text <span className="text-rose-500">*</span>
              </Label>

              <Textarea
                id="review-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                placeholder="Share tips, favorite highlights, or best visiting hours…"
                required
                disabled={isSubmitting}
                aria-invalid={errors.text ? true : undefined}
                aria-describedby={
                  errors.text ? "review-comment-error" : undefined
                }
              />

              {errors.text && (
                <p
                  id="review-comment-error"
                  className="mt-1.5 text-xs text-red-600"
                >
                  {errors.text}
                </p>
              )}
            </div>

            {/* Next to the buttons, where the person is looking when the post fails (AC3) */}
            {errorMessage && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                <span>{errorMessage}</span>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={isSubmitting} className="gap-1.5">
                {isSubmitting ? (
                  "Posting…"
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Post review
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <p className="mt-5 text-xs text-slate-600">
            <Link
              href="/login"
              className="font-medium text-indigo-600 hover:underline"
            >
              Log in to review
            </Link>
          </p>
        )}

        {/* Historical Reviews */}
        <Separator className="mt-6" />

        <div className="mt-5">
          {voteError && (
            <p
              role="alert"
              className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
            >
              {voteError}
            </p>
          )}

          {/* Reviews heading and sort selector */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <MessageSquare className="h-3.5 w-3.5 text-slate-500" />
              Recent reviews
              {/* No count while loading or after a failure: "(0)" would say there are none */}
              {!isLoadingReviews && !reviewsFailed && ` (${reviews.length})`}
            </h4>

            <div className="flex items-center gap-2">
              <label htmlFor="review-sort" className="text-xs text-slate-600">
                Sort by
              </label>

              <select
                id="review-sort"
                value={reviewSort}
                onChange={(e) =>
                  onReviewSortChange?.(
                    e.target.value as "newest" | "most_helpful"
                  )
                }
                disabled={!onReviewSortChange || isLoadingReviews}
                className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700"
              >
                <option value="newest">Newest</option>

                <option value="most_helpful">Most helpful</option>
              </select>
            </div>
          </div>

          {isLoadingReviews ? (
            <p role="status" className="text-xs text-slate-600">
              Loading reviews…
            </p>
          ) : reviewsFailed ? (
            <div role="alert" className="text-xs">
              <p className="text-rose-700">The reviews could not be loaded.</p>

              {onRetryReviews && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={onRetryReviews}
                >
                  Try again
                </Button>
              )}
            </div>
          ) : reviews.length === 0 ? (
            <p className="text-xs text-slate-500">
              No reviews yet. Be the first to share your experience with this
              place.
            </p>
          ) : (
            <div
              // 192 px on a phone, 40% of the window from a tablet up; at its end it does not scroll the page (#187)
              className="max-h-48 space-y-2.5 overflow-y-auto overscroll-contain pr-1 md:max-h-[40dvh]"
            >
              {/* The server gives the order chosen; the own review goes first in both */}
              {ownReviewsFirst(reviews, isOwnReview).map((review) => (
                <Card key={review.id} className="border-slate-100 bg-slate-50">
                  <CardContent className="p-2.5 text-xs">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 text-xs text-slate-500">
                      <span className="min-w-0 break-all font-semibold text-slate-800">
                        @{review.user?.username || "anonymous"}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {review.priceLevel && (
                          <Badge
                            variant="outline"
                            className="px-1.5 py-0 text-xs font-normal text-slate-600"
                          >
                            <PriceText level={review.priceLevel} />
                          </Badge>
                        )}

                        <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                          <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                          {review.rating}
                        </span>
                      </div>
                    </div>

                    {review.text && (
                      <p className="mt-1 break-words text-slate-600">
                        {review.text}
                      </p>
                    )}

                    {/* Helpful vote button */}
                    <div className="mt-2 flex items-center gap-2">
                      {currentUsername ? (
                        <Button
                          type="button"
                          variant={review.hasVoted ? "secondary" : "outline"}
                          size="sm"
                          className="h-7 gap-1.5 px-2 text-xs aria-disabled:opacity-50"
                          onClick={() => onHelpfulVote?.(review.id)}
                          disabled={isOwnReview(review) || !onHelpfulVote}
                          // while a vote saves: a disabled button would drop the keyboard focus, and
                          // the hook ignores the click
                          aria-disabled={votingReviewId !== null || undefined}
                          aria-pressed={Boolean(review.hasVoted)}
                          aria-label={
                            review.hasVoted
                              ? `Remove helpful vote from review by ${review.user?.username || "anonymous"}`
                              : `Mark review by ${review.user?.username || "anonymous"} as helpful`
                          }
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          Helpful ({review.helpfulCount ?? 0})
                        </Button>
                      ) : (
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1.5 px-2 text-xs"
                        >
                          <Link
                            href="/login"
                            title="Log in to vote"
                            aria-label={`Log in to mark review by ${review.user?.username || "anonymous"} as helpful (${review.helpfulCount ?? 0})`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            Helpful ({review.helpfulCount ?? 0})
                          </Link>
                        </Button>
                      )}

                      {isOwnReview(review) && (
                        <span className="text-xs text-slate-500">
                          Your review
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
