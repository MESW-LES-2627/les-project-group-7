/**
 * The name of the file of an export (US-S16-01, #101): the name of the trip with only a to z, digits
 * and dashes, so it is safe in a header and on every file system. A name with nothing left is "itinerary".
 */
export function exportFileName(tripName: string): string {
  const name = tripName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return name === "" ? "itinerary" : name;
}
