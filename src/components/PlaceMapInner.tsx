"use client";

/**
 * The map itself of PlaceMap: Leaflet needs the browser, so PlaceMap loads this only there.
 */

import { MapContainer, Marker, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { getCategoryIcon } from "./map-pins";

/** Opens on the street of the place. */
const START_ZOOM = 16;
/** As far out as it goes: about the whole city on this small map. */
const CITY_ZOOM = 12;
const CLOSEST_ZOOM = 18;

export default function PlaceMapInner({
  latitude,
  longitude,
  category,
}: {
  latitude: number;
  longitude: number;
  category: string;
}) {
  return (
    // It zooms but does not move: the pin stays in the centre, from the street out to the city (#187).
    // The buttons, a double-click, a pinch and the + and - keys zoom around the centre; no dragging, the
    // arrow keys do not pan, and the mouse wheel is off so the scroll of the page goes on past it
    <MapContainer
      center={[latitude, longitude]}
      zoom={START_ZOOM}
      minZoom={CITY_ZOOM}
      maxZoom={CLOSEST_ZOOM}
      dragging={false}
      zoomControl={true}
      scrollWheelZoom={false}
      doubleClickZoom="center"
      touchZoom="center"
      boxZoom={false}
      keyboard={true}
      keyboardPanDelta={0}
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Marker
        position={[latitude, longitude]}
        icon={getCategoryIcon(category)}
        interactive={false}
        // A picture only: with the keyboard option Leaflet makes it a button with no name and a tab stop
        keyboard={false}
      />
    </MapContainer>
  );
}
