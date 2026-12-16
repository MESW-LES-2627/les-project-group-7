
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";

interface HelpfulVoteButtonProps {
  reviewId: string;
  author: string;
  initialCount: number;
  initiallyVoted: boolean;
  canVote: boolean;
  isOwnReview: boolean;
}

export default function HelpfulVoteButton({
  reviewId,
  author,
  initialCount,
  initiallyVoted,
  canVote,
  isOwnReview,
}: HelpfulVoteButtonProps) {
  const router = useRouter();

  const [helpfulCount, setHelpfulCount] = useState(initialCount);
  const [hasVoted, setHasVoted] = useState(initiallyVoted);
  const [isVoting, setIsVoting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleVote = async () => {
    if (!canVote || isOwnReview || isVoting) return;

    setIsVoting(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/reviews/${encodeURIComponent(reviewId)}/helpful`,
        {
          method: hasVoted ? "DELETE" : "POST",
        }
      );

      if (!response.ok) {
        throw new Error("Could not update helpful vote");
      }

      const data: {
        helpfulCount: number;
        hasVoted: boolean;
      } = await response.json();

      setHelpfulCount(data.helpfulCount);
      setHasVoted(data.hasVoted);

      // Refresh server-rendered reviews, including their ordering.
      router.refresh();
    } catch {
      setError("Could not update helpful vote. Please try again.");
    } finally {
      setIsVoting(false);
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant={hasVoted ? "secondary" : "outline"}
        size="sm"
        className="h-8 gap-1.5 px-2.5 text-xs"
        onClick={handleVote}
        disabled={!canVote || isOwnReview || isVoting}
        aria-pressed={hasVoted}
        aria-label={
          hasVoted
            ? `Remove helpful vote from review by ${author}`
            : `Mark review by ${author} as helpful`
        }
      >
        <ThumbsUp className="h-3.5 w-3.5" />
        Helpful ({helpfulCount})
      </Button>

      {isOwnReview && (
        <span className="text-xs text-slate-500">
          Your review
        </span>
      )}

      {error && (
        <p role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}