import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import {
  validateSavedListInput,
  type SavedListInput,
} from "@/domain/saved-places/saved-list-validation";

export const DUPLICATE_LIST_NAME_ERROR =
  "You already have a list with this name";

export const LIST_SELECT = {
  id: true,
  name: true,
  createdAt: true,
} as const;

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export function isRecordNotFoundError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  );
}

export async function parseListInput(
  request: Request
): Promise<
  { ok: true; value: SavedListInput } | { ok: false; response: NextResponse }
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

  const validation = validateSavedListInput(body);
  if (!validation.ok) {
    const firstError =
      Object.values(validation.errors)[0] ?? "Invalid list input";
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
