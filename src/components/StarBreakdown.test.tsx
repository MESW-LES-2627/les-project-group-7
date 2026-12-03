/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import StarBreakdown from "./StarBreakdown";

afterEach(cleanup);

describe("StarBreakdown: a row with no reviews stays readable (#187)", () => {
  it("does not use the faint slate-400, which is below 4.5:1 on both themes", () => {
    render(
      <StarBreakdown
        counts={[
          { stars: 5, count: 3 },
          { stars: 4, count: 0 },
          { stars: 3, count: 0 },
          { stars: 2, count: 0 },
          { stars: 1, count: 0 },
        ]}
      />
    );

    const empty = screen.getByRole("img", { name: "1 star: 0 reviews" });
    expect(empty.className).not.toContain("text-slate-400");
    expect(empty.className).toContain("text-slate-500");
  });
});
