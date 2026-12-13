import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import AppError from "./error";
import Loading from "./loading";
import NotFound from "./not-found";

describe("app-wide fallbacks", () => {
  it("error is an alert with a Try again button", () => {
    const html = renderToStaticMarkup(
      <AppError error={new Error("boom")} reset={() => {}} />
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("We could not load this page");
    expect(html).toContain("Try again");
  });

  it("loading announces itself as busy", () => {
    const html = renderToStaticMarkup(<Loading />);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
  });

  it("not found links back home", () => {
    const html = renderToStaticMarkup(<NotFound />);
    expect(html).toContain('href="/"');
    expect(html).toContain("Back to places");
  });
});
