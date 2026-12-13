import { describe, expect, it, vi } from "vitest";

const { queryRaw } = vi.hoisted(() => ({ queryRaw: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));

import { countAttempt } from "./rate-limit";

describe("countAttempt", () => {
  it("returns the count and window start the database gives back, as numbers", async () => {
    queryRaw.mockResolvedValue([{ count: 2, lastRequest: BigInt(1234) }]);

    const result = await countAttempt("notify:u1", 60_000);

    expect(result.count).toBe(2);
    expect(result.windowStart).toBe(1234);
    expect(result.now).toBeGreaterThan(0);
  });
});
