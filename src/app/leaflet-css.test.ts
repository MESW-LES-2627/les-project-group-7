import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");
const LEAFLET_CSS = /import\s+["']leaflet\/dist\/leaflet\.css["']/;

// A stylesheet imported by a lazy map chunk is a <link> that the dev server's Fast Refresh drops and never
// puts back: the map then has no CSS, its tiles are loose images and its pins are gone. In the root layout the
// sheet is part of the page's own CSS, for every map.
it("loads the Leaflet stylesheet in the root layout", () => {
  expect(read("src/app/layout.tsx")).toMatch(LEAFLET_CSS);
});

it.each([
  "src/components/MapComponent.tsx",
  "src/components/PlaceMapInner.tsx",
])("%s leaves the Leaflet stylesheet to the root layout", (file) => {
  expect(read(file)).not.toMatch(LEAFLET_CSS);
});
