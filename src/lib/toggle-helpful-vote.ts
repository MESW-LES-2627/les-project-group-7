/** What the person reads when a helpful vote could not be saved. */
export const HELPFUL_VOTE_FAILED =
  "Could not update helpful vote. Please try again.";

/**
 * Adds the helpful vote of the logged-in user to a review, or takes it back when they had voted
 * (US-S9-01), and answers what the server has now. Throws when it was not saved.
 */
export async function toggleHelpfulVote(
  reviewId: string,
  hasVoted: boolean
): Promise<{ helpfulCount: number; hasVoted: boolean }> {
  const response = await fetch(
    `/api/reviews/${encodeURIComponent(reviewId)}/helpful`,
    { method: hasVoted ? "DELETE" : "POST" }
  );
  if (!response.ok) throw new Error(`helpful vote answered ${response.status}`);
  return response.json();
}
