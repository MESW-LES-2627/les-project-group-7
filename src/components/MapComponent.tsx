"use client";

/**
 * Interactive Leaflet Map Component with Viewport Culling & Grid Clustering.
 *
 * Features:
 * - Viewport Culling: Only places within map bounds + 15% margin are computed.
 * - Distance Grid Clustering: Nearby spots cluster into numbered badges when zoomed out.
 * - Click-to-Zoom: Clicking a cluster smoothly flies in and expands the spots.
 * - Memoized SVG pins & Canvas rendering (preferCanvas).
 */

import { memo, useCallback, useEffect, useRef, useState, useMemo } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { Button } from "@/components/ui/button";
import { Star } from "lucide-react";
import { getCategoryConfig } from "@/domain/catalog/categories";
import { clusterKeeping } from "@/domain/catalog/clustering";
import {
  filterPlacesByBounds,
  type GeoBoundingBox,
} from "@/domain/catalog/geo";
import MapClusterMarker from "./MapClusterMarker";
import SavePlaceButtons from "./SavePlaceButtons";
import PriceText from "@/components/PriceText";
import TicketPrice from "@/components/TicketPrice";
import { parseCharge } from "@/domain/osm/osm";
import { cn } from "@/lib/utils";
import { getCategoryIcon, getNumberedIcon } from "./map-pins";
import MapResizeController from "./MapResizeController";
import MapWheelZoomToggle from "./MapWheelZoomToggle";
import { opensNow, type OpenPinRequest } from "@/lib/open-pin";

export interface MapPlace {
  id: string;
  name: string;
  category: string;
  priceLevel: string | null;
  /** The OpenStreetMap charge tag: the popup shows it as the ticket price (US-S11-01). */
  osmCharge?: string | null;
  rating: number | null;
  latitude: number;
  longitude: number;
  isDiscovered?: boolean;
  /** The order of the stop in the selected day: the pin shows it. */
  number?: number;
}

// A button in the popup of every pin, for a page that plans with the map (the label says where the place goes).
export interface MapAddAction {
  label: string;
  disabled?: boolean;
  onAdd: (placeId: string) => void;
}

export type BoundingBox = GeoBoundingBox;

function MapEventHandler({
  onMapMove,
  onBoundsChange,
  onZoomChange,
  onViewChange,
}: {
  onMapMove?: (bounds: BoundingBox) => void;
  onViewChange?: (center: [number, number], zoom: number) => void;
  onBoundsChange?: (bounds: BoundingBox) => void;
  onZoomChange?: (zoom: number) => void;
}) {
  const map = useMapEvents({
    moveend: () => {
      const bounds = map.getBounds();

      const bbox: BoundingBox = {
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
      };

      onBoundsChange?.(bbox);
      onZoomChange?.(map.getZoom());
      onMapMove?.(bbox);
      const center = map.getCenter();
      onViewChange?.([center.lat, center.lng], map.getZoom());
    },

    zoomend: () => {
      onZoomChange?.(map.getZoom());
    },
  });

  useEffect(() => {
    const bounds = map.getBounds();

    const bbox: BoundingBox = {
      south: bounds.getSouth(),
      west: bounds.getWest(),
      north: bounds.getNorth(),
      east: bounds.getEast(),
    };

    onBoundsChange?.(bbox);
    onZoomChange?.(map.getZoom());
    onMapMove?.(bbox);

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

// A chosen place is seen up close; a chosen city is seen whole.
const PLACE_ZOOM = 16;
const CITY_ZOOM = 13;

function MapFlyController({
  targetCenter,
  zoom,
}: {
  targetCenter?: [number, number] | null;
  zoom: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (targetCenter) {
      map.flyTo(targetCenter, zoom, { duration: 0.8 });
    }
  }, [targetCenter, zoom, map]);

  return null;
}

// Passes on a request to open a pin once the map has stopped moving to it, so the popup does not fight
// the fly and the pin exists (it may be in a cluster until the zoom ends) (#187).
function OpenPinController({
  request,
  onReady,
}: {
  request?: OpenPinRequest | null;
  onReady: (request: OpenPinRequest | null) => void;
}) {
  const map = useMap();

  useEffect(() => {
    // A new request drops the one before at once, so its pin does not open again during the new fly
    onReady(null);
    if (!request) return;
    // The popup open before closes first: kept open, it pans the map back to itself and stops the fly
    map.closePopup();
    let done = false;
    const ready = () => {
      if (done) return;
      done = true;
      onReady(request);
    };
    map.once("moveend", ready);
    // When the map is already there, it does not move: open after the time of a fly
    const fallback = setTimeout(ready, 1000);
    return () => {
      done = true;
      map.off("moveend", ready);
      clearTimeout(fallback);
    };
  }, [request, map, onReady]);

  return null;
}

// Shows all the points at once, like the three cities for "All cities" on the home page (#187).
function MapFitController({ points }: { points?: [number, number][] | null }) {
  const map = useMap();

  useEffect(() => {
    if (points && points.length > 0) {
      map.flyToBounds(points, { padding: [40, 40], duration: 0.8 });
    }
  }, [points, map]);

  return null;
}

// memo: when a Popup re-renders, it runs its auto-pan again.
// The pan fires moveend, moveend re-renders the map,
// and opening a pin near the edge can otherwise loop forever.
const PlacePin = memo(function PlacePin({
  place,
  onSelectPlace,
  addAction,
  compact = false,
  openRequest,
  onOpened,
  onClosed,
}: {
  place: MapPlace;
  onSelectPlace?: (placeId: string) => void;
  addAction?: MapAddAction;
  /** A smaller, see-through popup (the home map, #187). */
  compact?: boolean;
  /** The request to open this pin's popup (the Map button of the ranking, #187). */
  openRequest?: OpenPinRequest | null;
  /** Told when this pin's popup opens, so the map keeps it out of the clusters (#187). */
  onOpened?: (placeId: string) => void;
  /** Told when this pin's popup closes, so the map lets it go back into the clusters (#187). */
  onClosed?: (placeId: string) => void;
}) {
  const hasTicketPrice = parseCharge(place.osmCharge) !== null;
  const markerRef = useRef<L.Marker | null>(null);
  const events = useMemo(
    () => ({
      popupopen: () => onOpened?.(place.id),
      popupclose: () => onClosed?.(place.id),
    }),
    [onOpened, onClosed, place.id]
  );

  // Opens the popup when this place was asked for, also when the pin only appears after the zoom
  useEffect(() => {
    if (opensNow(openRequest, place.id, Date.now())) {
      markerRef.current?.openPopup();
    }
  }, [openRequest, place.id]);

  return (
    <Marker
      ref={markerRef}
      eventHandlers={events}
      position={[place.latitude, place.longitude]}
      icon={
        place.number
          ? getNumberedIcon(place.category, place.number)
          : getCategoryIcon(place.category)
      }
      // The pin is a keyboard button: the title is its name for a screen reader
      title={place.name}
    >
      <Popup
        maxWidth={300}
        // Compact (the home map): less margin inside and a see-through background, so it covers less of the
        // map (#187)
        className={compact ? "compact-popup" : undefined}
      >
        <div
          className={cn("min-w-[190px] p-1", compact && "min-w-[180px] p-0")}
        >
          {place.isDiscovered && (
            <span className="mb-1 inline-block rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
              OSM Discovered
            </span>
          )}

          <h4 className="break-words text-sm font-bold leading-tight text-slate-900">
            {place.name}
          </h4>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600">
              <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
              {place.rating ? place.rating.toFixed(1) : "—"}
            </span>

            {!hasTicketPrice && (
              <>
                <span>•</span>

                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">
                  <PriceText level={place.priceLevel} />
                </span>
              </>
            )}

            <span>•</span>

            <span className="text-slate-500">
              {getCategoryConfig(place.category).label}
            </span>
          </div>

          <TicketPrice charge={place.osmCharge} className="mt-1.5 text-xs" />

          {addAction && (
            <Button
              size="sm"
              onClick={() => addAction.onAdd(place.id)}
              disabled={addAction.disabled}
              className="mt-2.5 h-7 w-full gap-1 text-xs"
            >
              {addAction.label}
            </Button>
          )}

          <SavePlaceButtons
            place={{
              id: place.id,
              name: place.name,
              category: place.category,
              priceLevel: place.priceLevel,
              averageRating: place.rating,
              isDiscovered: place.isDiscovered,
            }}
            className="mt-2"
          />

          {onSelectPlace && (
            <Button
              size="sm"
              onClick={() => onSelectPlace(place.id)}
              className="mt-2.5 h-7 w-full gap-1 text-xs"
            >
              <Star className="h-3 w-3 fill-white" />

              {place.isDiscovered
                ? "Be first to rate"
                : "See details and reviews"}
            </Button>
          )}
        </div>
      </Popup>
    </Marker>
  );
});

export default function MapComponent({
  places = [],
  center = [41.147, -8.615],
  zoom = 14,
  selectedCenter,
  selectedCityCenter,
  onSelectPlace,
  onMapMove,
  addAction,
  heightClassName = "h-[440px]",
  fitPoints,
  onViewChange,
  compactPopups = false,
  openPin,
  keepOpenedPin = false,
}: {
  places?: MapPlace[];
  center?: [number, number];
  zoom?: number;
  selectedCenter?: [number, number] | null;
  selectedCityCenter?: [number, number] | null;
  onSelectPlace?: (placeId: string) => void;
  onMapMove?: (bounds: BoundingBox) => void;
  addAction?: MapAddAction;
  /** Tailwind height classes of the map; MapWrapper gives `h-full` inside a box of the right height. */
  heightClassName?: string;
  /** A new list makes the map show all these points at once. */
  fitPoints?: [number, number][] | null;
  /** The centre and the zoom after each move, so a page can open the map there again. */
  onViewChange?: (center: [number, number], zoom: number) => void;
  /** Smaller, see-through popups (the home map, #187). */
  compactPopups?: boolean;
  /** A place whose pin opens its popup once the map has moved to it (#187). */
  openPin?: OpenPinRequest | null;
  /**
   * The pin whose popup is open stays a pin when zooming out, out of the clusters, until the popup is
   * closed (the home map, #187).
   */
  keepOpenedPin?: boolean;
}) {
  // The last pin whose popup opened, kept out of the clusters when keepOpenedPin is on (#187)
  const [keptPinId, setKeptPinId] = useState<string | null>(null);
  // Closing its popup (the x, a click on the map) lets the pin go back into the clusters; opening another
  // pin closes this popup first, then keeps the new one
  const releasePin = useCallback(
    (placeId: string) =>
      setKeptPinId((kept) => (kept === placeId ? null : kept)),
    []
  );
  // The request passed to the pins only once the map has arrived (#187)
  const [readyPin, setReadyPin] = useState<OpenPinRequest | null>(null);

  const [mounted, setMounted] = useState(false);

  const [currentBounds, setCurrentBounds] = useState<BoundingBox | null>(null);

  const [currentZoom, setCurrentZoom] = useState<number>(zoom);

  useEffect(() => {
    setMounted(true);
  }, []);

  // 1. Viewport Culling:
  // Only process places inside the visible map bounds + 15% margin.
  const visiblePlaces = useMemo(() => {
    if (!currentBounds) {
      return [];
    }

    return filterPlacesByBounds(places, currentBounds);
  }, [places, currentBounds]);

  // 2. Spatial Grid Clustering:
  // Group nearby visible places into numbered badges when zoomed out.
  // The last pin opened is never put in a cluster (#187).
  const { singlePins, clusters } = useMemo(() => {
    return clusterKeeping(
      visiblePlaces,
      places,
      currentZoom,
      keepOpenedPin ? keptPinId : null
    );
  }, [visiblePlaces, places, currentZoom, keepOpenedPin, keptPinId]);

  if (!mounted) {
    return (
      <div
        className={`flex ${heightClassName} w-full items-center justify-center rounded-2xl bg-slate-100 text-slate-400`}
      >
        Loading map...
      </div>
    );
  }

  return (
    <div
      className={`relative z-0 ${heightClassName} w-full overflow-hidden rounded-2xl shadow-sm ring-1 ring-slate-200`}
    >
      {/* Leaflet 1.9 can finish an animated zoom after the map has been removed. */}
      <MapContainer
        center={center}
        zoom={zoom}
        zoomAnimation={false}
        // The wheel zooms only after the button of MapWheelZoomToggle: the page scrolls over the map
        scrollWheelZoom={false}
        preferCanvas={true}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Viewport Bounds & Zoom Tracker */}
        <MapEventHandler
          onMapMove={onMapMove}
          onViewChange={onViewChange}
          onBoundsChange={setCurrentBounds}
          onZoomChange={setCurrentZoom}
        />

        {/* The pane can change size: Leaflet has to measure the box again */}
        <MapResizeController />
        <MapWheelZoomToggle />

        {/* Smooth Fly-To Controllers */}
        <MapFlyController targetCenter={selectedCenter} zoom={PLACE_ZOOM} />
        <MapFitController points={fitPoints} />
        <OpenPinController request={openPin} onReady={setReadyPin} />

        <MapFlyController targetCenter={selectedCityCenter} zoom={CITY_ZOOM} />

        {/* Render Clustered Badges */}
        {clusters.map((cluster) => (
          <MapClusterMarker key={cluster.id} cluster={cluster} />
        ))}

        {/* Render Single Spot Pins */}
        {singlePins.map((place) => (
          <PlacePin
            key={place.id}
            place={place}
            onSelectPlace={onSelectPlace}
            addAction={addAction}
            compact={compactPopups}
            // Only the pin asked for gets the request, so the other pins do not render again; and only the
            // current request, never one left from a click before
            openRequest={
              readyPin === openPin && readyPin?.placeId === place.id
                ? readyPin
                : null
            }
            onOpened={keepOpenedPin ? setKeptPinId : undefined}
            onClosed={keepOpenedPin ? releasePin : undefined}
          />
        ))}
      </MapContainer>
    </div>
  );
}
