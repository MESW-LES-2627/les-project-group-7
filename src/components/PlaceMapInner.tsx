"use client";

/**
 * The map itself of PlaceMap: Leaflet needs the browser, so PlaceMap loads this only there.
 */

import { MapContainer, Marker, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { getCategoryIcon } from "./map-pins";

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
    // It does not move: no dragging, no zoom, the scroll of the page goes on past it
    <MapContainer
      center={[latitude, longitude]}
      zoom={16}
      dragging={false}
      zoomControl={false}
      scrollWheelZoom={false}
      doubleClickZoom={false}
      touchZoom={false}
      boxZoom={false}
      keyboard={false}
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
      />
    </MapContainer>
  );
}
