-- One list name per user (US-D2-01, #47).
-- A user who already has two lists with one name keeps the oldest as it is; the others get
-- the start of their id after the name, so the index below can be built.
UPDATE "SavedList" SET "name" = "name" || ' (' || substr("id", 1, 8) || ')'
WHERE "id" IN (
  SELECT "id" FROM (
    SELECT "id", row_number() OVER (PARTITION BY "userId", "name" ORDER BY "createdAt", "id") AS "n"
    FROM "SavedList"
  ) AS "ranked" WHERE "n" > 1
);

-- CreateIndex
CREATE UNIQUE INDEX "SavedList_userId_name_key" ON "SavedList"("userId", "name");
