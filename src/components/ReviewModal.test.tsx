/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PlaceCategory } from "@prisma/client";
import ReviewModal, { type ReviewItem } from "./ReviewModal";
import type { PlaceItem } from "./PlaceExplorer";
import {
  PRICE_LEVEL_MISSING,
  RATING_MISSING,
  TEXT_MISSING,
} from "@/domain/reviews/review-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

afterEach(() => cleanup());

const place = (extra: Partial<PlaceItem> = {}): PlaceItem => ({
  id: "place-1",
  name: "Palácio da Bolsa",
  category: PlaceCategory.MONUMENT,
  address: "Rua de Ferreira Borges, Porto",
  latitude: 41.14,
  longitude: -8.61,
  averageRating: 4.5,
  reviewCount: 3,
  ...extra,
});

const review = (id: string, username: string, text: string): ReviewItem => ({
  id,
  rating: 4,
  priceLevel: "€€",
  text,
  createdAt: "2026-05-01T10:00:00.000Z",
  user: { username },
});

function renderModal(
  props: {
    place?: PlaceItem;
    username?: string | null;
    reviews?: ReviewItem[];
    showPlaceLink?: boolean;
    isLoadingReviews?: boolean;
    reviewsFailed?: boolean;
    onRetryReviews?: () => void;
    isSubmitting?: boolean;
    errorMessage?: string | null;
    onSubmit?: () => void;
    onHelpfulVote?: (reviewId: string) => void;
    votingReviewId?: string | null;
    voteError?: string | null;
    reviewSort?: "newest" | "most_helpful";
    onReviewSortChange?: (sort: "newest" | "most_helpful") => void;
  } = {}
) {
  return render(
    <ReviewModal
      place={props.place ?? place()}
      currentUsername={props.username === undefined ? "ana" : props.username}
      showPlaceLink={props.showPlaceLink}
      reviews={props.reviews ?? []}
      isLoadingReviews={props.isLoadingReviews ?? false}
      reviewsFailed={props.reviewsFailed}
      onRetryReviews={props.onRetryReviews}
      isSubmitting={props.isSubmitting ?? false}
      submitSuccess={null}
      errorMessage={props.errorMessage ?? null}
      onClose={() => {}}
      onSubmit={props.onSubmit ?? (() => {})}
      onHelpfulVote={props.onHelpfulVote}
      votingReviewId={props.votingReviewId}
      voteError={props.voteError}
      reviewSort={props.reviewSort}
      onReviewSortChange={props.onReviewSortChange}
    />
  );
}

const postButton = () =>
  screen.getByRole("button", { name: /post review/i }) as HTMLButtonElement;

const reviewTexts = () =>
  screen
    .getAllByText(/^(newer|mine|older) review$/)
    .map((el) => el.textContent);

// @covers US-C1-01 AC1
describe("ReviewModal: the page of the place", () => {
  it("has a button that opens the page of a place of the catalog", () => {
    renderModal();

    const link = screen.getByRole("link", { name: /open place page/i });

    expect(link.getAttribute("href")).toBe("/places/place-1");
  });

  it("has no such button on the page of the place itself, where it would lead nowhere new", () => {
    renderModal({ showPlaceLink: false });

    expect(screen.queryByRole("link", { name: /open place page/i })).toBeNull();
  });

  it("has no such button for a place that was only found on the map, which has no page", () => {
    renderModal({ place: place({ id: "osm-node-1", isDiscovered: true }) });

    expect(screen.queryByRole("link", { name: /open place page/i })).toBeNull();
  });
});

describe("ReviewModal: the ticket price of the place (US-S11-01)", () => {
  it("shows the ticket price instead of the price level of the place", () => {
    // The form still has its own "€€" button, which is the price of a review and not of the place
    const withoutTicket = renderModal({
      place: place({ priceLevel: "€€" }),
    });
    const levels = screen.getAllByText("€€").length;
    withoutTicket.unmount();

    renderModal({ place: place({ priceLevel: "€€", osmCharge: "8 EUR" }) });

    expect(screen.getByText("Ticket price: 8 EUR")).toBeTruthy();
    expect(screen.getAllByText("€€")).toHaveLength(levels - 1);
  });

  it("keeps the price level when the place has no readable ticket price", () => {
    renderModal({ place: place({ priceLevel: "€€", osmCharge: null }) });

    expect(screen.queryByText(/Ticket price/)).toBeNull();
    expect(screen.getAllByText("€€").length).toBeGreaterThan(0);
  });
});

describe("ReviewModal: the review of the logged-in user comes first", () => {
  const reviews = [
    review("1", "rui", "newer review"),
    review("2", "ana", "mine review"),
    review("3", "eva", "older review"),
  ];

  it("shows the own review before the others and keeps their order", () => {
    renderModal({ reviews });

    expect(reviewTexts()).toEqual([
      "mine review",
      "newer review",
      "older review",
    ]);
  });

  it("compares the usernames without case", () => {
    renderModal({ reviews, username: "ANA" });

    expect(reviewTexts()[0]).toBe("mine review");
  });

  it("keeps the order when nobody is logged in", () => {
    renderModal({ reviews, username: null });

    expect(reviewTexts()).toEqual([
      "newer review",
      "mine review",
      "older review",
    ]);
  });

  it("still counts every review in the title", () => {
    renderModal({ reviews });

    expect(screen.getByText(/Recent reviews \(3\)/)).toBeTruthy();
  });
});

describe("ReviewModal: the form that writes a review", () => {
  it("uses the same rating and price buttons as the dialog that edits a review", () => {
    renderModal();

    expect(screen.getByRole("group", { name: /^Rating/ })).toBeTruthy();
    expect(screen.getByRole("group", { name: /^Price level/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "3 ★" })).toBeTruthy();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("starts with nothing chosen and the post button ready to press (#187)", () => {
    renderModal();

    expect(
      screen.getByRole("button", { name: "4 ★" }).getAttribute("aria-pressed")
    ).toBe("false");
    expect(postButton().disabled).toBe(false);
  });

  it("sends the rating, the comment and the price level that were chosen", async () => {
    const onSubmit = vi.fn();

    render(
      <ReviewModal
        place={place()}
        currentUsername="ana"
        reviews={[]}
        isLoadingReviews={false}
        isSubmitting={false}
        submitSuccess={null}
        errorMessage={null}
        onClose={() => {}}
        onSubmit={onSubmit}
      />
    );

    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "4 ★" }));
    await user.click(screen.getByRole("button", { name: /^€\s?€$/ }));
    await user.type(screen.getByRole("textbox"), "  Great place  ");
    await user.click(postButton());

    expect(onSubmit).toHaveBeenCalledWith(4, "Great place", "€€");
  });
});

describe("ReviewModal: what is missing is said next to the field (#187, AC3)", () => {
  it("shows no message before the first try to post", () => {
    renderModal();

    expect(screen.queryByText(RATING_MISSING)).toBeNull();
    expect(screen.queryByText(TEXT_MISSING)).toBeNull();
  });

  it("names every missing field under it, sends nothing, and moves the focus to the first one", async () => {
    const onSubmit = vi.fn();
    renderModal({ onSubmit });
    const user = userEvent.setup();

    await user.click(postButton());

    expect(onSubmit).not.toHaveBeenCalled();
    const rating = screen.getByRole("group", { name: /^Rating/ });
    expect(within(rating).getByText(RATING_MISSING)).toBeTruthy();
    expect(rating.getAttribute("aria-describedby")).toBe("review-rating-error");
    expect(
      within(screen.getByRole("group", { name: /^Price level/ })).getByText(
        PRICE_LEVEL_MISSING
      )
    ).toBeTruthy();
    expect(screen.getByText(TEXT_MISSING)).toBeTruthy();
    expect(screen.getByRole("textbox").getAttribute("aria-describedby")).toBe(
      "review-comment-error"
    );
    expect(document.activeElement?.textContent).toBe("1 ★");
  });

  it("takes a message away as soon as its field is given, and focuses the next missing one", async () => {
    renderModal();
    const user = userEvent.setup();

    await user.click(postButton());
    await user.click(screen.getByRole("button", { name: "5 ★" }));
    await user.click(screen.getByRole("button", { name: /free/i }));

    expect(screen.queryByText(RATING_MISSING)).toBeNull();
    expect(screen.queryByText(PRICE_LEVEL_MISSING)).toBeNull();
    expect(screen.getByText(TEXT_MISSING)).toBeTruthy();

    await user.click(postButton());
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
  });

  it("reads a text of only spaces as missing", async () => {
    const onSubmit = vi.fn();
    renderModal({ onSubmit });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "3 ★" }));
    await user.click(screen.getByRole("button", { name: /free/i }));
    await user.type(screen.getByRole("textbox"), "    ");
    await user.click(postButton());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(TEXT_MISSING)).toBeTruthy();
  });
});

describe("ReviewModal: while the review is posted (#187, AC1)", () => {
  it("says it is posting and locks the fields and both buttons", () => {
    renderModal({ isSubmitting: true });

    const posting = screen.getByRole("button", { name: /posting…/i });
    expect((posting as HTMLButtonElement).disabled).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "4 ★" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(
      true
    );
  });

  it("shows a failure next to the buttons, announced to screen readers", () => {
    renderModal({ errorMessage: "Could not reach the server, try again" });

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Could not reach the server");
    expect(alert.closest("form")).not.toBeNull();
  });
});

describe("ReviewModal: the list of reviews (#187, AC1, AC2, AC3)", () => {
  it("gives no count and no form while the reviews load, so it never says 0 or shows a form it may take away", () => {
    renderModal({ isLoadingReviews: true });
    expect(screen.getByTestId("review-form-skeleton")).toBeTruthy();
    expect(screen.queryByLabelText(/Review text/)).toBeNull();

    expect(screen.getByText("Recent reviews").textContent).toBe(
      "Recent reviews"
    );
    expect(screen.getByRole("status").textContent).toBe("Loading reviews…");
    expect(screen.queryByRole("button", { name: /post review/i })).toBeNull();
  });

  it("says the reviews could not be loaded instead of saying there are none, and can try again", async () => {
    const onRetryReviews = vi.fn();
    renderModal({ reviewsFailed: true, onRetryReviews });
    const user = userEvent.setup();

    expect(screen.queryByText(/No reviews yet/)).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain(
      "The reviews could not be loaded."
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetryReviews).toHaveBeenCalledOnce();
  });

  it("uses the words of the page of the place when there are no reviews", () => {
    renderModal();

    expect(
      screen.getByText(
        "No reviews yet. Be the first to share your experience with this place."
      )
    ).toBeTruthy();
  });
});

describe("ReviewModal: the notice of a review already written", () => {
  it("shows the notice and no form to a user who already reviewed the place", () => {
    renderModal({ reviews: [review("1", "ana", "mine")] });

    expect(screen.queryByRole("button", { name: "4 ★" })).toBeNull();
    expect(screen.getByText(/already reviewed this place/i)).toBeTruthy();
  });
});

// Task #209 - Helpful Votes Frontend
describe("ReviewModal: helpful votes (#209)", () => {
  it("shows the helpful count and current vote state", () => {
    renderModal({
      reviews: [
        {
          ...review("1", "rui", "Helpful review"),
          helpfulCount: 3,
          hasVoted: true,
        },
      ],
      onHelpfulVote: vi.fn(),
    });

    const button = screen.getByRole("button", {
      name: /remove helpful vote from review by rui/i,
    });

    expect(button.textContent).toContain("Helpful (3)");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect((button as HTMLButtonElement).disabled).toBe(false);
  });

  it("calls the vote handler when the button is clicked", async () => {
    const onHelpfulVote = vi.fn();

    renderModal({
      reviews: [
        {
          ...review("1", "rui", "Helpful review"),
          helpfulCount: 0,
          hasVoted: false,
        },
      ],
      onHelpfulVote,
    });

    const user = userEvent.setup();

    await user.click(
      screen.getByRole("button", {
        name: /mark review by rui as helpful/i,
      })
    );

    expect(onHelpfulVote).toHaveBeenCalledOnce();
    expect(onHelpfulVote).toHaveBeenCalledWith("1");
  });

  it("allows removing an existing helpful vote", async () => {
    const onHelpfulVote = vi.fn();

    renderModal({
      reviews: [
        {
          ...review("1", "rui", "Helpful review"),
          helpfulCount: 2,
          hasVoted: true,
        },
      ],
      onHelpfulVote,
    });

    const user = userEvent.setup();

    await user.click(
      screen.getByRole("button", {
        name: /remove helpful vote from review by rui/i,
      })
    );

    expect(onHelpfulVote).toHaveBeenCalledWith("1");
  });

  it("disables helpful voting on the user's own review", () => {
    const onHelpfulVote = vi.fn();

    renderModal({
      username: "ana",
      reviews: [review("1", "ana", "My review")],
      onHelpfulVote,
    });

    const button = screen.getByRole("button", {
      name: /mark review by ana as helpful/i,
    });

    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Your review")).toBeTruthy();
    expect(onHelpfulVote).not.toHaveBeenCalled();
  });

  it("sends an anonymous visitor to the login instead of voting", () => {
    renderModal({
      username: null,
      reviews: [review("1", "rui", "Public review")],
      onHelpfulVote: vi.fn(),
    });

    const link = screen.getByRole("link", {
      name: /log in to mark review by rui as helpful/i,
    });

    expect(link.getAttribute("href")).toBe("/login");
  });

  it("disables voting while a vote is being processed", () => {
    renderModal({
      reviews: [
        review("1", "rui", "First review"),
        review("2", "eva", "Second review"),
      ],
      onHelpfulVote: vi.fn(),
      votingReviewId: "1",
    });

    const buttons = screen.getAllByRole("button", {
      name: /mark review by .* as helpful/i,
    });

    expect(buttons).toHaveLength(2);

    for (const button of buttons) {
      expect(button.getAttribute("aria-disabled")).toBe("true");
    }
  });

  it("displays an error when helpful voting fails", () => {
    renderModal({
      reviews: [review("1", "rui", "Helpful review")],
      voteError: "Could not update helpful vote. Please try again.",
    });

    expect(screen.getByRole("alert").textContent).toContain(
      "Could not update helpful vote"
    );
  });

  it("calls the sort handler when Most helpful is selected", async () => {
    const onReviewSortChange = vi.fn();

    renderModal({
      reviews: [review("1", "rui", "Helpful review")],
      onReviewSortChange,
    });

    const user = userEvent.setup();

    await user.selectOptions(
      screen.getByRole("combobox", { name: /sort by/i }),
      "most_helpful"
    );

    expect(onReviewSortChange).toHaveBeenCalledWith("most_helpful");
  });

  it("keeps the own review first and the order of the server for the others", () => {
    renderModal({
      username: "ana",
      reviewSort: "most_helpful",
      reviews: [
        {
          ...review("1", "rui", "newer review"),
          helpfulCount: 5,
        },
        {
          ...review("2", "ana", "mine review"),
          helpfulCount: 0,
        },
        {
          ...review("3", "eva", "older review"),
          helpfulCount: 1,
        },
      ],
    });

    expect(reviewTexts()).toEqual([
      "mine review",
      "newer review",
      "older review",
    ]);
  });
});
