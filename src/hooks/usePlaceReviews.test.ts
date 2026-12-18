/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { PlaceCategory } from "@prisma/client";
import { usePlaceReviews } from "./usePlaceReviews";
import type { PlaceItem } from "@/components/PlaceExplorer";
import { NETWORK_ERROR } from "@/domain/reviews/review-form";

afterEach(() => vi.unstubAllGlobals());

const place = (id: string): PlaceItem => ({
  id,
  name: `Place ${id}`,
  category: PlaceCategory.MUSEUM,
  address: "Porto",
  latitude: 41.1,
  longitude: -8.6,
  averageRating: null,
  reviewCount: 0,
});

const json = (body: unknown, ok = true) => ({
  ok,
  status: ok ? 200 : 500,
  json: async () => body,
});

const review = (id: string) => ({
  id,
  rating: 4,
  text: "Nice",
  createdAt: "2026-11-01T10:00:00.000Z",
  user: { username: "rui" },
});

function setup(currentUsername: string | null = "ana") {
  return renderHook(() =>
    usePlaceReviews({
      currentUsername,
      onPlaceUpdated: () => {},
    })
  );
}

describe("usePlaceReviews: loading the reviews of a place (#187)", () => {
  it("does not show the reviews of the place opened before while the next one loads", async () => {
    let answerB: (value: unknown) => void = () => {};

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(json([review("a1"), review("a2")]))
        .mockImplementationOnce(() => new Promise((r) => (answerB = r)))
    );

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(2));

    act(() => result.current.openReviewModal(place("B")));

    expect(result.current.reviewsList).toEqual([]);
    expect(result.current.isLoadingReviews).toBe(true);

    await act(async () => answerB(json([review("b1")])));

    expect(result.current.reviewsList.map((r) => r.id)).toEqual(["b1"]);
  });

  it("ignores a slow answer for a place that is no longer the one opened", async () => {
    let answerA: (value: unknown) => void = () => {};

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementationOnce(() => new Promise((r) => (answerA = r)))
        .mockResolvedValueOnce(json([review("b1")]))
    );

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));
    act(() => result.current.closeReviewModal());
    act(() => result.current.openReviewModal(place("B")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    await act(async () => answerA(json([review("a1"), review("a2")])));

    expect(result.current.reviewsList.map((r) => r.id)).toEqual(["b1"]);
    expect(result.current.isLoadingReviews).toBe(false);
  });

  it("does not let a failed answer for an earlier place mark the next one as failed", async () => {
    let failA: (error: unknown) => void = () => {};

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementationOnce(() => new Promise((_, rej) => (failA = rej)))
        .mockResolvedValueOnce(json([review("b1")]))
    );

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));
    act(() => result.current.openReviewModal(place("B")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    await act(async () => failA(new TypeError("Failed to fetch")));

    expect(result.current.reviewsFailed).toBe(false);
    expect(result.current.reviewsList.map((r) => r.id)).toEqual(["b1"]);
  });

  it("says the load failed, instead of an empty list, when the server answers an error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({}, false)));

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsFailed).toBe(true));

    expect(result.current.isLoadingReviews).toBe(false);
  });

  it("says the load failed when the server cannot be reached, and tries again on request", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(json([review("a1")]));

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsFailed).toBe(true));

    act(() => result.current.retryReviews());

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    expect(result.current.reviewsFailed).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("usePlaceReviews: posting a review (#187, AC3)", () => {
  async function postWith(answer: () => Promise<unknown>) {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(json([])).mockImplementationOnce(answer)
    );

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.isLoadingReviews).toBe(false));

    await act(async () => result.current.handleSubmitReview(4, "Nice", "€"));

    return result.current;
  }

  it("says the server could not be reached, not the browser's words", async () => {
    const state = await postWith(() =>
      Promise.reject(new TypeError("Failed to fetch"))
    );

    expect(state.errorMsg).toBe(NETWORK_ERROR);
    expect(state.isSubmitting).toBe(false);
  });

  it("passes the server's message on", async () => {
    const state = await postWith(async () =>
      json({ error: "You have already reviewed this place" }, false)
    );

    expect(state.errorMsg).toBe("You have already reviewed this place");
  });

  it("gives a plain message when the server sends none, or no JSON at all", async () => {
    const state = await postWith(async () => ({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    }));

    expect(state.errorMsg).toBe("Could not post the review, try again");
  });
});

// Task #209 - Helpful Votes Frontend

describe("usePlaceReviews: helpful votes (#209)", () => {
  it("tells the page behind after a saved vote, and not after a failed one", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json([{ ...review("r1"), helpfulCount: 0, hasVoted: false }])
      )
      .mockResolvedValueOnce(json({ helpfulCount: 1, hasVoted: true }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const onVoted = vi.fn();
    const { result } = renderHook(() =>
      usePlaceReviews({
        currentUsername: "ana",
        onPlaceUpdated: vi.fn(),
        onVoted,
      })
    );
    act(() => result.current.openReviewModal(place("A")));
    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    await act(async () => result.current.handleHelpfulVote("r1"));
    await act(async () => result.current.handleHelpfulVote("r1"));

    expect(onVoted).toHaveBeenCalledTimes(1);
  });

  it("keeps the reviews on screen while they are read in another order, and waits to vote", async () => {
    let answer: (response: unknown) => void = () => {};
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json([{ ...review("r1"), helpfulCount: 0, hasVoted: false }])
      )
      .mockReturnValueOnce(new Promise((r) => (answer = r)));
    vi.stubGlobal("fetch", fetchMock);
    const { result } = setup();
    act(() => result.current.openReviewModal(place("A")));
    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    act(() => result.current.handleReviewSortChange("most_helpful"));
    await act(async () => result.current.handleHelpfulVote("r1"));

    expect(result.current.isLoadingReviews).toBe(false);
    expect(result.current.reviewsList).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await act(async () => answer(json([])));
  });

  it("adds a helpful vote with POST and updates the review", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json([
          {
            ...review("r1"),
            helpfulCount: 2,
            hasVoted: false,
          },
        ])
      )
      .mockResolvedValueOnce(
        json({
          helpfulCount: 3,
          hasVoted: true,
        })
      );

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    await act(async () => result.current.handleHelpfulVote("r1"));

    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/reviews/r1/helpful", {
      method: "POST",
    });

    expect(result.current.reviewsList[0].helpfulCount).toBe(3);
    expect(result.current.reviewsList[0].hasVoted).toBe(true);
    expect(result.current.votingReviewId).toBeNull();
    expect(result.current.voteError).toBeNull();
  });

  it("removes an existing helpful vote with DELETE", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json([
          {
            ...review("r1"),
            helpfulCount: 3,
            hasVoted: true,
          },
        ])
      )
      .mockResolvedValueOnce(
        json({
          helpfulCount: 2,
          hasVoted: false,
        })
      );

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    await act(async () => result.current.handleHelpfulVote("r1"));

    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/reviews/r1/helpful", {
      method: "DELETE",
    });

    expect(result.current.reviewsList[0].helpfulCount).toBe(2);
    expect(result.current.reviewsList[0].hasVoted).toBe(false);
  });

  it("does not allow voting on the user's own review", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      json([
        {
          ...review("r1"),
          user: { username: "ANA" },
          helpfulCount: 0,
          hasVoted: false,
        },
      ])
    );

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    await act(async () => result.current.handleHelpfulVote("r1"));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.votingReviewId).toBeNull();
  });

  it("does not allow anonymous users to vote", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json([review("r1")]));

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup(null);

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    await act(async () => result.current.handleHelpfulVote("r1"));

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows an error and preserves the count when voting fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json([
          {
            ...review("r1"),
            helpfulCount: 2,
            hasVoted: false,
          },
        ])
      )
      .mockResolvedValueOnce(json({}, false));

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    await act(async () => result.current.handleHelpfulVote("r1"));

    expect(result.current.voteError).toBe(
      "Could not update helpful vote. Please try again."
    );
    expect(result.current.reviewsList[0].helpfulCount).toBe(2);
    expect(result.current.reviewsList[0].hasVoted).toBe(false);
    expect(result.current.votingReviewId).toBeNull();
  });

  it("prevents voting on a review that does not exist", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json([review("r1")]));

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    await act(async () => result.current.handleHelpfulVote("unknown"));

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("requests Most helpful sorting from the backend", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json([review("r1")]))
      .mockResolvedValueOnce(json([review("r2"), review("r1")]));

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    expect(result.current.reviewSort).toBe("newest");

    act(() => result.current.handleReviewSortChange("most_helpful"));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(2));

    expect(result.current.reviewSort).toBe("most_helpful");

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/reviews?placeId=A&sort=most_helpful"
    );

    expect(result.current.reviewsList.map((r) => r.id)).toEqual(["r2", "r1"]);
  });

  it("keeps the selected sort when retrying a failed request", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json([review("r1")]))
      .mockResolvedValueOnce(json({}, false))
      .mockResolvedValueOnce(json([review("r2")]));

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    act(() => result.current.handleReviewSortChange("most_helpful"));

    await waitFor(() => expect(result.current.reviewsFailed).toBe(true));

    act(() => result.current.retryReviews());

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    expect(result.current.reviewsFailed).toBe(false);
    expect(result.current.reviewSort).toBe("most_helpful");

    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/reviews?placeId=A&sort=most_helpful"
    );
  });

  it("resets sorting to Newest when another place is opened", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json([review("r1")]))
      .mockResolvedValueOnce(json([review("r2")]))
      .mockResolvedValueOnce(json([review("r3")]));

    vi.stubGlobal("fetch", fetchMock);

    const { result } = setup();

    act(() => result.current.openReviewModal(place("A")));

    await waitFor(() => expect(result.current.reviewsList).toHaveLength(1));

    act(() => result.current.handleReviewSortChange("most_helpful"));

    await waitFor(() => expect(result.current.reviewSort).toBe("most_helpful"));

    act(() => result.current.openReviewModal(place("B")));

    await waitFor(() => expect(result.current.reviewsList[0]?.id).toBe("r3"));

    expect(result.current.reviewSort).toBe("newest");

    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/reviews?placeId=B&sort=newest"
    );
  });
});
