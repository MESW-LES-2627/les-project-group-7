import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The header reads the session; it has its own tests
vi.mock("@/components/SiteHeader", () => ({
  default: () => <nav>site header</nav>,
}));
vi.mock("./globals.css", () => ({}));
vi.mock("leaflet/dist/leaflet.css", () => ({}));

import RootLayout, { metadata } from "./layout";

describe("root layout", () => {
  const html = renderToStaticMarkup(
    <RootLayout>
      <main>the page</main>
    </RootLayout>
  );

  it("wraps the page between the header and the map attribution, in English and dark by default", () => {
    expect(html).toContain('<html lang="en" class="dark"');
    expect(html.indexOf("site header")).toBeLessThan(html.indexOf("the page"));
    expect(html.indexOf("the page")).toBeLessThan(
      html.indexOf("OpenStreetMap")
    );
  });

  it("drops the dark class before React runs when the person chose the light theme", () => {
    expect(html).toContain('localStorage.getItem("theme")===');
    expect(html).toContain("classList.remove(");
  });

  it("names the site in the title", () => {
    expect(String(metadata.title)).toContain("DeTourist");
  });
});
