import { countAttempt } from "@/lib/rate-limit";
import {
  REGISTER_WINDOW_MS,
  rateLimitDecision,
} from "@/domain/identity/register-rate-limit";

/** Counts one registration attempt for an address and says if it may go on. */
export async function consumeRegisterAttempt(address: string) {
  const { count, windowStart, now } = await countAttempt(
    `register:${address}`,
    REGISTER_WINDOW_MS
  );
  return rateLimitDecision(count, windowStart, now);
}
