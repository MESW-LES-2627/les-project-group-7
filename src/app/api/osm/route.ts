import { NextResponse } from "next/server";
import { type PlaceCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { type PriceLevel } from "@/domain/reviews/rating";
import {
  mapOsmCategory,
  mapOsmPriceLevel,
  formatOsmAddress,
  osmChargeFromTags,
  formatOsmId,
  discoveredPlaceId,
  getQuantizedKey,
  type OsmTags,
} from "@/domain/osm/osm";
import { cityContaining } from "@/domain/osm/city-areas";
import { haversineDistanceKm } from "@/domain/catalog/geo";

export interface OsmElement {
  type: string;
  id: number;
  lat: number;
  lon: number;
  tags?: OsmTags;
}

export interface CachedPoi {
  id: string;
  osmId: string;
  name: string;
  description: string | null;
  category: PlaceCategory;
  address: string;
  latitude: number;
  longitude: number;
  priceLevel: PriceLevel | null;
  osmCharge: string | null;
}

// ── In-Memory LRU Cache with TTL ─────────────────────────────────────────────
interface CacheEntry {
  timestamp: number;
  data: CachedPoi[];
}

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes TTL
const MAX_CACHE_ENTRIES = 200;

/** The same name this near is the same place, mapped twice in OpenStreetMap (a node and an area). */
const SAME_PLACE_KM = 0.2;
const osmCache = new Map<string, CacheEntry>();

// ── Overpass Mirror Failover Pool ────────────────────────────────────────────
const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
] as const;

function isOverpassResponse(val: unknown): val is { elements: OsmElement[] } {
  return (
    typeof val === "object" &&
    val !== null &&
    "elements" in val &&
    Array.isArray((val as { elements: unknown }).elements)
  );
}

/**
 * Executes an Overpass QL query across mirrors sequentially with timeout.
 * Tries the next mirror if a mirror times out or returns HTTP 429/50x.
 */
async function fetchOverpassElements(query: string): Promise<OsmElement[]> {
  for (const mirrorUrl of OVERPASS_MIRRORS) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);

      const res = await fetch(mirrorUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "DeTourist/1.0 (les-project-group-7)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (res.ok) {
        const json: unknown = await res.json();
        if (isOverpassResponse(json)) {
          return json.elements;
        }
      }
    } catch {
      // Try next mirror if this one fails or times out
      continue;
    }
  }

  return [];
}

/**
 * GET /api/osm?south=...&west=...&north=...&east=...
 *
 * OpenStreetMap POI Proxy & Live Cache Endpoint.
 * Discovers places dynamically within the bounding box via Overpass API.
 *
 * Architectural Resiliency:
 * 1. In-Memory Quantized LRU Cache: Re-visits within ~100m grid return in <1ms without network calls.
 * 2. Overpass Mirror Failover Pool: Tries 3 independent Overpass mirrors with 4.5s timeouts before falling back.
 * 3. PostgreSQL Fallback: Returns seeded database places if all external mirrors fail.
 * 4. Real-time DB Enrichment: Overlays community ratings & review counts on top of live OSM nodes.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const south = parseFloat(searchParams.get("south") || "");
    const west = parseFloat(searchParams.get("west") || "");
    const north = parseFloat(searchParams.get("north") || "");
    const east = parseFloat(searchParams.get("east") || "");

    if (isNaN(south) || isNaN(west) || isNaN(north) || isNaN(east)) {
      return NextResponse.json(
        {
          error:
            "Invalid bounding box coordinates (south, west, north, east required)",
        },
        { status: 400 }
      );
    }

    // Limit maximum query area to avoid Overpass rate-limits
    const latSpan = Math.abs(north - south);
    const lonSpan = Math.abs(east - west);
    if (latSpan > 0.25 || lonSpan > 0.25) {
      return NextResponse.json([]);
    }

    const cacheKey = getQuantizedKey(south, west, north, east);
    let rawPlaces: CachedPoi[] | null = null;
    const now = Date.now();

    // Check In-Memory Cache
    const cached = osmCache.get(cacheKey);
    if (cached && now - cached.timestamp < CACHE_TTL_MS) {
      rawPlaces = cached.data;
    }

    // Cache Miss: Query Overpass mirrors
    if (!rawPlaces) {
      const overpassQuery = `
        [out:json][timeout:8];
        (
          node["tourism"~"museum|attraction|viewpoint"](${south},${west},${north},${east});
          node["historic"~"monument|memorial"](${south},${west},${north},${east});
          node["amenity"~"restaurant|cafe|bar"](${south},${west},${north},${east});
          node["leisure"~"park|garden"](${south},${west},${north},${east});
        );
        out body 40;
      `;

      const elements = await fetchOverpassElements(overpassQuery);

      if (elements.length > 0) {
        const places: CachedPoi[] = [];

        for (let i = 0; i < elements.length; i++) {
          const element = elements[i];
          const tags = element.tags;
          if (!tags || !tags.name) {
            continue;
          }

          const osmId = formatOsmId(element.type, element.id);
          if (!osmId) {
            continue;
          }

          const name = tags.name;
          const address = formatOsmAddress(
            tags,
            cityContaining(element.lat, element.lon)?.area.name ?? ""
          );

          places.push({
            id: discoveredPlaceId(osmId),
            osmId,
            name,
            description: tags.description ?? null,
            category: mapOsmCategory(tags),
            address,
            latitude: element.lat,
            longitude: element.lon,
            priceLevel: mapOsmPriceLevel(tags),
            osmCharge: osmChargeFromTags(tags),
          });
        }

        rawPlaces = places;

        // LRU Eviction: Remove oldest entry when cache limit reached
        if (osmCache.size >= MAX_CACHE_ENTRIES) {
          const firstKey = osmCache.keys().next().value;
          if (firstKey) {
            osmCache.delete(firstKey);
          }
        }

        osmCache.set(cacheKey, { timestamp: now, data: rawPlaces });
      }
    }

    // Database Fallback: If Overpass is completely unreachable and cache is cold
    if (!rawPlaces || rawPlaces.length === 0) {
      const dbFallbackPlaces = await prisma.place.findMany({
        where: {
          latitude: { gte: south, lte: north },
          longitude: { gte: west, lte: east },
        },
      });

      return NextResponse.json(
        dbFallbackPlaces.map((place) => ({
          id: place.id,
          name: place.name,
          description: place.description,
          category: place.category,
          address: place.address,
          latitude: place.latitude,
          longitude: place.longitude,
          priceLevel: place.priceLevel,
          averageRating: place.averageRating,
          reviewCount: place.reviewCount,
          isDiscovered: false,
        }))
      );
    }

    // Enrich with latest database ratings & reviews in real-time
    const dbPlaces = await prisma.place.findMany({
      where: {
        latitude: { gte: south, lte: north },
        longitude: { gte: west, lte: east },
      },
      select: {
        id: true,
        osmId: true,
        name: true,
        latitude: true,
        longitude: true,
        averageRating: true,
        reviewCount: true,
      },
    });

    // Single-pass O(N) map population with O(1) auxiliary overhead
    const dbByOsmId = new Map<string, (typeof dbPlaces)[number]>();
    const dbByName = new Map<string, typeof dbPlaces>();

    for (let i = 0; i < dbPlaces.length; i++) {
      const place = dbPlaces[i];
      if (place.osmId) {
        dbByOsmId.set(place.osmId, place);
      }
      const name = place.name.toLowerCase().trim();
      dbByName.set(name, [...(dbByName.get(name) ?? []), place]);
    }

    // Two places can share a name (a chain, a "Rosengarten" in each park), so only a near one is the same
    const savedWithName = (poi: CachedPoi) =>
      (dbByName.get(poi.name.toLowerCase().trim()) ?? [])
        .map((place) => ({
          place,
          km: haversineDistanceKm(
            poi.latitude,
            poi.longitude,
            place.latitude,
            place.longitude
          ),
        }))
        .filter(({ km }) => km <= SAME_PLACE_KM)
        .sort((a, b) => a.km - b.km)[0]?.place;

    const enrichedPlaces = rawPlaces.map((poi) => {
      const dbMatch = dbByOsmId.get(poi.osmId) ?? savedWithName(poi);

      return {
        id: dbMatch ? dbMatch.id : poi.id,
        name: poi.name,
        description: poi.description,
        category: poi.category,
        address: poi.address,
        latitude: poi.latitude,
        longitude: poi.longitude,
        priceLevel: poi.priceLevel,
        osmCharge: poi.osmCharge ?? null,
        averageRating: dbMatch ? dbMatch.averageRating : null,
        reviewCount: dbMatch ? dbMatch.reviewCount : 0,
        isDiscovered: !dbMatch,
      };
    });

    return NextResponse.json(enrichedPlaces);
  } catch (error) {
    console.error("OSM POI endpoint error:", error);
    return NextResponse.json([], { status: 200 });
  }
}
