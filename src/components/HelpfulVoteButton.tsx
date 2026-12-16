"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  HELPFUL_VOTE_FAILED,
  toggleHelpfulVote,
} from "@/lib/toggle-helpful-vote";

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

  const [vote, setVote] = useState({
    helpfulCount: initialCount,
    hasVoted: initiallyVoted,
  });
  // The page reads the votes again after one (router.refresh): what it gives now replaces what is
  // shown. The button is not remounted for that, so the keyboard focus stays on it.
  const [given, setGiven] = useState({ initialCount, initiallyVoted });
  if (
    given.initialCount !== initialCount ||
    given.initiallyVoted !== initiallyVoted
  ) {
    setGiven({ initialCount, initiallyVoted });
    setVote({ helpfulCount: initialCount, hasVoted: initiallyVoted });
  }
  const [isVoting, setIsVoting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleVote = async () => {
    if (!canVote || isOwnReview || isVoting) return;

    setIsVoting(true);
    setError(null);

    try {
      setVote(await toggleHelpfulVote(reviewId, vote.hasVoted));
      // Refresh server-rendered reviews, including their ordering.
      router.refresh();
    } catch {
      setError(HELPFUL_VOTE_FAILED);
    } finally {
      setIsVoting(false);
    }
  };

  const content = (
    <>
      <ThumbsUp className="h-3.5 w-3.5" />
      Helpful ({vote.helpfulCount})
    </>
  );

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {canVote ? (
        <Button
          type="button"
          variant={vote.hasVoted ? "secondary" : "outline"}
          size="sm"
          className="h-8 gap-1.5 px-2.5 text-xs aria-disabled:opacity-50"
          onClick={handleVote}
          disabled={isOwnReview}
          // while it saves: a disabled button would drop the keyboard focus, and handleVote ignores it
          aria-disabled={isVoting || undefined}
          aria-pressed={vote.hasVoted}
          aria-label={
            vote.hasVoted
              ? `Remove helpful vote from review by ${author}`
              : `Mark review by ${author} as helpful`
          }
        >
          {content}
        </Button>
      ) : (
        // A visitor cannot vote: the same button leads to the login, and says so
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 px-2.5 text-xs"
        >
          <Link
            href="/login"
            title="Log in to vote"
            aria-label={`Log in to mark review by ${author} as helpful (${vote.helpfulCount})`}
          >
            {content}
          </Link>
        </Button>
      )}

      {isOwnReview && (
        <span className="text-xs text-slate-500">Your review</span>
      )}

      {error && (
        <p role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
