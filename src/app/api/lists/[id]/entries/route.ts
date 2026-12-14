import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import {
  decideAddListEntry,
  LIST_ENTRY_ERRORS,
} from "@/domain/saved-places/list-entries";
import {
  findOwnedList,
  isUniqueConstraintError,
  LIST_ENTRY_REFUSAL_STATUS,
  LIST_ENTRY_SELECT,
  parseListEntryInput,
  removeEntryFromList,
} from "./_shared";

type Context = { params: Promise<{ id: string }> };

/**
 * GET /api/lists/[id]/entries
 *
 * Returns the places in a custom list owned by the authenticated user (US-D2-02, #50),
 * ordered newest first. Returns 404 when the list does not exist or belongs to another user.
 */
export async function GET(request: Request, { params }: Context) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  try {
    const { id: listId } = await params;

    const list = await findOwnedList(prisma, listId, guard.user.id);
    if (!list) {
      return NextResponse.json({ error: "List not found" }, { status: 404 });
    }

    const entries = await prisma.listEntry.findMany({
      where: { listId },
      select: LIST_ENTRY_SELECT,
      orderBy: [{ addedAt: "desc" }, { id: "asc" }],
    });

    return NextResponse.json(entries);
  } catch (error) {
    console.error("Failed to fetch list entries:", error);

    return NextResponse.json(
      { error: "Failed to fetch list entries" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/lists/[id]/entries
 *
 * Adds a bookmarked place to a custom list owned by the authenticated user (US-D2-02, #50).
 *
 * - 201 with the created list entry and its place summary.
 * - 400 when the input is invalid or the place is not bookmarked (`NOT_BOOKMARKED`, AC4).
 * - 404 when the list does not exist / belongs to another user, or the place does not exist.
 * - 409 when the place is already in this list (`ALREADY_IN_LIST`).
 */
export async function POST(request: Request, { params }: Context) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  try {
    const { id: listId } = await params;

    const parsed = await parseListEntryInput(request);
    if (!parsed.ok) return parsed.response;

    const { placeId } = parsed.value;
    const userId = guard.user.id;

    const result = await prisma.$transaction(async (tx) => {
      const list = await findOwnedList(tx, listId, userId);
      if (!list) {
        return { kind: "list-not-found" } as const;
      }

      const place = await tx.place.findUnique({
        where: { id: placeId },
        select: { id: true },
      });
      if (!place) {
        return { kind: "place-not-found" } as const;
      }

      // Lock the user's bookmark row FOR SHARE so a concurrent bookmark removal waits before
      // cascading, preventing an entry from outliving its bookmark.
      if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
        await tx.$queryRaw`SELECT "id" FROM "SavedPlace" WHERE "userId" = ${userId} AND "placeId" = ${placeId} AND "type" = 'BOOKMARK' FOR SHARE`;
      }

      const bookmark = await tx.savedPlace.findUnique({
        where: {
          userId_placeId_type: {
            userId,
            placeId,
            type: "BOOKMARK",
          },
        },
        select: { id: true },
      });

      const existing = await tx.listEntry.findUnique({
        where: {
          listId_placeId: {
            listId,
            placeId,
          },
        },
        select: { placeId: true },
      });

      const decision = decideAddListEntry({
        placeId,
        isBookmarked: bookmark !== null,
        existingPlaceIds: existing ? [existing.placeId] : [],
      });

      if (!decision.ok) {
        return { kind: "refused", failure: decision } as const;
      }

      const entry = await tx.listEntry.create({
        data: { listId, placeId },
        select: LIST_ENTRY_SELECT,
      });

      return { kind: "created", entry } as const;
    });

    switch (result.kind) {
      case "list-not-found":
        return NextResponse.json({ error: "List not found" }, { status: 404 });
      case "place-not-found":
        return NextResponse.json({ error: "Place not found" }, { status: 404 });
      case "refused":
        return NextResponse.json(
          { error: result.failure.error, reason: result.failure.reason },
          { status: LIST_ENTRY_REFUSAL_STATUS[result.failure.reason] }
        );
      case "created":
        return NextResponse.json(result.entry, { status: 201 });
    }
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json(
        {
          error: LIST_ENTRY_ERRORS.ALREADY_IN_LIST,
          reason: "ALREADY_IN_LIST",
        },
        { status: 409 }
      );
    }

    console.error("Failed to add place to list:", error);

    return NextResponse.json(
      { error: "Failed to add place to list" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/lists/[id]/entries
 *
 * Removes a place (by `placeId` in the JSON body) from a custom list owned by the
 * authenticated user (US-D2-02, #50, AC2). Other lists and the place's bookmark remain intact.
 */
export async function DELETE(request: Request, { params }: Context) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  try {
    const { id: listId } = await params;

    const parsed = await parseListEntryInput(request);
    if (!parsed.ok) return parsed.response;

    return await removeEntryFromList({
      listId,
      userId: guard.user.id,
      whereEntry: { placeId: parsed.value.placeId },
    });
  } catch (error) {
    console.error("Failed to remove place from list:", error);

    return NextResponse.json(
      { error: "Failed to remove place from list" },
      { status: 500 }
    );
  }
}
