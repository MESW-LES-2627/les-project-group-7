import L from "leaflet";

/**
 * The pins of the maps, one colour per type of place: the home map, the planner and the small map of a
 * place page (#187).
 */

const CATEGORY_COLORS: Record<string, string> = {
  MONUMENT: "#4f46e5", // Indigo
  MUSEUM: "#7c3aed", // Purple
  RESTAURANT: "#059669", // Emerald
  CAFE: "#d97706", // Amber
  BAR: "#db2777", // Pink
  PARK: "#16a34a", // Green
  OTHER: "#475569", // Slate
};

const ICON_CACHE = new Map<string, L.DivIcon>();
// The pins of the stops of the selected day, one icon for each category and number
const NUMBERED_ICON_CACHE = new Map<string, L.DivIcon>();

export function getCategoryIcon(category: string): L.DivIcon {
  const cached = ICON_CACHE.get(category);
  if (cached) {
    return cached;
  }

  const color = CATEGORY_COLORS[category] || CATEGORY_COLORS.OTHER;

  const icon = L.divIcon({
    className: "custom-map-pin",
    iconSize: [28, 38],
    iconAnchor: [14, 38],
    popupAnchor: [0, -34],
    html: `
      <div style="position: relative; width: 28px; height: 38px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
        <svg viewBox="0 0 28 38" width="28" height="38" fill="${color}" xmlns="http://www.w3.org/2000/svg">
          <path d="M14 0C6.268 0 0 6.268 0 14c0 9.8 14 24 14 24s14-14.2 14-24c0-7.732-6.268-14-14-14z"/>
          <circle cx="14" cy="14" r="5.5" fill="#ffffff"/>
        </svg>
      </div>
    `,
  });

  ICON_CACHE.set(category, icon);

  return icon;
}

/** The pin of a stop of the selected day: the pin of its category with the order of the stop in the day. */
export function getNumberedIcon(category: string, order: number): L.DivIcon {
  const key = `${category}:${order}`;
  const cached = NUMBERED_ICON_CACHE.get(key);
  if (cached) {
    return cached;
  }

  const color = CATEGORY_COLORS[category] || CATEGORY_COLORS.OTHER;

  // The svg gets z-index: auto: Leaflet's css gives svg a z-index of 200, which would hide the number
  const icon = L.divIcon({
    className: "custom-map-pin",
    iconSize: [28, 38],
    iconAnchor: [14, 38],
    popupAnchor: [0, -34],
    html: `
      <div style="position: relative; width: 28px; height: 38px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
        <svg viewBox="0 0 28 38" width="28" height="38" fill="${color}" style="z-index: auto" xmlns="http://www.w3.org/2000/svg">
          <path d="M14 0C6.268 0 0 6.268 0 14c0 9.8 14 24 14 24s14-14.2 14-24c0-7.732-6.268-14-14-14z"/>
          <circle cx="14" cy="14" r="9" fill="#ffffff"/>
        </svg>
        <span aria-hidden="true" style="position: absolute; top: 5px; left: 0; width: 28px; text-align: center; font: 700 ${order < 10 ? 12 : 10}px/18px sans-serif; color: ${color};">${order}</span>
      </div>
    `,
  });

  NUMBERED_ICON_CACHE.set(key, icon);

  return icon;
}
