"use client";

import { useCallback, useRef, useState } from "react";
import type { PlaceItem } from "@/components/PlaceExplorer";
import type { ReviewItem } from "@/components/ReviewModal";
import type { PriceLevel } from "@/domain/reviews/rating";
import { failureMessage } from "@/domain/reviews/review-form";
import {
  HELPFUL_VOTE_FAILED,
  toggleHelpfulVote,
} from "@/lib/toggle-helpful-vote";

const POST_FAILED = "Could not post the review, try again";

type ReviewSort = "newest" | "most_helpful";

interface UsePlaceReviewsOptions {
  currentUsername: string | null;
  onPlaceUpdated: (updatedPlace: PlaceItem, createdReview?: ReviewItem) => void;
  /** A helpful vote was saved: the page behind the dialog may show the same review. */
  onVoted?: () => void;
}

export function usePlaceReviews({
  currentUsername,
  onPlaceUpdated,
  onVoted,
}: UsePlaceReviewsOptions) {
  const [activeReviewPlace, setActiveReviewPlace] = useState<PlaceItem | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reviewsList, setReviewsList] = useState<ReviewItem[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [reviewsFailed, setReviewsFailed] = useState(false);
  const [votingReviewId, setVotingReviewId] = useState<string | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [reviewSort, setReviewSort] = useState<ReviewSort>("newest");

  // Both stay the same between renders (useCallback): openReviewModal reaches the
  // memoized map pins, and a new function on every render would re-render them.
  // Number of the last load started: a slow answer of an earlier one is dropped, so the place shown keeps its own reviews
  const latestLoad = useRef(0);
  // While the list is read in another order a vote waits: the answer could undo what the vote shows
  const sorting = useRef(false);

  const fetchReviewsForPlace = useCallback(
    async (
      placeId: string,
      sort: ReviewSort = "newest",
      // the same reviews in another order: they stay on screen until the answer
      keepList = false
    ) => {
      const load = ++latestLoad.current;
      const isLatest = () => load === latestLoad.current;

      // The reviews of the place opened before must not show while these load (#187)
      if (!keepList) {
        setReviewsList([]);
        setIsLoadingReviews(true);
      }
      setReviewsFailed(false);

      try {
        const res = await fetch(
          `/api/reviews?placeId=${encodeURIComponent(placeId)}&sort=${sort}`
        );

        if (!res.ok) throw new Error(`reviews answered ${res.status}`);

        const data: unknown = await res.json();
        if (isLatest()) {
          setReviewsList(Array.isArray(data) ? (data as ReviewItem[]) : []);
        }
      } catch {
        // Not "No reviews yet": the list says it could not be loaded
        if (isLatest()) setReviewsFailed(true);
      } finally {
        if (isLatest()) setIsLoadingReviews(false);
      }
    },
    []
  );

  const openReviewModal = useCallback(
    (place: PlaceItem) => {
      setActiveReviewPlace(place);
      setSubmitSuccess(null);
      setErrorMsg(null);
      setVoteError(null);
      setReviewSort("newest");
      fetchReviewsForPlace(place.id, "newest");
    },
    [fetchReviewsForPlace]
  );

  const closeReviewModal = () => {
    latestLoad.current++;
    setActiveReviewPlace(null);
    setSubmitSuccess(null);
    setErrorMsg(null);
    setVoteError(null);
  };

  const handleReviewSortChange = (sort: ReviewSort) => {
    setReviewSort(sort);
    if (activeReviewPlace) {
      sorting.current = true;
      void fetchReviewsForPlace(activeReviewPlace.id, sort, true).finally(
        () => (sorting.current = false)
      );
    }
  };

  const handleSubmitReview = async (
    rating: number,
    comment: string,
    priceLevel: PriceLevel
  ) => {
    if (!activeReviewPlace) {
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSubmitSuccess(null);

    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          placeId: activeReviewPlace.id,
          rating,
          text: comment,
          priceLevel,
          place: {
            name: activeReviewPlace.name,
            address: activeReviewPlace.address,
            category: activeReviewPlace.category,
            latitude: activeReviewPlace.latitude,
            longitude: activeReviewPlace.longitude,
            priceLevel: activeReviewPlace.priceLevel,
            osmCharge: activeReviewPlace.osmCharge,
          },
        }),
      });

      if (!res.ok) {
        const errData: unknown = await res.json().catch(() => null);
        setErrorMsg(failureMessage(errData, POST_FAILED));
        return;
      }

      const data: unknown = await res.json();
      const updatedPlace = (data as { place: PlaceItem }).place;
      const createdReview = (data as { review: ReviewItem }).review;

      onPlaceUpdated(updatedPlace, createdReview);
      // The server just saved a visit with the review
      setActiveReviewPlace({ ...updatedPlace, isVisited: true });

      if (createdReview) {
        setReviewsList((prev) => [
          {
            ...createdReview,
            helpfulCount: createdReview.helpfulCount ?? 0,
            hasVoted: createdReview.hasVoted ?? false,
            priceLevel: createdReview.priceLevel ?? priceLevel,
            user: { username: currentUsername ?? "" },
          },
          ...prev,
        ]);
      }

      setSubmitSuccess("Review submitted! Place marked as visited.");
    } catch (err: unknown) {
      setErrorMsg(failureMessage(err, POST_FAILED));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleHelpfulVote = async (reviewId: string) => {
    if (!currentUsername || votingReviewId || isLoadingReviews) return;
    if (sorting.current) return;

    const review = reviewsList.find((item) => item.id === reviewId);
    if (!review) return;

    // Users cannot vote on their own reviews.
    if (
      review.user?.username?.toLowerCase() === currentUsername.toLowerCase()
    ) {
      return;
    }

    setVotingReviewId(reviewId);
    setVoteError(null);

    try {
      const data = await toggleHelpfulVote(reviewId, Boolean(review.hasVoted));

      setReviewsList((prev) =>
        prev.map((item) =>
          item.id === reviewId
            ? {
                ...item,
                helpfulCount: data.helpfulCount,
                hasVoted: data.hasVoted,
              }
            : item
        )
      );
      onVoted?.();
    } catch {
      setVoteError(HELPFUL_VOTE_FAILED);
    } finally {
      setVotingReviewId(null);
    }
  };

  return {
    activeReviewPlace,
    reviewsList,
    isLoadingReviews,
    reviewsFailed,
    retryReviews: () => {
      if (activeReviewPlace) {
        void fetchReviewsForPlace(activeReviewPlace.id, reviewSort);
      }
    },
    isSubmitting,
    submitSuccess,
    errorMsg,
    openReviewModal,
    closeReviewModal,
    handleSubmitReview,
    handleHelpfulVote,
    votingReviewId,
    voteError,
    reviewSort,
    handleReviewSortChange,
  };
}
