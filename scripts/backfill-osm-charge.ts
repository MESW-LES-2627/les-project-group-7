/**
 * The "Backfill OpenStreetMap charge" command (US-S11-01, #202): sets `Place.osmCharge`, the text of the
 * OpenStreetMap `charge` tag, for the places that are already in the database.
 *
 *   npm run backfill:osm-charge -- [--dry-run] [--if-empty]
 *
 * The snapshots in `prisma/data` were made before the tag was kept, so they do not hold it. The command
 * asks Nominatim (`lookup`, 50 places a request, at most one request a second) for the tags of every place
 * that has an OpenStreetMap id, the places saved from the map included, and then saves the charge of the
 * places where it differs from what the database holds. A place that Nominatim does not return keeps the
 * value it has.
 *
 * Nothing is written unless every request answered. Run it once, right after the migration is deployed,
 * with --dry-run first. It is safe to run again: nothing changes the second time. It does not touch
 * ratings, price levels or reviews. With --dry-run it only counts.
 *
 * With --if-empty it does nothing when a place already has a charge: the deploy workflow uses it, so the
 * backfill runs by itself after the migration, once per database. If OpenStreetMap does not answer, nothing
 * was written, the database stays empty and the next deploy tries again.
 */

import { PrismaClient } from "@prisma/client";
import {
  chargesFromNominatimLookup,
  nominatimLookupIds,
} from "../src/domain/osm/osm";

const prisma = new PrismaClient();

const BATCH_SIZE = 50; // the most that Nominatim answers to one lookup
const PAUSE_MS = 1100; // Nominatim usage policy: at most 1 request per second
const ATTEMPTS = 3;

async function lookup(osmIds: string[]): Promise<unknown> {
  const url = `https://nominatim.openstreetmap.org/lookup?osm_ids=${nominatimLookupIds(osmIds)}&format=json&extratags=1`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "DeTourist/1.0 (feup-les-group7; student-project)",
      Accept: "application/json",
      "Accept-Language": "en",
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    throw new Error(
      `OpenStreetMap answered ${res.status}${res.status === 429 ? " (too many requests: wait a while and try again)" : ""}`
    );
  }

  const data: unknown = await res.json().catch(() => null);
  if (!Array.isArray(data)) {
    throw new Error("OpenStreetMap sent an unexpected answer");
  }
  return data;
}

async function lookupWithRetries(osmIds: string[]): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await lookup(osmIds);
    } catch (err) {
      if (attempt === ATTEMPTS) throw err;
      const reason = err instanceof Error ? err.message : String(err);
      console.log(`    ${reason}; trying again in ${PAUSE_MS / 1000} s`);
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
  }
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");

  if (process.argv.includes("--if-empty")) {
    const filled = await prisma.place.count({
      where: { osmCharge: { not: null } },
    });
    if (filled > 0) {
      console.log(`${filled} places already have a charge: nothing to do.`);
      return;
    }
  }

  const places = await prisma.place.findMany({
    where: { osmId: { not: null } },
    select: { id: true, osmId: true, osmCharge: true },
    orderBy: { osmId: "asc" },
  });
  const osmIds = places.map((place) => place.osmId!);
  const batches = Math.ceil(osmIds.length / BATCH_SIZE);
  console.log(
    `${places.length} places have an OpenStreetMap id: asking OpenStreetMap in ${batches} requests (about ${Math.ceil((batches * PAUSE_MS) / 1000)} s).`
  );

  // 1. Ask for everything first. If anything fails, nothing has been changed.
  const wanted = new Map<string, string | null>();
  for (let i = 0; i < osmIds.length; i += BATCH_SIZE) {
    const answer = await lookupWithRetries(osmIds.slice(i, i + BATCH_SIZE));
    for (const [osmId, charge] of chargesFromNominatimLookup(answer)) {
      wanted.set(osmId, charge);
    }
    console.log(
      `  ${Math.min(i + BATCH_SIZE, osmIds.length)} / ${osmIds.length}`
    );
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }

  // 2. Only the places where the value differs
  const answered = places.filter((place) => wanted.has(place.osmId!));
  const changed = answered.filter(
    (place) => place.osmCharge !== wanted.get(place.osmId!)
  );
  const withCharge = answered.filter((place) => wanted.get(place.osmId!));

  console.log(
    `${answered.length} places were returned, ${places.length - answered.length} were not (left as they are). ` +
      `${withCharge.length} have a charge tag. ${changed.length} need a new value ` +
      `(${answered.length - changed.length} are already right).`
  );

  if (dryRun) {
    console.log("--dry-run: nothing was written.");
    return;
  }

  for (const place of changed) {
    await prisma.place.update({
      where: { id: place.id },
      data: { osmCharge: wanted.get(place.osmId!) ?? null },
    });
  }

  console.log(`Done. ${changed.length} places updated.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
