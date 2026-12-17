import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Loading from "./loading";

describe("trip loading page", () => {
  it("announces itself as busy and says which page is loading", () => {
    const html = renderToStaticMarkup(<Loading />);

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading your trip");
  });
});
