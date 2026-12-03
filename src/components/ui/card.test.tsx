/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CardTitle } from "./card";

afterEach(cleanup);

describe("CardTitle: the level of the heading follows the page (#187)", () => {
  it("is a level 3 heading unless told otherwise", () => {
    render(<CardTitle>Title</CardTitle>);

    expect(screen.getByRole("heading", { level: 3 })).toBeTruthy();
  });

  it("takes the level the page needs, so a page does not skip levels", () => {
    render(
      <>
        <CardTitle as="h1">One</CardTitle>
        <CardTitle as="h2">Two</CardTitle>
      </>
    );

    expect(screen.getByRole("heading", { level: 1, name: "One" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Two" })).toBeTruthy();
  });
});
