"use client";

/**
 * A small map of where a place is, for its page (#187): the pin of its type at the middle of a map that
 * does not move, and a link to open the place on OpenStreetMap, for directions or a bigger map.
 */

import dynamic from "next/dynamic";
import { ExternalLink } from "lucide-react";

const PlaceMapInner = dynamic(() => import("./PlaceMapInner"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-slate-100" />,
});

export default function PlaceMap({
  name,
  latitude,
  longitude,
  category,
}: {
  name: string;
  latitude: number;
  longitude: number;
  category: string;
}) {
  const openStreetMap = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;

  return (
    // In its own column of the card (from 1024 px) the map fills it, as tall as the card; elsewhere 192 px
    <figure className="flex h-full max-w-md flex-col lg:max-w-none">
      <div
        role="img"
        aria-label={`Map of ${name}`}
        className="relative z-0 h-48 overflow-hidden rounded-lg ring-1 ring-slate-200 lg:h-auto lg:min-h-48 lg:flex-1"
      >
        <PlaceMapInner
          latitude={latitude}
          longitude={longitude}
          category={category}
        />
      </div>
      <figcaption className="mt-1.5">
        <a
          href={openStreetMap}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
        >
          Open in OpenStreetMap
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}
