import { areaOfCity, cityContaining, cityNamesText } from "./city-areas";
import { isInsideArea } from "./osm";

/**
 * The city rules of ADR-011: the part that differs between the callers that save a place found on the
 * map (Strategy). A rule is a function from a position to the city the place goes to, or a refusal.
 * `parseDiscoveredPlace` asks the rule it is given, so a caller changes how the city is chosen by
 * passing another rule, and neither `parseDiscoveredPlace` nor `saveDiscoveredPlace` has to change.
 */

export type CityRuleResult =
  { ok: true; cityId: string; cityName: string } | { ok: false; error: string };

export type CityRule = (latitude: number, longitude: number) => CityRuleResult;

/**
 * The rule of the stops route (US-E4-01): the place goes to the city of the trip, if its position is
 * inside the area of that city, so a trip never holds a place of another city.
 */
export function cityOfTrip(cityId: string): CityRule {
  return (latitude, longitude) => {
    const area = areaOfCity(cityId);
    if (area === null) {
      return {
        ok: false,
        error: "Places found on the map cannot be added to a trip in this city",
      };
    }
    if (!isInsideArea(area, latitude, longitude)) {
      return {
        ok: false,
        error: `This place is outside ${area.name}, the city of the trip`,
      };
    }

    return { ok: true, cityId, cityName: area.name };
  };
}

/**
 * The rule of the reviews route (#197): the place goes to the city whose area holds it, and a place
 * outside the cities of the MVP is refused. It is also the rule of S19 (US-S19-01 AC2): `nearestCity` was
 * dropped on 14 Dec 2026, because the nearest city would save a place of Lisbon in Porto.
 */
export const cityByArea: CityRule = (latitude, longitude) => {
  const city = cityContaining(latitude, longitude);
  if (city === null) {
    return {
      ok: false,
      error: `For now only places in ${cityNamesText()} can be reviewed`,
    };
  }

  return { ok: true, cityId: city.cityId, cityName: city.area.name };
};
