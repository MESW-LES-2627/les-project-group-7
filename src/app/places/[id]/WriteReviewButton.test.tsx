/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PlaceCategory } from "@prisma/client";
import { formatPriceLevel } from "@/domain/reviews/rating";
import WriteReviewButton from "./WriteReviewButton";
import type { PlaceItem } from "@/components/PlaceExplorer";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  refresh.mockReset();
  vi.unstubAllGlobals();
});

const place: PlaceItem = {
  id: "place-1",
  name: "Palácio da Bolsa",
  category: PlaceCategory.MONUMENT,
  address: "Porto",
  latitude: 41.14,
  longitude: -8.61,
  averageRating: null,
  reviewCount: 0,
};

const json = (body: unknown) => ({
  ok: true,
  status: 200,
  json: async () => body,
});

describe("WriteReviewButton: the person is told the review was posted (#187, AC1)", () => {
  it("keeps the dialog open with the confirmation, and refreshes the page when it is closed", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(json([]))
        .mockResolvedValueOnce(
          json({
            place: { ...place, averageRating: 4, reviewCount: 1 },
            review: {
              id: "r1",
              rating: 4,
              priceLevel: "€€",
              text: "Lovely",
              createdAt: "2026-12-01T10:00:00.000Z",
              user: { username: "ana" },
            },
          })
        )
    );
    const user = userEvent.setup();
    render(<WriteReviewButton place={place} currentUsername="ana" isFirst />);

    await user.click(
      screen.getByRole("button", { name: /Write the first review/ })
    );
    await user.click(await screen.findByRole("button", { name: "4 ★" }));
    await user.click(
      screen.getByRole("button", { name: formatPriceLevel("€€") })
    );
    await user.type(screen.getByLabelText(/Review text/), "Lovely");
    await user.click(screen.getByRole("button", { name: "Post review" }));

    expect((await screen.findByRole("status")).textContent).toMatch(
      /Review submitted/
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");

    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
