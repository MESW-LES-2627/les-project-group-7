import { countAttempt } from "@/lib/rate-limit";

export const NOTIFY_WINDOW_MS = 10 * 60 * 1000;
export const NOTIFY_MAX_SENDS = 3;

/** Counts one trip-list e-mail for a user and says if it may be sent. */
export async function consumeNotifyAttempt(userId: string) {
  const { count, windowStart, now } = await countAttempt(
    `notify:${userId}`,
    NOTIFY_WINDOW_MS
  );
  const msLeft = windowStart + NOTIFY_WINDOW_MS - now;
  return {
    allowed: count <= NOTIFY_MAX_SENDS,
    retryAfterSeconds: Math.max(1, Math.ceil(msLeft / 1000)),
  };
}
