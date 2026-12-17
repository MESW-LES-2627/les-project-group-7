import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import {
  DUPLICATE_LIST_NAME_ERROR,
  isUniqueConstraintError,
  LIST_SELECT,
  parseListInput,
} from "./_shared";

/**
 * GET /api/lists
 *
 * Returns the authenticated user's custom bookmark lists (US-D2-01, #47).
 */
export async function GET(request: Request) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  try {
    const lists = await prisma.savedList.findMany({
      where: { userId: guard.user.id },
      select: LIST_SELECT,
      orderBy: [{ createdAt: "asc" }, { name: "asc" }],
    });

    return NextResponse.json(lists);
  } catch (error) {
    console.error("Failed to fetch lists:", error);

    return NextResponse.json(
      { error: "Failed to fetch lists" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/lists
 *
 * Creates a named custom bookmark list for the authenticated user (US-D2-01, #47).
 * List names are trimmed and must be unique per user.
 */
export async function POST(request: Request) {
  const guard = await requireUser(request);
  if (!guard.ok) return guard.response;

  try {
    const parsed = await parseListInput(request);
    if (!parsed.ok) return parsed.response;

    const { name } = parsed.value;
    const userId = guard.user.id;

    const existing = await prisma.savedList.findFirst({
      where: { userId, name },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json(
        { error: DUPLICATE_LIST_NAME_ERROR },
        { status: 409 }
      );
    }

    const created = await prisma.savedList.create({
      data: { userId, name },
      select: LIST_SELECT,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json(
        { error: DUPLICATE_LIST_NAME_ERROR },
        { status: 409 }
      );
    }

    console.error("Failed to create list:", error);

    return NextResponse.json(
      { error: "Failed to create list" },
      { status: 500 }
    );
  }
}
