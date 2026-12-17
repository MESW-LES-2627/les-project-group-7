import { PlaceCategory } from "@prisma/client";
import { isPriceLevel, type PriceLevel } from "../reviews/rating";
import { cleanOsmCharge, osmIdFromDiscoveredPlaceId } from "./osm";
import type { CityRule } from "./city-rules";

/**
 * A place found on the map or in the search that is not in the catalog yet (US-E4-01, #60). Its id is
 * `osm-node-123`, made from its OpenStreetMap id, and it is saved in the catalog the first time it is
 * added to a trip, as a place of the trip's city, or reviewed, as a place of the city it is in.
 *
 * The data comes from the browser, so it is checked here: the id has to be an OpenStreetMap id, the
 * name and the position have to be real, and the city rule it is given (ADR-011) has to accept the
 * position. The rule of the stops route refuses a place outside the trip's city, so a trip never holds
 * a place of another city (AC6).
 */

export const PLACE_NAME_MAX_LENGTH = 200;
export const PLACE_ADDRESS_MAX_LENGTH = 300;

export interface DiscoveredPlace {
  id: string;
  osmId: string;
  name: string;
  address: string;
  category: PlaceCategory;
  latitude: number;
  longitude: number;
  priceLevel: PriceLevel | null;
  /** The text of the OpenStreetMap `charge` tag, if the map gave one (US-S11-01, #202). */
  osmCharge: string | null;
  /** The city the rule chose for the place: the city it is saved in. */
  cityId: string;
}

export type DiscoveredPlaceResult =
  | { ok: true; value: DiscoveredPlace }
  | {
      ok: false;
      /** NO_DATA: nothing to save the place from. INVALID: wrong data. OTHER_CITY: the city rule refused the position. */
      reason: "NO_DATA" | "INVALID" | "OTHER_CITY";
      error: string;
    };

function isCategory(value: unknown): value is PlaceCategory {
  return typeof value === "string" && Object.hasOwn(PlaceCategory, value);
}

function isCoordinate(value: unknown, limit: number): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= limit
  );
}

/**
 * Checks a place found on the map before it is saved.
 *
 * @param placeId the id the map gave it, like `osm-node-123`
 * @param raw the place as the browser sends it: `name`, `latitude`, `longitude` and, if known,
 * `address`, `category`, `priceLevel` and `osmCharge`
 * @param cityRule chooses the city of the place from its position, or refuses it (the trip's city for a
 * stop, the city whose area holds the place for a review)
 */
export function parseDiscoveredPlace(
  placeId: string,
  raw: unknown,
  cityRule: CityRule
): DiscoveredPlaceResult {
  const osmId = osmIdFromDiscoveredPlaceId(placeId);
  if (osmId === null) {
    return { ok: false, reason: "NO_DATA", error: "This place does not exist" };
  }

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      reason: "NO_DATA",
      error:
        "This place is not in the catalog yet: send its data (name and position) to add it",
    };
  }

  const place = raw as Record<string, unknown>;

  const name = typeof place.name === "string" ? place.name.trim() : "";
  if (name === "" || name.length > PLACE_NAME_MAX_LENGTH) {
    return {
      ok: false,
      reason: "INVALID",
      error: `The place needs a name of 1 to ${PLACE_NAME_MAX_LENGTH} characters`,
    };
  }

  const { latitude, longitude } = place;
  if (!isCoordinate(latitude, 90) || !isCoordinate(longitude, 180)) {
    return {
      ok: false,
      reason: "INVALID",
      error: "The place needs a real position (latitude and longitude)",
    };
  }

  const city = cityRule(latitude, longitude);
  if (!city.ok) {
    return { ok: false, reason: "OTHER_CITY", error: city.error };
  }

  const address =
    typeof place.address === "string" && place.address.trim() !== ""
      ? place.address.trim().slice(0, PLACE_ADDRESS_MAX_LENGTH)
      : city.cityName;

  return {
    ok: true,
    value: {
      id: placeId,
      osmId,
      name,
      address,
      category: isCategory(place.category)
        ? place.category
        : PlaceCategory.OTHER,
      latitude,
      longitude,
      priceLevel: isPriceLevel(place.priceLevel) ? place.priceLevel : null,
      osmCharge: cleanOsmCharge(place.osmCharge),
      cityId: city.cityId,
    },
  };
}
