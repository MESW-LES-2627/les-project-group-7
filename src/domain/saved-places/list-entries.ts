/**
 * Pure business rules for custom bookmark list entries and bookmark cascade (US-D2-02, #50).
 *
 * - A list entry exists only for a bookmarked place (wishlist alone is not enough).
 * - A place appears at most once per list, and can belong to several lists independently.
 * - Removing a place from one list keeps it in other lists and in bookmarks.
 * - Removing a bookmark cascades to remove that place from all of the user's lists.
 */

export type ListEntryRefusalReason = "NOT_BOOKMARKED" | "ALREADY_IN_LIST";

export const LIST_ENTRY_ERRORS: Record<ListEntryRefusalReason, string> = {
  NOT_BOOKMARKED: "Bookmark this place before adding it to a list",
  ALREADY_IN_LIST: "Place is already in this list",
};

export type AddListEntryDecision =
  { ok: true } | { ok: false; reason: ListEntryRefusalReason; error: string };

export interface ListEntryRecord {
  listId: string;
  placeId: string;
}

/**
 * Checks whether a place can be added to a custom list.
 * Refuses when the place is not bookmarked by the user or is already in that list.
 */
export function decideAddListEntry(params: {
  placeId: string;
  isBookmarked: boolean;
  existingPlaceIds: readonly string[];
}): AddListEntryDecision {
  if (!params.isBookmarked) {
    return {
      ok: false,
      reason: "NOT_BOOKMARKED",
      error: LIST_ENTRY_ERRORS.NOT_BOOKMARKED,
    };
  }

  if (params.existingPlaceIds.includes(params.placeId)) {
    return {
      ok: false,
      reason: "ALREADY_IN_LIST",
      error: LIST_ENTRY_ERRORS.ALREADY_IN_LIST,
    };
  }

  return { ok: true };
}

/**
 * Removes a place from one list while leaving entries in all other lists untouched (AC2).
 */
export function removePlaceFromList<T extends ListEntryRecord>(
  entries: readonly T[],
  listId: string,
  placeId: string
): T[] {
  return entries.filter(
    (entry) => !(entry.listId === listId && entry.placeId === placeId)
  );
}

/**
 * Removes a place from every list owned by the user when its bookmark is removed (AC3).
 * Entries in lists not owned by the user and entries for other places remain intact.
 */
export function cascadeBookmarkRemoval<T extends ListEntryRecord>(
  entries: readonly T[],
  userListIds: ReadonlySet<string> | readonly string[],
  placeId: string
): T[] {
  const owned = userListIds instanceof Set ? userListIds : new Set(userListIds);

  return entries.filter(
    (entry) => !(entry.placeId === placeId && owned.has(entry.listId))
  );
}
