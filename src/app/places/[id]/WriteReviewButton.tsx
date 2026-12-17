"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import ReviewModal from "@/components/ReviewModal";
import { usePlaceReviews } from "@/hooks/usePlaceReviews";
import type { PlaceItem } from "@/components/PlaceExplorer";

interface WriteReviewButtonProps {
  place: PlaceItem;
  currentUsername: string | null;
  isFirst: boolean;
}

/**
 * Client button opening the review modal and refreshing the page upon submission (AC4, #29).
 */
export default function WriteReviewButton({
  place,
  currentUsername,
  isFirst,
}: WriteReviewButtonProps) {
  const router = useRouter();
  // The page is refreshed when the dialog is closed: refreshing at once replaces the button that holds the
  // dialog and the confirmation with Edit and Delete, and the person is told nothing (#187).
  const refreshOnClose = useRef(false);

  const {
    activeReviewPlace,
    reviewsList,
    isLoadingReviews,
    reviewsFailed,
    retryReviews,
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
  } = usePlaceReviews({
    currentUsername,
    // The reviews of the page behind show the same votes
    onVoted: () => router.refresh(),
    onPlaceUpdated: () => {
      refreshOnClose.current = true;
    },
  });

  return (
    <>
      <Button
        type="button"
        onClick={() => openReviewModal(place)}
        className="bg-indigo-600 text-white hover:bg-indigo-500"
      >
        {isFirst ? "Write the first review" : "Write a review"}
      </Button>

      <ReviewModal
        showPlaceLink={false}
        place={activeReviewPlace}
        currentUsername={currentUsername}
        reviews={reviewsList}
        isLoadingReviews={isLoadingReviews}
        reviewsFailed={reviewsFailed}
        onRetryReviews={retryReviews}
        isSubmitting={isSubmitting}
        submitSuccess={submitSuccess}
        errorMessage={errorMsg}
        onClose={() => {
          closeReviewModal();
          if (refreshOnClose.current) {
            refreshOnClose.current = false;
            router.refresh();
          }
        }}
        onSubmit={handleSubmitReview}
        onHelpfulVote={handleHelpfulVote}
        votingReviewId={votingReviewId}
        voteError={voteError}
        reviewSort={reviewSort}
        onReviewSortChange={handleReviewSortChange}
      />
    </>
  );
}
