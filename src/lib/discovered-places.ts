import type { Prisma } from "@prisma/client";
import type { DiscoveredPlace } from "@/domain/osm/discovered-place";
import { osmIdFromDiscoveredPlaceId, osmPriceLevelOf } from "@/domain/osm/osm";

/**
 * The one place where a place found on the map is looked up and saved (ADR-011, #171). The reviews
 * route and the stops route both use it, each inside its own transaction, and each passes the city:
 * the city whose area holds the place for a review, the city of the trip for a stop.
 */

const PLACE_REF = { id: true, cityId: true } as const;

export interface CatalogPlaceRef {
  id: string;
  cityId: string;
}

/**
 * The place of the catalog with this id or, for a place of the map (`osm-node-123`), the place
 * imported with the same OpenStreetMap id, so a place is never saved twice. `null` when it is new.
 */
export async function findCatalogPlace(
  db: Prisma.TransactionClient,
  placeId: string
): Promise<CatalogPlaceRef | null> {
  const byId = await db.place.findUnique({
    where: { id: placeId },
    select: PLACE_REF,
  });
  if (byId !== null) return byId;

  const osmId = osmIdFromDiscoveredPlaceId(placeId);

  return osmId === null
    ? null
    : db.place.findUnique({ where: { osmId }, select: PLACE_REF });
}

/**
 * Saves a place found on the map in a city and returns it. Two requests that save the same new place
 * at the same moment both get the one place: the insert skips a duplicate and the place is then read,
 * because a plain insert that failed would abort the transaction of the caller.
 */
export async function saveDiscoveredPlace(
  db: Prisma.TransactionClient,
  place: DiscoveredPlace,
  cityId: string
): Promise<CatalogPlaceRef> {
  await db.place.createMany({
    data: [
      {
        ...place,
        // What OpenStreetMap says about the price (FREE or nothing): reviews never change it
        osmPriceLevel: osmPriceLevelOf(place.priceLevel),
        cityId,
        source: "LAZY_OSM",
      },
    ],
    skipDuplicates: true,
  });

  // The insert either saved this place or skipped one with the same OpenStreetMap id, so it is there.
  // It throws only if a place with this id but another OpenStreetMap id appeared since the caller
  // looked (ids are made from OpenStreetMap ids, so in practice never): the transaction is undone.
  return db.place.findUniqueOrThrow({
    where: { osmId: place.osmId },
    select: PLACE_REF,
  });
}
