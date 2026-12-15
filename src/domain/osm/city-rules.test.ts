import { describe, it, expect } from "vitest";
import { CITY_AREAS } from "./city-areas";
import { cityByArea, cityOfTrip } from "./city-rules";

const PORTO = CITY_AREAS["city-porto"];
const PARIS = CITY_AREAS["city-paris"];

describe("cityOfTrip: the rule of the stops route (US-E4-01)", () => {
  it("names the city of the trip when the position is inside its area", () => {
    expect(cityOfTrip("city-porto")(41.1469, -8.6148)).toEqual({
      ok: true,
      cityId: "city-porto",
      cityName: "Porto",
    });
  });

  it("accepts a position on the border of the area", () => {
    expect(cityOfTrip("city-porto")(PORTO.minLat, PORTO.maxLon).ok).toBe(true);
  });

  it("refuses a position of another city, so a trip never holds a place of another city (AC6)", () => {
    const answer = cityOfTrip("city-porto")(48.854, 2.3325);

    expect(answer).toEqual({
      ok: false,
      error: "This place is outside Porto, the city of the trip",
    });
  });

  it("refuses a position just outside the area", () => {
    expect(cityOfTrip("city-porto")(PORTO.maxLat + 0.001, -8.61).ok).toBe(
      false
    );
  });

  it("refuses every place when the city has no area", () => {
    expect(cityOfTrip("city-lisbon")(38.7223, -9.1393)).toEqual({
      ok: false,
      error: "Places found on the map cannot be added to a trip in this city",
    });
  });
});

describe("cityByArea: the rule of reviews (#197, US-S19-01)", () => {
  it("names the city whose area holds the position, not always Porto", () => {
    expect(cityByArea(48.854, 2.3325)).toEqual({
      ok: true,
      cityId: "city-paris",
      cityName: "Paris",
    });
    expect(cityByArea(PORTO.minLat, PORTO.minLon)).toMatchObject({
      cityId: "city-porto",
    });
    expect(cityByArea(PARIS.maxLat, PARIS.maxLon)).toMatchObject({
      cityId: "city-paris",
    });
  });

  it("refuses a position outside the three cities and names them", () => {
    expect(cityByArea(38.7223, -9.1393)).toEqual({
      ok: false,
      error: "For now only places in Porto, Paris and Berlin can be reviewed",
    });
  });
});
