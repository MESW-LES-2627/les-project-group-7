export type Direction = "horizontal" | "vertical";
export type Sizes = [number, number];
export type SavedSizes = Record<Direction, Sizes>;

export const KEY = "planner-pane-sizes";
export const FIRST_SPLIT: Sizes = [60, 40];

/** Two sizes in percent that a split can come back to: finite, each at least 1, adding up to about 100. */
export function isSplit(value: unknown): value is Sizes {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((size) => Number.isFinite(size) && size >= 1) &&
    Math.abs(value[0] + value[1] - 100) <= 1
  );
}

/** The saved sizes of each direction from the raw text of the storage; anything unusable is the default. */
export function readSavedSizes(raw: string | null): SavedSizes {
  let saved: Partial<Record<Direction, unknown>> | null = null;
  try {
    saved = JSON.parse(raw ?? "null");
  } catch {
    // Garbage: the defaults.
  }
  const pick = (direction: Direction) =>
    isSplit(saved?.[direction]) ? (saved[direction] as Sizes) : FIRST_SPLIT;
  return { horizontal: pick("horizontal"), vertical: pick("vertical") };
}

/** The saved sizes with the new ones of a direction, or null when they are not a split (a pane dragged shut, [100, 0]). */
export function rememberSizes(
  saved: SavedSizes,
  direction: Direction,
  sizes: number[]
): SavedSizes | null {
  return isSplit(sizes) ? { ...saved, [direction]: sizes } : null;
}

export function loadSizes(): SavedSizes {
  try {
    return readSavedSizes(localStorage.getItem(KEY));
  } catch {
    return readSavedSizes(null);
  }
}

export function storeSizes(saved: SavedSizes) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Storage can be blocked: the sizes then last until the page closes.
  }
}
