import { prisma } from "@/lib/prisma";

/**
 * Counts one call for a key in a fixed window and returns the count and the start of the window.
 * The counter is a row of the RateLimit table (the one the authentication library uses for its
 * own limits, with its own keys), updated in a single statement so two requests at the same
 * moment cannot both read the old count. In this row "lastRequest" holds the window start.
 */
export async function countAttempt(key: string, windowMs: number) {
  const now = Date.now();
  const windowStart = now - windowMs;

  const rows = await prisma.$queryRaw<{ count: number; lastRequest: bigint }[]>`
    INSERT INTO "RateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${crypto.randomUUID()}, ${key}, 1, ${BigInt(now)}::bigint)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."lastRequest" <= ${BigInt(windowStart)}::bigint
                     THEN 1 ELSE "RateLimit"."count" + 1 END,
      "lastRequest" = CASE WHEN "RateLimit"."lastRequest" <= ${BigInt(windowStart)}::bigint
                           THEN ${BigInt(now)}::bigint ELSE "RateLimit"."lastRequest" END
    RETURNING "count", "lastRequest"`;

  return {
    count: Number(rows[0].count),
    windowStart: Number(rows[0].lastRequest),
    now,
  };
}
