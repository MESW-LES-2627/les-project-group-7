# Deployment

Group 7 · MESW LES 2026-27

How the app gets from the repository to the two sites teachers can open.

| | Dev | Prod |
|---|---|---|
| Branch | `dev` | `main` |
| App | Vercel project `les-group7-dev` | Vercel project `les-group7` |
| Address | `les-group7-dev.vercel.app` | `les-group7.vercel.app` |
| Database | Neon project `les-g7-dev` | Neon project `les-g7-prod` |
| When | every push to `dev` | the day before each review (see the [Definition of Done](definition-of-done.md)) |

Both free plans are enough for a class project: Vercel Hobby (non-commercial use) and
Neon Free (no card, 1 GB per project). The repository was private in the course
organisation, and Vercel's free plan cannot connect to private organisation repositories. It is public now (checked on 3 Dec 2026),
but the deploy still goes through GitHub Actions and the Vercel command line tool, so nothing else changed.
So a GitHub Action ([deploy.yml](../.github/workflows/deploy.yml)) builds the app and uploads
the result with the Vercel command line tool. Vercel never connects to the repository.

Docker (and the dev container, once it exists) are only for working locally. Deployment does not use them.

## One-time setup

Status: the dev path was tested on 21 Oct 2026, first with a hello-world app (both sites opened with no login) and then with the real skeleton, including the Prisma migration step on the dev database. The `main` path (prod) ran on 22 Oct 2026: migrations applied, deploy succeeded, site answers. Since then every iteration was released this way, the last one on 18 Dec 2026, and commits written by teammates deploy too (see "Known problems" below).

### 1. Neon (two databases)

1. Create an account at neon.com (sign in with GitHub, no card).
2. Create two projects: `les-g7-dev` and `les-g7-prod`. Choose a region in Europe.
3. In each project open **Connect**. You need two strings:
   - the **pooled** one (the host contains `-pooler`). This is `DATABASE_URL` for the app.
   - the **direct** one (pooling switched off). Used only to apply migrations.

### 2. Vercel (two projects)

1. Create an account at vercel.com (sign in with GitHub, Hobby plan).
2. Create two projects without connecting a Git repository, by running `vercel link`
   twice in the app folder (in a throwaway `node:22` container, so nothing is installed):
   `les-group7` for prod and `les-group7-dev` for dev. Both are deployed to their own
   *production* environment, which gives each a fixed public address. (The first design
   used one project and a preview address, but `vercel alias set` failed with
   "User not found" on a personal account.)
3. In each project, **Settings, Environment Variables**, add `DATABASE_URL` (the
   pooled string) for the Production environment: the prod string in `les-group7`,
   the dev string in `les-group7-dev`. Authentication (ADR-009) also needs, in the same place,
   `BETTER_AUTH_SECRET` (a random value of at least 32 characters, different in
   each project, for example from `openssl rand -base64 32`) and `BETTER_AUTH_URL` (the address
   of that site: `https://les-group7.vercel.app` and `https://les-group7-dev.vercel.app`). Both
   were created on 31 Oct 2026. Never commit or print these values.
4. Write down the `orgId` (the same for both) and the two `projectId`s from `.vercel/project.json`.
5. Create an access token on vercel.com/account/tokens. **Scope: choose the team, then "All Projects".** A token limited to one project cannot see the other project, and gives confusing errors ("Project not found", "User not found"). Set an expiry after the final release.

### 3. GitHub (repository settings, Secrets and variables, Actions)

Secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID_DEV`,
`VERCEL_PROJECT_ID_PROD`, `DEV_DIRECT_URL`, `PROD_DIRECT_URL` (the two direct Neon strings).

Never paste these values in chat or commit them.

### 4. First test (do this before real code exists)

1. Make a hello-world Next.js app with Prisma and one tiny table, in a branch.
2. Merge it into `dev` and watch the Action. Check the dev site opens and reads the database.
3. Merge `dev` into `main`. Check the prod site.
4. Fix `deploy.yml` if anything fails. The migration step is skipped until `prisma/schema.prisma` exists.

## Every iteration

1. Before merging `dev` into `main`, back up the prod database. Neon Free keeps only
   6 hours of history (the project setting is at its maximum), so a backup you made
   yourself is the only way back after more than 6 hours.
   - Save a dump outside the repository. The `pg_dump` version must be at least the
     server version (18), so use the Postgres 18 image, with the direct connection string
     in an environment variable (never typed into a command that is saved or shared):
     `docker run --rm -e URL="$PROD_DIRECT_URL" postgres:18 sh -c 'pg_dump "$URL"' > ~/backups/prod-YYYY-MM-DD.sql`
     Never commit a dump, because it holds user data.
2. Merge, watch the Action, and run the demo scenario on prod.

The Action applies the pending migrations and then runs `backfill:osm-charge --if-empty`, which fills the ticket
prices of a database that has none. That step never fails the deploy, so open its log after the first release that
carries it, and if OpenStreetMap did not answer, run the Action again or run the command by hand.

**Release of Iteration 4 (18 Dec 2026).** It took four migrations to prod: the OpenStreetMap `charge` column, the unique
list name per user (it renames the lists that have a repeated name), the helpful votes and the duration of a stop.
Prod has the 14 migrations, and the ticket price backfill found 46 places that already had a charge.

## Test a migration on a copy of the dev database

A migration that fails on `dev` stops the deploy for the whole team, and one that fails on prod
is worse. Neon branches are copy-on-write copies, so testing on one is free and safe. Do it for
every migration that changes or fills existing tables.

1. In the Neon console, project `les-g7-dev`, create a branch from `dev` (for example `test-<topic>`).
   The free plan allows 10 branches per project.
2. **Reset the password of the branch's role first.** A branch inherits the password of its parent,
   so showing its connection string would show the real dev credential.
3. With the migration in your working tree, run `DATABASE_URL=<direct string of the branch>
   npx prisma migrate deploy` (the workflow also uses the direct string), then look at the data.
4. Start the app with `DATABASE_URL=<pooled string of the branch>` (what Vercel uses) and run your
   checks.
5. Delete the branch.

Done on 31 Oct 2026 for the Better Auth migration (ADR-009).

### A migration that deletes data: one review per user and place (US-C1-01, #37)

`20261105190000_unique_review_per_user_and_place` adds a unique index on the user and the place of a
review. The index cannot be created while a database holds two reviews of one user on one place, and the
old demo seed wrote such reviews (dev and prod were seeded with it). So the migration first deletes them,
keeping the oldest review of each user and place, and recalculates the stored average rating and review
count of the places it touched. It does not touch their price level. The next review or the seed does.
On a database without repeated reviews it changes nothing.

It runs on prod when `dev` is merged into `main`, before the seed of prod, so it deletes data there and
needs the team's agreement. Check before how many reviews it would delete:

```sql
SELECT count(*) AS repeated_pairs, coalesce(sum(n - 1), 0) AS reviews_to_delete
FROM (SELECT count(*) AS n FROM "Review" GROUP BY "userId", "placeId" HAVING count(*) > 1) d;
```

Tested on 5 Nov 2026 on a copy of the old local database (117 reviews, 7 repeated pairs: 106 reviews
left, the oldest of each pair kept, the 2 places recalculated, nothing else changed, a second run does
nothing) and on a copy of dev with the demo data (no repeated reviews, nothing changed).

Tested the same day on a Neon branch of dev, with the direct string as the workflow uses it. Dev has no
repeated reviews, so 15 were added to the branch (12 pairs, 9 places) to test the deletion: 93 reviews
became 78, the oldest of each pair stayed, the 9 places have the right count and average, no other place
or price level changed, the index is the one of the schema, and a second `migrate deploy` does nothing.
The app on the pooled string of the branch then answered 409 to a second review of a user on a place, and
two requests at once saved only one. On dev itself there are 0 repeated reviews, so the migration deletes nothing
there.

Tested the same day on a Neon branch of prod (a copy, prod itself was not touched), applying all the
migrations that prod does not have yet (trip day hours, Better Auth, the drop of `passwordHash` and this one)
with the direct string, as the deploy will do. Prod holds 535 places, 7 cities, 2 demo users and 95 reviews,
with 20 repeated pairs. The migration deleted 49 reviews (95 became 46, all written by the two demo users),
left no repeated pair, every place has the right count and average, and users, places, cities and visits
are unchanged. The 2 demo users got their `name` and `displayUsername` from Better Auth, but have no
`Account` (0 accounts), so nobody can log in on prod until the seed has been run. A second
`migrate deploy` does nothing.

## One-off data cleanups

The seed and the import only add and update. They never delete, and they leave the price level
of a place with reviews alone. When the rules change, the rows that are already in a database
keep their old values until someone fixes them with a statement like the ones below. Run them by
hand with the direct connection string, on dev first and on prod only with the team's agreement,
and test them on a copy first (see the section above).

**Guessed price levels and fake opening hours (US-B1-01, #17).** The old import gave every place a
price level guessed from its category and the same opening hours (`Mo-Su 09:00-19:00`). Now a
place is `FREE` only if OpenStreetMap says `fee=no`, and its hours are the ones OpenStreetMap has.
Run this first, and then `npm run seed`, which sets `FREE` and the real hours again from the
snapshot of Porto. Places with reviews keep their price level, which comes from the reviews.

```sql
BEGIN;
UPDATE "Place" SET "priceLevel" = NULL
WHERE source = 'IMPORTED' AND NOT EXISTS (SELECT 1 FROM "Review" r WHERE r."placeId" = "Place".id);
UPDATE "Place" SET "openingHours" = NULL WHERE "openingHours" = 'Mo-Su 09:00-19:00';
COMMIT;
```

Check before and after: `SELECT coalesce("priceLevel", 'unknown'), count(*) FROM "Place" GROUP BY 1;`

Status: run on dev on 5 Nov 2026, followed by the seed (625 places, 20 demo users), and on prod with the release of
Iteration 1 (6 Nov 2026).

**Hand-written places of the prototype seed (US-B2-01, #20).** The old seed created 18 places by
hand: 10 in Porto (ids `porto/...`) and 8 in Paris and Berlin (invented OpenStreetMap ids), with 78
reviews. They are replaced by the real OpenStreetMap places from the snapshots, which now carry the
sample reviews, and three of them were duplicates of imported places (São Bento, Bolhão, Jardim do
Morro). This removes them and their reviews, visits and saved places (all their reviews were written
by demo users on dev). Run it before `npm run seed`, which then writes the sample reviews, including
the "Meh" review, on the real places. Check first that nobody else reviewed them:
`SELECT count(*) FROM "Review" r JOIN "Place" p ON p.id = r."placeId" WHERE p."osmId" IN (...) AND r."userId" NOT LIKE 'demo-user-%';`

```sql
BEGIN;
DELETE FROM "Place" WHERE "osmId" IN (
  'porto/serralves', 'porto/cafe-santiago', 'porto/ponte-dom-luis', 'porto/sao-bento',
  'porto/mercado-bolhao', 'porto/livraria-lello', 'porto/torre-clerigos', 'porto/cafe-majestic',
  'porto/jardim-morro', 'porto/catraio-beer',
  'node/45299496', 'node/45299497', 'node/45299498', 'node/45299500',
  'node/65299496', 'node/65299497', 'node/65299498', 'node/65299499'
);
COMMIT;
```

Check before and after: `SELECT c.name, count(p.id) FROM "City" c LEFT JOIN "Place" p ON p."cityId" = c.id GROUP BY c.name;`

Status: tried on a copy of dev on 5 Nov 2026, then run on dev and on prod with the release of Iteration 1 (6 Nov 2026).

**Old Porto places that are not in the snapshot (US-B2-01, #20).** Porto used to be imported from a box
four times as big and with another set of queries, so the database holds old imported places that the
snapshot of today does not have (84 on dev), some outside the zone from Perafita to Vilar do Paraíso, and
the seed never deletes them. This removes the old imported Porto places that are not in
`prisma/data/porto-places.json`, unless a review, a visit, a saved place, a list entry or a trip stop
points at them. Run it from the root of the repository, after the cleanup above and before the seed. With
`COMMIT=1` it deletes; without it everything is rolled back and only the numbers are printed (on a copy of dev before the
seed: 84 to delete and 533 Porto places left).

```bash
# usage: [COMMIT=1] bash prune-porto.sh psql "$DATABASE_URL"
MODE=${COMMIT:+COMMIT}; MODE=${MODE:-ROLLBACK}
{
  echo 'BEGIN;'
  echo 'CREATE TEMP TABLE keep (osm_id text);'
  echo 'COPY keep FROM STDIN;'
  node -e 'for (const p of require("./prisma/data/porto-places.json")) console.log(p.osmId)'
  echo '\.'
  cat <<'SQL'
SELECT count(*) AS to_delete FROM "Place" p
WHERE p."cityId" = 'city-porto' AND p.source = 'IMPORTED' AND p."osmId" NOT IN (SELECT osm_id FROM keep)
  AND NOT EXISTS (SELECT 1 FROM "Review" x WHERE x."placeId" = p.id)
  AND NOT EXISTS (SELECT 1 FROM "Visit" x WHERE x."placeId" = p.id)
  AND NOT EXISTS (SELECT 1 FROM "SavedPlace" x WHERE x."placeId" = p.id)
  AND NOT EXISTS (SELECT 1 FROM "ListEntry" x WHERE x."placeId" = p.id)
  AND NOT EXISTS (SELECT 1 FROM "ItineraryStop" x WHERE x."placeId" = p.id);
DELETE FROM "Place" p
WHERE p."cityId" = 'city-porto' AND p.source = 'IMPORTED' AND p."osmId" NOT IN (SELECT osm_id FROM keep)
  AND NOT EXISTS (SELECT 1 FROM "Review" x WHERE x."placeId" = p.id)
  AND NOT EXISTS (SELECT 1 FROM "Visit" x WHERE x."placeId" = p.id)
  AND NOT EXISTS (SELECT 1 FROM "SavedPlace" x WHERE x."placeId" = p.id)
  AND NOT EXISTS (SELECT 1 FROM "ListEntry" x WHERE x."placeId" = p.id)
  AND NOT EXISTS (SELECT 1 FROM "ItineraryStop" x WHERE x."placeId" = p.id);
SELECT count(*) AS porto_places_after FROM "Place" WHERE "cityId" = 'city-porto';
SQL
  echo "$MODE;"
} | "$@" -tA
```

Status: tried on a copy of dev on 5 Nov 2026, after the cleanup above and the seed (2,896 places, 6,549 reviews
and 30 demo users afterwards; every city has 30% of its places reviewed), then run on dev and on prod with the
release of Iteration 1 (6 Nov 2026).

**Lisbon, Madrid, Rome and London (US-B2-01, #21).** The prototype seed created these four cities
with four landmarks each. The MVP cities are Porto, Paris and Berlin, so the seed no longer creates
them. This removes the cities and their 16 places; the reviews, visits, saved places and itinerary
stops of those places go with them. It stops with an error if a trip uses one of the cities.

```sql
BEGIN;
DELETE FROM "Place" WHERE "cityId" IN ('city-lisboa', 'city-madrid', 'city-roma', 'city-londres');
DELETE FROM "City" WHERE id IN ('city-lisboa', 'city-madrid', 'city-roma', 'city-londres');
COMMIT;
```

Check before and after: `SELECT c.name, count(p.id) FROM "City" c LEFT JOIN "Place" p ON p."cityId" = c.id GROUP BY c.name;`

Status: run on dev on 5 Nov 2026, and on prod with the release of Iteration 1 (6 Nov 2026).

## CI on pull requests

[ci.yml](../.github/workflows/ci.yml) runs on every pull request into `dev` or `main`, in two jobs:

| Job | Steps |
|---|---|
| Lint, Types, Tests & Build | `format:check`, `tsc --noEmit`, `lint`, `knip`, `test:coverage`, `build` |
| Integration Tests (PostgreSQL) | a temporary `postgres:16-alpine` service, `prisma migrate deploy`, `seed`, `test:integration` |

`test:coverage` fails when coverage drops below the thresholds in `vitest.config.ts`. Raise them when
coverage goes up.
Each run also writes the coverage totals in its job summary and uploads the `coverage/` report (open
`index.html`) as an artifact for 14 days.

`deploy.yml` deploys after the merge; `ci.yml` only checks, it never deploys and uses no Vercel or
database secret.

What the repository needs (a repository admin sets these, without the values in this file):

- **Rulesets for `dev` and `main`**: see [Branch rules](#branch-rules) below.

### Branch rules

Four rulesets in [.github/rulesets](../.github/rulesets): `dev.json`, `dev-protect.json`, `main.json` and `main-checks.json`.

- `dev` and `main` need a pull request with 1 approving review. A new push removes the approval.
- Both jobs above must pass on `dev` and on `main`.
- Force pushes and deleting the branch are blocked on both, for everyone. This is in its own ruleset on each branch (`dev-protect.json`, and `main-checks.json` with the checks), because a bypass skips every rule of its ruleset.

The Maintain role, which only the Product Owner holds, can skip the approval, and on `dev` also the checks, so a direct push of planning or docs is possible there: always on `dev`, only through a pull request on `main`. It cannot skip the checks on `main`. See the [Definition of Done](definition-of-done.md).

`GalaxyXYZ888` (Write role) is on the bypass list of `dev` too, as a single user, always, so the Definition of Done documentation can be changed with a direct push. GitHub cannot limit a bypass to some files, and it skips the approval and the checks of that ruleset, so using it only for the Definition of Done is an agreement of the team and not a rule of the repository. `dev-protect.json` has no bypass, so force pushes and deleting `dev` stay blocked for everyone.

If the checks cannot run before a release (GitHub Actions blocked, or a broken service), an admin disables `main-checks.json` for the merge and turns it on again after.

A repository admin imports them: Settings, Rules, Rulesets, New ruleset, Import a ruleset, then pick one file. Repeat for each file. The files use `actor_id: 2` for Maintain, taken from the GitHub Terraform provider docs, not from GitHub's own REST docs. After the import, check it: `gh api repos/MESW-LES-2627/les-project-group-7/rulesets/<id> --jq .bypass_actors` for `dev` and `main`, or open each one and read the bypass list. It must show the Maintain role. If it is a different one, pick Maintain in the list. On `dev` it must also show the user `GalaxyXYZ888` (the file has the id of that account, `83467159`).

Until an admin imports them, nothing blocks a merge or a push to these branches.

### Run the checks on your computer

`bash scripts/ci-local.sh` runs the same steps as `ci.yml`: format, types, lint, knip, tests with
coverage and build, then the integration tests against a PostgreSQL in a temporary Docker container
(a free port, removed at the end). Use `static` or `integration` to run one job. It takes about 2 minutes.

### If GitHub's runners are unavailable

`runs-on` in `ci.yml` reads the repository variable `CI_RUNNER`. It is not set, so the jobs run on
`ubuntu-latest`. If GitHub Actions stops starting jobs again (it did in November 2026, when the
organisation's billing was blocked), an admin can set `CI_RUNNER` to `["self-hosted","les7"]` and
register a runner with the label `les7` on a computer of the group (Settings, Actions, Runners);
deleting the variable goes back to GitHub's runners. A self-hosted runner runs the code of every
pull request on that computer, so read a pull request before letting its checks run there.

## Known problems and rules

- **Migrations are incremental.** Never edit or squash a migration that was already applied
  to dev or prod. `prisma migrate deploy` then fails on the other database (this broke the
  prod deploy once, with "type Role already exists"). A schema change is always a new migration.
- **Prisma binary target.** `prisma/schema.prisma` lists `native` and `rhel-openssl-3.0.x`.
  Vercel Functions run on a different system than the CI runner, and without the second
  target every page that reads the database fails with "could not locate the Query Engine".
- **Hobby plan and commit authors.** Vercel Hobby only deploys commits authored by the
  account owner and blocks the others. The workflow hides `.git` while it uploads so that
  the upload has no author. It works for the teammates' commits too: in December the merges
  of pull requests written and merged by other members deployed to `dev` and `main`. If a
  deploy is ever blocked for this reason, the options are to let the owner deploy or to move
  to a paid plan.
- **Logs.** Vercel Hobby keeps runtime logs for 1 hour only. The failed GitHub Action runs
  are the longer history, and they show which commit each deploy came from.

## Things to know

- Neon suspends the database after 5 minutes without use. The first request after
  that is slower. Open the app a minute before a demo.
- Free limits: Vercel Hobby, 100 deployments per day and 1M function calls per month;
  Neon Free, 100 compute-hours per month per project. Exceeding them pauses the feature.
- The place import script (OpenStreetMap) runs from a developer machine against the
  database, not inside Vercel.
- Both Vercel projects belong to one person's account. If that person leaves, create
  new projects and update the Vercel secrets.
