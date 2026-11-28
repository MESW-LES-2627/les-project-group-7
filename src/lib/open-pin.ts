/** A place whose pin should open its popup once the map has moved to it (the Map button, #187). */
export interface OpenPinRequest {
  placeId: string;
  /** When it was asked (Date.now()), so clicking the same place again asks again. */
  at: number;
}

/** How long after the click a pin still opens: the map flies there in 0.8 s. */
export const OPEN_PIN_WINDOW_MS = 3000;

/**
 * Whether the pin of `placeId` opens its popup now: only the place asked for, and only shortly
 * after the click, so a pin that shows again later (panning back to it) does not open by itself.
 */
export function opensNow(
  request: OpenPinRequest | null | undefined,
  placeId: string,
  now: number
): boolean {
  return (
    !!request &&
    request.placeId === placeId &&
    now - request.at <= OPEN_PIN_WINDOW_MS
  );
}
