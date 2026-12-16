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
  rememberSizes,
  storeSizes,
} from "./planner-pane-sizes";

const DEFAULTS = { horizontal: FIRST_SPLIT, vertical: FIRST_SPLIT };

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

// @covers US-E4-01 AC25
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
  it("reads the sizes of each direction", () => {
    expect(readSavedSizes('{"horizontal":[30,70],"vertical":[55,45]}')).toEqual(
      { horizontal: [30, 70], vertical: [55, 45] }
    );
  });

  it("falls back for one direction without touching the other", () => {
    expect(readSavedSizes('{"horizontal":[30,70],"vertical":[100,0]}')).toEqual(
      {
        horizontal: [30, 70],
        vertical: FIRST_SPLIT,
      }
    );
  });

  it.each([null, "", "not json", "[]", "7", '"x"', '{"horizontal":"a"}'])(
    "falls back to the defaults for %j",
    (raw) => {
      expect(readSavedSizes(raw)).toEqual(DEFAULTS);
    }
  );
});

describe("rememberSizes", () => {
  it("sets the sizes of one direction", () => {
    expect(rememberSizes(DEFAULTS, "vertical", [20, 80])).toEqual({
      horizontal: FIRST_SPLIT,
      vertical: [20, 80],
    });
  });

  it("refuses a pane dragged shut", () => {
    expect(rememberSizes(DEFAULTS, "horizontal", [100, 0])).toBeNull();
    expect(rememberSizes(DEFAULTS, "horizontal", [0, 100])).toBeNull();
  });
});

describe("the storage", () => {
  it("keeps what was stored", () => {
    storeSizes({ horizontal: [30, 70], vertical: [55, 45] });
    expect(localStorage.getItem(KEY)).toBe(
      '{"horizontal":[30,70],"vertical":[55,45]}'
    );
    expect(loadSizes().horizontal).toEqual([30, 70]);
  });

  it("does not throw when the storage does", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(loadSizes()).toEqual(DEFAULTS);
    expect(() => storeSizes(DEFAULTS)).not.toThrow();
  });
});
