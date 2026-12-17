# Place Reviews & Trip Planning

> Group 7 · MESW LES / DOO 2026-27 · FEUP

[![CI](https://github.com/MESW-LES-2627/les-project-group-7/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/MESW-LES-2627/les-project-group-7/actions/workflows/ci.yml)

A web application that combines place reviews and community rankings (TripAdvisor / Letterboxd style) with automated, day-by-day trip itinerary planning. Users choose a city, dates, and budget, and receive a customized itinerary generated from top-rated places, which can then be freely adjusted.

---

## Documentation & Architecture

All design deliverables and domain specifications are stored in this repository:

- **[Vision](docs/vision.md):** The long-term product vision and feature roadmap.
- **[MVP Specification](docs/mvp.md):** Target scope committed for release by 18 Dec 2026.
- **[User stories](docs/user-stories.md):** One user story per MVP and Stretch feature, with acceptance criteria and the issues each is split into.
- **[Acceptance criteria and their tests](docs/acceptance-tests.md):** For each acceptance criterion of the MVP stories, the automated tests that check it. Generated, and checked in CI.
- **[Design Report](docs/design.md):** Project overview, EventStorming, domain model, component diagram and ADRs, change scenarios with coupling and cohesion analysis (three design pattern instances and three code smells with refactorings).
- **[Domain Glossary & Rules (Ubiquitous Language)](docs/GLOSSARY.md):** Canonical definitions of `Place`, `Review`, `Visit`, `Wishlist`, `Bookmark`, `Trip`, `Itinerary`, cost points, and budget calculations.
- **[Deployment](docs/deployment.md):** How the app reaches the two sites (Vercel and Neon), the backup steps before a release and the known problems.

---

## Live Sites

| Environment | Branch | Address                                                        |
| ----------- | ------ | -------------------------------------------------------------- |
| Dev         | `dev`  | [les-group7-dev.vercel.app](https://les-group7-dev.vercel.app) |
| Prod        | `main` | [les-group7.vercel.app](https://les-group7.vercel.app)         |

Every push to `dev` or `main` deploys through GitHub Actions (see [deployment](docs/deployment.md)). Prod is merged from `dev` the day before each review.

---

## Technology Stack

| Layer               | Technology                                                     | Purpose                                                       |
| ------------------- | -------------------------------------------------------------- | ------------------------------------------------------------- |
| **Framework & App** | Next.js 15 (App Router) + React 19 + TypeScript                | Full-stack architecture, SSR & Client components              |
| **Styling & UI**    | Tailwind CSS + Shadcn UI + Lucide Icons                        | Accessible, responsive component design system                |
| **ORM & Database**  | Prisma ORM + PostgreSQL 18 (Docker locally, Neon in the cloud) | Relational persistence, migrations, and type-safe queries     |
| **Authentication**  | Better Auth (e-mail and password, username, database sessions) | Accounts, login, sessions and login rate limiting (ADR-009)   |
| **Testing**         | Vitest                                                         | Fast unit testing for domain algorithms (`/tdd`)              |
| **Mapping**         | Leaflet (`react-leaflet`) + OpenStreetMap tiles                | Interactive city map with markers, popups, and rating trigger |

---

## Project Structure

```
.
├── .github/workflows/      # deploy.yml: GitHub Action that deploys dev and main
├── docker-compose.yml      # Local PostgreSQL container definition
├── docs/                   # Vision, MVP, design (with the ADRs), glossary, deployment
│   └── design/             # UML diagrams and EventStorming artifacts
├── prisma/
│   ├── schema.prisma       # Relational PostgreSQL database schema
│   ├── seed.ts             # Seed: the cities, their places, demo users and sample reviews
│   ├── data/               # JSON data used by the seed
│   └── migrations/         # Prisma migration history (never edit an applied migration)
├── scripts/
│   ├── import-osm.ts       # Imports the places of one MVP city (Porto, Paris, Berlin) from OpenStreetMap
│   ├── backfill-osm-*.ts   # Fill the OpenStreetMap price data of places already in a database
│   └── validate-docs.ts    # Checks the links and anchors in docs/ (npm run lint:docs)
└── src/
    ├── app/                # Next.js App Router (pages and API routes)
    │   ├── api/places/     # GET /api/places
    │   ├── api/reviews/    # GET & POST /api/reviews, PATCH & DELETE /api/reviews/[id], POST & DELETE /api/reviews/[id]/helpful
    │   ├── api/trips/      # POST & GET /api/trips, PATCH & DELETE /api/trips/[id] (change the name and the dates, delete); GET & PUT /api/trips/[id]/itinerary (the budget level and the hour limits); GET & POST /api/trips/[id]/stops and PATCH & DELETE /api/trips/[id]/stops/[stopId] (list, add, move, set the time of and remove the stops of the itinerary); POST /api/trips/[id]/generate (generate the itinerary and replace the stops, after a confirmation)
    │   ├── api/saved-places/ # GET, POST & DELETE /api/saved-places (wishlist and bookmarks)
    │   ├── api/lists/      # GET & POST /api/lists, PATCH & DELETE /api/lists/[id], and their places under [id]/entries
    │   ├── api/visits/     # GET /api/visits
    │   ├── api/register/   # POST /api/register (creates the account and logs the person in)
    │   ├── api/auth/       # Better Auth routes: sign in, sign out, get-session (ADR-009)
    │   ├── api/osm/        # GET /api/osm (live discovery) and /api/osm/search (Nominatim search)
    │   ├── api/health/     # GET /api/health
    │   ├── places/[id]/    # Place page (details and reviews)
    │   ├── trips/          # My trips and the trip planner
    │   ├── my-places/      # Saved places and lists
    │   ├── visited/        # Visited places
    │   ├── register/       # Registration page
    │   ├── login/          # Login page
    │   ├── layout.tsx      # Page shell: top bar (SiteHeader) and theme
    │   └── page.tsx        # Main tracer bullet UI
    ├── components/         # Map and place explorer (PlaceExplorer, ReviewModal, ...), SiteHeader, LogoutButton, ThemeToggle, ui/ (Shadcn)
    ├── domain/             # Pure domain logic & tests (rating, geo, itinerary, osm, catalog, identity, trips)
    ├── hooks/              # React hooks (place filtering, place reviews)
    ├── lib/                # Prisma client singleton, Better Auth setup (auth.ts), the write-endpoint guard (guard.ts), registration rate limit & cn utility
    └── types/              # Shared TypeScript types
```

---

## Quickstart Guide

### Prerequisites

- [Node.js](https://nodejs.org/) (v22.x or higher; the deploy workflow uses 22)
- [Docker & Docker Compose](https://www.docker.com/)

### 1. Setup Database & Dependencies

```bash
# Clone the repository and install dependencies
npm install

# Copy environment variables, then set BETTER_AUTH_SECRET in .env (for example with `openssl rand -base64 32`)
cp .env.example .env

# Start local PostgreSQL container
docker compose up -d

# Apply database migrations and seed data (the cities, their places, demo users and sample reviews)
npm run prisma:generate
npm run prisma:migrate
npm run seed
```

**Environment configuration:** Copy `.env.example` to `.env` and configure `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` before starting the application. Use `http://localhost:3000` as `BETTER_AUTH_URL` for local development. For DEV and PROD, set it to the corresponding deployed application URL. Each environment must use its own secure `BETTER_AUTH_SECRET`. Never commit real secrets or credentials to the repository.

`npm run import:osm -- <city>` (`porto`, `paris` or `berlin`) imports the places of one city from OpenStreetMap into the database and into `prisma/data/<city>-places.json`. It is optional: the committed files already hold the places. `--dry-run` only shows what it would save, `--landmarks-only` adds the famous places by name and `--grid` searches the city tile by tile. Nothing is saved unless OpenStreetMap answered every request.

**Demo places and reviews.** The seed loads the places of the three cities from the snapshots in `prisma/data` (Porto 940, Paris 967, Berlin 989, all real OpenStreetMap places) and writes sample reviews on 30% of the places of each city, from 1 to 25 reviews each, from `prisma/data/reviews-<city>.json`. It also marks each place as visited for the users who reviewed it and recalculates the rating, review count and price level of each reviewed place with the functions that the app uses.

**Demo users.** The seed creates 30 users that log in like any other (the list is in `prisma/data/demo-users.json`), all with the password `tripbook-demo`; each sample review of a place is written by a different one. To use another password, set `DEMO_PASSWORD` (8 to 128 characters): `DEMO_PASSWORD=another-password npm run seed`. The seed can be run again at any time: it duplicates nothing, it puts the demo password back, and it replaces only the sample reviews that it wrote itself.

### 2. Running Tests

Run unit tests for domain services (pure functions):

```bash
npm test
```

### 3. Running the Application

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Other scripts

| Script                               | What it does                                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run build` / `npm start`        | Production build (runs `prisma generate` first) and server                                                                                                   |
| `npm run test:watch` / `test:report` | Vitest in watch mode / verbose report                                                                                                                        |
| `npm run prisma:studio`              | Opens Prisma Studio to browse the database                                                                                                                   |
| `npm run import:osm -- <city>`       | Imports the places of one city from OpenStreetMap (see above)                                                                                                |
| `npm run backfill:osm-price`         | Sets what OpenStreetMap says about the price of each place, from the snapshots (once, after the migration of #40; `--dry-run` only counts)                   |
| `npm run backfill:osm-charge`        | Sets the OpenStreetMap `charge` tag (the ticket price text) of each place, asking OpenStreetMap (once, after the migration of #202; `--dry-run` only counts) |
| `npm run format` / `format:check`    | Prettier on `src/` (write / check only)                                                                                                                      |
| `npm run lint:docs` / `format:docs`  | Checks the links and anchors in `docs/` / formats `docs/*.md`                                                                                                |
| `npm run lint`                       | ESLint (`next lint`)                                                                                                                                         |
| `npm run test:coverage`              | Unit tests with coverage (fails below the `vitest.config.ts` limits)                                                                                         |
| `npm run test:integration`           | Tests of the API routes against a real PostgreSQL (needs `DATABASE_URL`; see `bash scripts/ci-local.sh`)                                                     |
| `npm run knip`                       | Finds unused files, exports and dependencies                                                                                                                 |
| `npm run analyze`                    | Production build with the bundle analyzer                                                                                                                    |
| `npm run ui:detect`                  | Runs the `impeccable` UI checks on `src/`                                                                                                                    |

---

## Known issues

- Changes to custom lists made in another browser tab are not reflected in real time. A page refresh may be required to see the latest changes.
- E-mail addresses are only checked for their format and are never verified, and there is no password reset. Both are out of scope for the MVP (US-A1-01). A mistyped e-mail or a forgotten password cannot be recovered.
- HTTPS Strict Transport Security (HSTS) is served by the Vercel platform default in DEV and PROD; `next.config.ts` sets no headers. Additional security headers, including Content-Security-Policy, X-Frame-Options and X-Content-Type-Options, were not observed in the homepage responses checked on 17 Dec 2026.
- Dependency security advisories remain unresolved. `npm audit --omit=dev` reports 11 vulnerabilities on 17 Dec 2026 (run it for the current count), involving packages such as Next.js, Prisma, Vitest and Vite, including their transitive dependencies. These findings require further assessment and dependency updates; some suggested fixes involve breaking changes.

---

## Key Features

- **Reviews:** Users can rate places from 1 to 5 stars, provide a price level and write a review. Each user can review a place only once, but can edit or delete their existing review. Posting a review updates the place's rating statistics and records a visit. Authenticated users can mark other users' reviews as helpful or remove their vote. Voting on one's own review is disabled.
- **Accounts:** Registration (`/register`), login by username or e-mail (`/login`) and logout, with Better Auth. Posting a review needs a logged-in user, and the author is always the user of the session.
- **Visited:** A "Visited" badge on the places the logged-in user reviewed, in the list, the cards, the review dialog and the place page.
- **Search & Filter:** A place search (ignoring case and accents) and a button for each city, with filters for type, price level and minimum rating. The list shows every matching place of the city, best rating score first, wherever the map is.
- **Map:** Leaflet map of the places in PostgreSQL, plus places discovered live from OpenStreetMap, which are saved when first reviewed (built in the tracer bullet, outside the committed MVP).
- **Place page:** `/places/[id]` displays place details, ratings, ticket prices from OpenStreetMap (or the price level when no ticket price is available), opening hours and reviews. Opening hours are shown as "Unknown" when unavailable. Authenticated users can write, edit and delete their own reviews. Reviews support filtering by star rating, pagination and sorting by newest or most helpful. Users can also view helpful vote counts, and authenticated users can vote on other users' reviews.
- **Saved places and lists:** A logged-in user can save a place to the wishlist or as a bookmark, and see them at `/my-places`. Bookmarks go into custom lists that the user creates, renames and deletes; one place can be in several lists, and removing a bookmark removes the place from them.
- **Dark mode:** The site opens in dark mode; the top bar button switches the theme and the browser remembers it.
- **Trips:** A trip is a name, a city and up to 14 days. Its planner shows the days as a timetable where stops can be dragged, resized and moved with the keyboard, with undo, a map beside the plan and resizable panes.
- **Itinerary help:** Warnings for opening hours, hour limits and budget, the walking time between stops, places near a stop, and a generator that plans the days from the wishlist and the best rated places.
