import { beforeEach, describe, expect, it, vi } from "vitest";

const { countAttempt } = vi.hoisted(() => ({ countAttempt: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ countAttempt }));

import {
  NOTIFY_MAX_SENDS,
  NOTIFY_WINDOW_MS,
  consumeNotifyAttempt,
} from "./notify-rate-limit";

beforeEach(() => countAttempt.mockReset());

describe("consumeNotifyAttempt", () => {
  it("counts per user and allows up to the maximum", async () => {
    countAttempt.mockResolvedValue({
      count: NOTIFY_MAX_SENDS,
      windowStart: 0,
      now: 0,
    });

    const result = await consumeNotifyAttempt("u1");

    expect(countAttempt).toHaveBeenCalledWith("notify:u1", NOTIFY_WINDOW_MS);
    expect(result.allowed).toBe(true);
  });

  it("refuses the next one and says how long is left in the window", async () => {
    countAttempt.mockResolvedValue({
      count: NOTIFY_MAX_SENDS + 1,
      windowStart: 1000,
      now: 1000 + NOTIFY_WINDOW_MS - 30_000,
    });

    const result = await consumeNotifyAttempt("u1");

    expect(result).toEqual({ allowed: false, retryAfterSeconds: 30 });
  });
});
