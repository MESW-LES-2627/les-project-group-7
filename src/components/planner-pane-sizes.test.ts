/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FIRST_SPLIT,
  KEY,
  isSplit,
  loadSizes,
  readSavedSizes,
  storeSizes,
} from "./planner-pane-sizes";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("isSplit", () => {
  it.each([
    [[30, 70], true],
    [[99.5, 1], true],
    [[1, 99], true],
    [[100, 0], false],
    [[0, 100], false],
    [[0.5, 99.5], false],
    [[30, 60], false],
    [[30, 70, 0], false],
    [[30], false],
    [[NaN, 100], false],
    [[Infinity, -Infinity], false],
    [["30", "70"], false],
    [null, false],
    ["30,70", false],
  ])("%j is %s", (value, expected) => {
    expect(isSplit(value)).toBe(expected);
  });
});

describe("readSavedSizes", () => {
  it("reads the saved widths", () => {
    expect(readSavedSizes("[30,70]")).toEqual([30, 70]);
  });

  it.each([
    null,
    "",
    "not json",
    "[]",
    "7",
    '"x"',
    "[100,0]",
    "[30,30]",
    '{"horizontal":[30,70]}',
  ])("falls back to the default widths for %j", (raw) => {
    expect(readSavedSizes(raw)).toEqual(FIRST_SPLIT);
  });
});

describe("the storage", () => {
  it("keeps what was stored", () => {
    storeSizes([30, 70]);
    expect(localStorage.getItem(KEY)).toBe("[30,70]");
    expect(loadSizes()).toEqual([30, 70]);
  });

  it("does not throw when the storage does", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(loadSizes()).toEqual(FIRST_SPLIT);
    expect(() => storeSizes(FIRST_SPLIT)).not.toThrow();
  });
});
