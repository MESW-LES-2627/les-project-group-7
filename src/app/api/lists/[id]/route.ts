import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import {
  DUPLICATE_LIST_NAME_ERROR,
  isRecordNotFoundError,
  isUniqueConstraintError,
  LIST_SELECT,
  parseListInput,
} from "../_shared";

/**
 * PATCH /api/lists/[id]
 *
 * Renames a custom bookmark list belonging to the authenticated user (US-D2-01, #47).
 * Returns 404 for both missing lists and lists owned by another user.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await params;

    const parsed = await parseListInput(request);
    if (!parsed.ok) return parsed.response;

    const { name } = parsed.value;
    const userId = guard.user.id;

    const existing = await prisma.savedList.findFirst({
      where: { id, userId },
      select: LIST_SELECT,
    });

    if (!existing) {
      return NextResponse.json({ error: "List not found" }, { status: 404 });
    }

    if (existing.name === name) {
      return NextResponse.json(existing);
    }

    const duplicate = await prisma.savedList.findFirst({
      where: { userId, name, NOT: { id } },
      select: { id: true },
    });

    if (duplicate) {
      return NextResponse.json(
        { error: DUPLICATE_LIST_NAME_ERROR },
        { status: 409 }
      );
    }

    const updated = await prisma.savedList.update({
      where: { id, userId },
      data: { name },
      select: LIST_SELECT,
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (isRecordNotFoundError(error)) {
      return NextResponse.json({ error: "List not found" }, { status: 404 });
    }

    if (isUniqueConstraintError(error)) {
      return NextResponse.json(
        { error: DUPLICATE_LIST_NAME_ERROR },
        { status: 409 }
      );
    }

    console.error("Failed to rename list:", error);

    return NextResponse.json(
      { error: "Failed to rename list" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/lists/[id]
 *
 * Deletes a custom bookmark list belonging to the authenticated user (US-D2-01, #47).
 * List entries cascade-delete in the schema; SavedPlace bookmarks are untouched.
 * Returns 404 for both missing lists and lists owned by another user.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await params;

    const result = await prisma.savedList.deleteMany({
      where: { id, userId: guard.user.id },
    });

    if (result.count === 0) {
      return NextResponse.json({ error: "List not found" }, { status: 404 });
    }

    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Failed to delete list:", error);

    return NextResponse.json(
      { error: "Failed to delete list" },
      { status: 500 }
    );
  }
}
