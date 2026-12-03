import { describe, it, expect } from "vitest";
import {
  areaOfCity,
  CITY_AREAS,
  cityContaining,
  cityNamesText,
} from "./city-areas";
import { isInsideArea } from "./osm";

describe("areaOfCity", () => {
  it("gives the area of each city of the MVP", () => {
    expect(areaOfCity("city-porto")?.name).toBe("Porto");
    expect(areaOfCity("city-paris")?.name).toBe("Paris");
    expect(areaOfCity("city-berlim")?.name).toBe("Berlin");
  });

  it("gives null for a city that has none, and for names of the object itself", () => {
    expect(areaOfCity("city-nowhere")).toBeNull();
    expect(areaOfCity("")).toBeNull();
    expect(areaOfCity("toString")).toBeNull();
    expect(areaOfCity("__proto__")).toBeNull();
  });

  it("has the centre of each city inside its own area and not inside another's", () => {
    const centres = {
      "city-porto": [41.1579, -8.6291],
      "city-paris": [48.8566, 2.3522],
      "city-berlim": [52.52, 13.405],
    } as const;

    for (const [id, [lat, lon]] of Object.entries(centres)) {
      for (const [other, area] of Object.entries(CITY_AREAS)) {
        expect(isInsideArea(area, lat, lon)).toBe(other === id);
      }
    }
  });
});

describe("cityContaining", () => {
  it("gives the city whose area holds the position, with its area", () => {
    expect(cityContaining(41.1579, -8.6291)?.cityId).toBe("city-porto");
    expect(cityContaining(48.8566, 2.3522)?.cityId).toBe("city-paris");
    expect(cityContaining(52.52, 13.405)).toEqual({
      cityId: "city-berlim",
      area: CITY_AREAS["city-berlim"],
    });
  });

  it("counts the border of an area as inside", () => {
    const porto = CITY_AREAS["city-porto"];
    expect(cityContaining(porto.minLat, porto.minLon)?.cityId).toBe(
      "city-porto"
    );
    expect(cityContaining(porto.maxLat, porto.maxLon)?.cityId).toBe(
      "city-porto"
    );
  });

  it("gives null outside the three cities, also just past a border", () => {
    expect(cityContaining(38.7223, -9.1393)).toBeNull(); // Lisbon
    expect(cityContaining(41.2401, -8.6291)).toBeNull(); // just north of Porto's area
    expect(cityContaining(0, 0)).toBeNull();
  });
});

describe("cityNamesText", () => {
  it("names the three cities of the MVP in one sentence", () => {
    expect(cityNamesText()).toBe("Porto, Paris and Berlin");
  });
});
