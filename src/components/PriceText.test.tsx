/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { formatPriceLevel } from "@/domain/reviews/rating";
import PriceText from "./PriceText";

afterEach(cleanup);

describe("PriceText: the price of a place written the same way everywhere (#187)", () => {
  it("writes the euros close together, in the normal font, on one line", () => {
    const { container } = render(<PriceText level="€€" />);
    const text = container.firstElementChild!;

    expect(text.textContent).toBe(formatPriceLevel("€€"));
    expect(text.className).toContain("tracking-tight");
    expect(text.className).toContain("whitespace-nowrap");
    expect(text.className).not.toContain("font-mono");
  });

  it("writes Free and an unknown price like the rest of the app", () => {
    expect(render(<PriceText level="FREE" />).container.textContent).toBe(
      "Free"
    );
    cleanup();
    expect(render(<PriceText level={null} />).container.textContent).toBe(
      "Price unknown"
    );
  });
});
