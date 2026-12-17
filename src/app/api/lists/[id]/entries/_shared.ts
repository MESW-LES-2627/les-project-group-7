import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ListEntryRefusalReason } from "@/domain/saved-places/list-entries";
import {
  validateListEntryInput,
  type ListEntryInput,
} from "@/domain/saved-places/list-entry-validation";

export const LIST_ENTRY_SELECT = {
  id: true,
  listId: true,
  placeId: true,
  addedAt: true,
  place: {
    select: {
      id: true,
      name: true,
      category: true,
      address: true,
      latitude: true,
      longitude: true,
      priceLevel: true,
      averageRating: true,
      reviewCount: true,
      city: { select: { id: true, name: true, country: true } },
    },
  },
} as const;

export const LIST_ENTRY_REFUSAL_STATUS: Record<ListEntryRefusalReason, number> =
  {
    NOT_BOOKMARKED: 400,
    ALREADY_IN_LIST: 409,
  };

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export function findOwnedList(
  db: Pick<typeof prisma, "savedList">,
  listId: string,
  userId: string
) {
  return db.savedList.findFirst({
    where: { id: listId, userId },
    select: { id: true },
  });
}

export async function parseListEntryInput(
  request: Request
): Promise<
  { ok: true; value: ListEntryInput } | { ok: false; response: NextResponse }
> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      ),
    };
  }

  const validation = validateListEntryInput(body);
  if (!validation.ok) {
    const firstError =
      Object.values(validation.errors)[0] ?? "Invalid list entry input";
    return {
      ok: false,
      response: NextResponse.json(
        { error: firstError, errors: validation.errors },
        { status: 400 }
      ),
    };
  }

  return { ok: true, value: validation.value };
}

/**
 * Removes an entry from a user-owned list without touching other lists or the place's bookmark.
 */
export async function removeEntryFromList(params: {
  listId: string;
  userId: string;
  whereEntry: Prisma.ListEntryWhereInput;
}): Promise<Response> {
  const { listId, userId, whereEntry } = params;

  const list = await findOwnedList(prisma, listId, userId);
  if (!list) {
    return NextResponse.json({ error: "List not found" }, { status: 404 });
  }

  const deleted = await prisma.listEntry.deleteMany({
    where: {
      listId,
      ...whereEntry,
    },
  });

  if (deleted.count === 0) {
    return NextResponse.json(
      { error: "List entry not found" },
      { status: 404 }
    );
  }

  return new Response(null, { status: 204 });
}
