export type Sizes = [number, number];

export const KEY = "planner-pane-sizes";
export const FIRST_SPLIT: Sizes = [60, 40];

/** Two widths in percent that the split can come back to: finite, each at least 1, adding up to about 100. */
export function isSplit(value: unknown): value is Sizes {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((size) => Number.isFinite(size) && size >= 1) &&
    Math.abs(value[0] + value[1] - 100) <= 1
  );
}

/** The saved widths from the raw text of the storage; anything unusable is the default. */
export function readSavedSizes(raw: string | null): Sizes {
  try {
    const saved: unknown = JSON.parse(raw ?? "null");
    if (isSplit(saved)) return saved;
  } catch {
    // Garbage: the default.
  }
  return FIRST_SPLIT;
}

export function loadSizes(): Sizes {
  try {
    return readSavedSizes(localStorage.getItem(KEY));
  } catch {
    return FIRST_SPLIT;
  }
}

export function storeSizes(sizes: Sizes) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sizes));
  } catch {
    // Storage can be blocked: the width then lasts until the page closes.
  }
}
