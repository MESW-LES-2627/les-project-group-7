import { describe, it, expect, afterAll } from "vitest";
import { PlaceCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { findCatalogPlace, saveDiscoveredPlace } from "@/lib/discovered-places";
import type { DiscoveredPlace } from "@/domain/osm/discovered-place";

// Ids far above the real OpenStreetMap ones of the seed, so the tests never meet a seeded place
function discoveredPlace(
  osmNumber: number,
  cityId = "city-porto"
): DiscoveredPlace {
  return {
    id: `osm-node-${osmNumber}`,
    osmId: `node/${osmNumber}`,
    name: "Café do Teste",
    address: "Rua do Teste 1",
    category: PlaceCategory.RESTAURANT,
    latitude: 41.15,
    longitude: -8.61,
    priceLevel: null,
    osmCharge: null,
    cityId,
  };
}

const OSM_IDS = [
  "node/990000001",
  "node/990000002",
  "node/990000003",
  "node/990000004",
  "node/990000005",
  "node/990000006",
  "node/990000007",
];

describe("places found on the map (ADR-011, #171)", () => {
  afterAll(async () => {
    await prisma.place.deleteMany({ where: { osmId: { in: OSM_IDS } } });
    await prisma.$disconnect();
  });

  it("saves a new place in its city (AC2 of #171)", async () => {
    const saved = await saveDiscoveredPlace(prisma, discoveredPlace(990000001));

    expect(saved).toEqual({ id: "osm-node-990000001", cityId: "city-porto" });
    expect(
      await prisma.place.findUnique({
        where: { id: saved.id },
        select: { source: true, osmPriceLevel: true, priceLevel: true },
      })
    ).toEqual({ source: "LAZY_OSM", osmPriceLevel: null, priceLevel: null });
  });

  it("saves a new place in the city it carries, not always in Porto (AC1 of #171)", async () => {
    const saved = await saveDiscoveredPlace(
      prisma,
      discoveredPlace(990000007, "city-paris")
    );

    expect(saved).toEqual({ id: "osm-node-990000007", cityId: "city-paris" });
  });

  it("keeps what OpenStreetMap says about the price apart from the price of the reviews", async () => {
    const saved = await saveDiscoveredPlace(prisma, {
      ...discoveredPlace(990000004),
      priceLevel: "FREE",
    });

    expect(
      await prisma.place.findUnique({
        where: { id: saved.id },
        select: { osmPriceLevel: true, priceLevel: true },
      })
    ).toEqual({ osmPriceLevel: "FREE", priceLevel: "FREE" });
  });

  it("keeps one place when two people save the same new place at the same moment (AC5 of #171)", async () => {
    const place = discoveredPlace(990000002);

    const [first, second] = await Promise.all([
      prisma.$transaction((tx) => saveDiscoveredPlace(tx, place)),
      prisma.$transaction((tx) => saveDiscoveredPlace(tx, place)),
    ]);

    expect(first).toEqual(second);
    expect(await prisma.place.count({ where: { osmId: place.osmId } })).toBe(1);
  });

  it("returns the place that already has the id when its OpenStreetMap id is another", async () => {
    const place = discoveredPlace(990000005);
    await prisma.place.create({
      data: { ...place, osmId: "node/990000006", cityId: "city-porto" },
    });

    const saved = await prisma.$transaction((tx) =>
      saveDiscoveredPlace(tx, place)
    );

    expect(saved.id).toBe(place.id);
  });

  it("finds a place of the catalog by its OpenStreetMap id, so no second copy is made (AC3 of #171)", async () => {
    await prisma.place.create({
      data: {
        ...discoveredPlace(990000003),
        id: "imported-990000003",
        cityId: "city-porto",
      },
    });

    expect(await findCatalogPlace(prisma, "osm-node-990000003")).toEqual({
      id: "imported-990000003",
      cityId: "city-porto",
    });
    expect(await findCatalogPlace(prisma, "imported-990000003")).toEqual({
      id: "imported-990000003",
      cityId: "city-porto",
    });
    expect(await findCatalogPlace(prisma, "osm-node-1")).toBeNull();
  });
});
