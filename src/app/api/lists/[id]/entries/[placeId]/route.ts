import { NextResponse } from "next/server";
import { requireUser } from "@/lib/guard";
import { removeEntryFromList } from "../_shared";

type Context = { params: Promise<{ id: string; placeId: string }> };

/**
 * DELETE /api/lists/[id]/entries/[placeId]
 *
 * Removes an entry (matched by `placeId` or entry `id`) from a custom list owned by the
 * authenticated user (US-D2-02, #50, AC2). Other lists and the place's bookmark remain intact.
 */
export async function DELETE(request: Request, { params }: Context) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  try {
    const { id: listId, placeId } = await params;
    const targetId = placeId.trim();

    if (!targetId) {
      return NextResponse.json(
        {
          error: "placeId is required",
          errors: { placeId: "placeId is required" },
        },
        { status: 400 }
      );
    }

    return await removeEntryFromList({
      listId,
      userId: guard.user.id,
      whereEntry: {
        OR: [{ placeId: targetId }, { id: targetId }],
      },
    });
  } catch (error) {
    console.error("Failed to remove place from list:", error);

    return NextResponse.json(
      { error: "Failed to remove place from list" },
      { status: 500 }
    );
  }
}
