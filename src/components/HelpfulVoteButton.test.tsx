/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import HelpfulVoteButton from "./HelpfulVoteButton";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(
    async () => new Response('{"helpfulCount":3,"hasVoted":true}')
  );
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  refresh.mockClear();
  vi.unstubAllGlobals();
});

const props = {
  reviewId: "r1",
  author: "rui",
  initialCount: 2,
  initiallyVoted: false,
  canVote: true,
  isOwnReview: false,
};
const button = () => screen.getByRole("button");

describe("HelpfulVoteButton (US-S9-01)", () => {
  it("adds the vote, shows the count of the server and reads the page again", async () => {
    render(<HelpfulVoteButton {...props} />);

    await userEvent.click(button());

    expect(fetchMock).toHaveBeenCalledWith("/api/reviews/r1/helpful", {
      method: "POST",
    });
    expect(button().textContent).toContain("Helpful (3)");
    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps the focus while it saves, and sends one vote for two presses", async () => {
    let answer: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((r) => (answer = r)));
    render(<HelpfulVoteButton {...props} />);
    button().focus();

    await userEvent.keyboard("{Enter}{Enter}");

    expect(button().getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(button());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () =>
      answer(new Response('{"helpfulCount":3,"hasVoted":true}'))
    );
  });

  it("takes the count the page gives after it was read again, keeping the focus", async () => {
    const view = render(<HelpfulVoteButton {...props} />);
    button().focus();

    act(() =>
      view.rerender(
        <HelpfulVoteButton {...props} initialCount={7} initiallyVoted />
      )
    );

    expect(button().textContent).toContain("Helpful (7)");
    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(button());
  });

  it("says so when the vote is not saved, and keeps the count", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }));
    render(<HelpfulVoteButton {...props} />);

    await userEvent.click(button());

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(button().textContent).toContain("Helpful (2)");
  });

  it("cannot be used on the own review", () => {
    render(<HelpfulVoteButton {...props} isOwnReview />);

    expect((button() as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Your review")).toBeTruthy();
  });

  it("leads a visitor to the login", () => {
    render(<HelpfulVoteButton {...props} canVote={false} />);

    const link = screen.getByRole("link", {
      name: "Log in to mark review by rui as helpful (2)",
    });
    expect(link.getAttribute("href")).toBe("/login");
  });
  it("keeps the confirmed vote when stale server props arrive", async () => {
    const view = render(<HelpfulVoteButton {...props} />);

    await userEvent.click(button());

    expect(button().textContent).toContain("Helpful (3)");
    expect(button().getAttribute("aria-pressed")).toBe("true");

    view.rerender(
      <HelpfulVoteButton {...props} initialCount={1} initiallyVoted={false} />
    );

    expect(button().textContent).toContain("Helpful (3)");
    expect(button().getAttribute("aria-pressed")).toBe("true");
  });

  it("accepts later server vote changes after the confirmed vote is reflected", async () => {
    const view = render(<HelpfulVoteButton {...props} />);

    await userEvent.click(button());

    expect(button().getAttribute("aria-pressed")).toBe("true");

    view.rerender(
      <HelpfulVoteButton {...props} initialCount={3} initiallyVoted={true} />
    );

    expect(button().getAttribute("aria-pressed")).toBe("true");

    view.rerender(
      <HelpfulVoteButton {...props} initialCount={2} initiallyVoted={false} />
    );

    expect(button().textContent).toContain("Helpful (2)");
    expect(button().getAttribute("aria-pressed")).toBe("false");
  });
});
