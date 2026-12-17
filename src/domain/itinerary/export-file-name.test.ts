import { describe, it, expect } from "vitest";
import { exportFileName } from "./export-file-name";

describe("exportFileName", () => {
  it("makes a lower-case name with dashes", () => {
    expect(exportFileName("Porto weekend")).toBe("porto-weekend");
  });

  it("drops accents and symbols that a header or a file system dislikes", () => {
    expect(exportFileName('Lisboa: "São Jorge" / 2026')).toBe(
      "lisboa-sao-jorge-2026"
    );
  });

  it("uses a plain name when nothing is left", () => {
    expect(exportFileName("日本")).toBe("itinerary");
    expect(exportFileName("")).toBe("itinerary");
  });
});
