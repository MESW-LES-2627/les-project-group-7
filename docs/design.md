# Design Report — DeTourist

Group 7 · MESW LES / DOO 2026-27

This report is kept in `docs/design.md` and updated throughout the semester. Every model, diagram and code
location it refers to is stored in this repository and linked from here.

| Section | What it contains |
| ------- | ---------------- |
| [1. Project overview](#1-project-overview) | What the application is and where its scope is described |
| [2.1. EventStorming results](#21-eventstorming-results) | The EventStorming model: subdomains, aggregates, policies, external systems and key decisions |
| [2.2. Domain model](#22-domain-model) | The UML class diagram of the problem, and how to read it |
| [3. High-level architecture](#3-high-level-architecture) | The UML component diagram, the technology and the architecture decision records (ADRs) |
| [4. Future change scenarios](#4-future-change-scenarios-coupling-cohesion-and-design-decisions) | Plausible future changes, with their coupling and cohesion analysis and the design decision |
| [5. Existing design pattern instances](#5-existing-design-pattern-instances) | Design patterns found in the code |
| [6. Existing code smells and possible refactorings](#6-existing-code-smells-and-possible-refactorings) | Code smells found in the code, and how to refactor them |

Other documents: the [glossary](GLOSSARY.md) (ubiquitous language), [deployment.md](deployment.md) (Vercel and
Neon, see also [ADR-007](#adr-007-deployment-on-vercel-and-neon)), [mvp.md](mvp.md) and [vision.md](vision.md).

## 1. Project overview

DeTourist is a web app for reviewing and ranking places, in the style of Letterboxd or TripAdvisor, with trip
planning built in. A user picks a city and dates and gets a day-by-day itinerary. They can build it by hand or have
it suggested from the rankings, the reviews, a budget and the types of place they like.

[mvp.md](mvp.md) and [vision.md](vision.md) say what is in the MVP and what is not. The terms used in this report
are defined in the [glossary](GLOSSARY.md).

## 2. Domain discovery and modeling

### 2.1. EventStorming results

- **Overview:** ![EventStorming overview](design/eventstorming.png)
- **Editable source:** [eventstorming.drft](design/eventstorming.drft) (draft.io)

The board follows the Process Modelling format from the DOO slides. Each cluster
reads left to right: actors, then commands, then the aggregate, then the events it
produces. Not every event has a command of its own (for example _Days added_ follows
_Create trip_). Policies are the only links between aggregates. The grey outlines
are subdomains. Dashed frames and grey "Post MVP" notes mark what is not in the MVP.

Legend: orange = event, blue = command, purple = policy, red = external system,
yellow (small) = actor, yellow (tall) = aggregate, pink = open issue, grey = note.

**Change after the board was drawn.** On 12 Nov 2026 the budget level and the hour limits moved from the trip to its itinerary, where they are optional (a trip is a name, a city and dates, created together with its days and an empty itinerary), and the types of place became an input of _Generate itinerary_. As a result, the command _Change trip constraints_ became _Change trip dates_ and the event _Trip constraints changed_ became _Trip dates changed_. The helpful votes on reviews (Stretch S9) were built in Iteration 4 and are not on the board either. The board image and its draft.io source still show the old names and were not redrawn. The tables below and the [domain model](#22-domain-model) are up to date.

#### Subdomains

| Subdomain         | Aggregates                                                      |
| ----------------- | --------------------------------------------------------------- |
| Trip planning     | Trip, Published itinerary (Stretch), Reminder (Stretch)         |
| Places and reviews | Place, Review, Place suggestion (Dream)                        |
| User space        | User, Saved places, List                                        |

#### Aggregates

| Aggregate           | Commands                                                                                         | Events                                                                                                                                                                | Tier                                        |
| ------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| User                | Register user                                                                                    | User registered                                                                                                                                                       | MVP                                         |
| Trip                | Create trip, Change trip dates, Generate itinerary, Edit itinerary (assign or remove a place, set a visit time, set the optional budget level and hour limits), Delete trip | Trip created, Trip dates changed, Days added, Days removed, Itinerary generated, Plan warning raised, Place assigned to day, Place removed from day, Visit time set, Trip deleted | MVP                                         |
| Place               | Import places, Mark place visited, Recalculate rating and price level, Add place to catalog      | Places imported, Place visited, Place rating and price level updated, Place added to catalog                                                                          | MVP (_Add place to catalog_ is Dream)       |
| Review              | Post review, Edit review, Delete review, Mark review helpful, Remove helpful vote                                                          | Review posted, Review changed, Review deleted, Review marked helpful, Helpful vote removed                                                                                                                         | MVP (the helpful votes are Stretch)                                         |
| Saved places        | Wishlist place, Bookmark place, Remove saved place                                               | Place wishlisted, Place bookmarked, Place removed from wishlist, Place removed from bookmarks                                                                         | MVP                                         |
| List                | Add or remove place, Create list, Change list (rename or delete)                                 | Place added to list, Place removed from list, List created, List renamed, List deleted                                                                                | MVP                           |
| Published itinerary | Publish itinerary, Bookmark published itinerary, Remove itinerary bookmark                       | Itinerary published, Itinerary bookmarked, Itinerary bookmark removed                                                                                                 | Stretch                                     |
| Reminder            | Send a reminder                                                                                  | Visit reminder sent                                                                                                                                                   | Stretch                                     |
| Place suggestion    | Suggest place, Approve suggestion, Reject suggestion                                             | Place suggested, Suggestion approved, Suggestion rejected                                                                                                             | Dream                                       |

#### Policies

| Policy                                                                                        | From aggregate   | To aggregate | Tier    |
| --------------------------------------------------------------------------------------------- | ---------------- | ------------ | ------- |
| Whenever a review is posted, mark the place as visited                                        | Review           | Place        | MVP     |
| Whenever a review is posted, changed or deleted, the rating and price level are recalculated  | Review           | Place        | MVP     |
| Whenever a place is removed from bookmarks, remove it from the user's lists                   | Saved places     | List         | MVP |
| When a visit time is near, send a reminder                                                    | Trip             | Reminder     | Stretch |
| Whenever a suggestion is approved, add the place to the catalog                               | Place suggestion | Place        | Dream   |

#### External systems and actors

- **Places data source** (OpenStreetMap) feeds _Import places_, triggered by an admin.
- **Map tiles** (OpenStreetMap) are used by the web app to draw the map. They are not tied to a command.
- **Notification service** delivers visit reminders (Stretch). The trigger is a timer.
- **Routing service** provides real travel times on foot, by car and by public transport (Stretch). The provider is chosen later.
- **Moderator** (a user with the ADMIN role) approves or rejects place suggestions (Dream).
- **Geocoding service** (Nominatim) finds places outside the catalog (built, outside the committed MVP, see ADR-004).

#### Key decisions

- The board is conceptual. A trip owns its days and its itinerary, so Day and
  Itinerary are not separate aggregates. The rules about days, assigned places,
  opening hours, the hour limits and budget live inside Trip (its itinerary), so they are not policies.
- Places come from OpenStreetMap through the import and seed scripts for three cities
  (Porto, Paris and Berlin). Live discovery on the map, where a discovered place is
  saved to the catalog when it is first reviewed or first added to a trip, is built in the
  tracer bullet but is Stretch (see ADR-002). The board does not show it yet, so treat the saving
  as part of _Post review_ and _Edit itinerary_ until the board is updated. User suggestions with moderation (Place
  suggestion) are designed but not in the MVP.
- Posting a review is the only way a place is marked as visited. Deleting the
  review does not unmark it.
- A user can review a given place only once (a unique index on the user and the
  place). To change their opinion, they edit the review. Different users can each
  review the same place.
- Days follow the trip date range, so _Days added_ and _Days removed_ are events of
  _Create trip_ and _Change trip dates_, with no command of their own.
- An itinerary is either generated by the system (_Generate itinerary_) or built by
  hand (_Edit itinerary_). The MVP generator is basic. A smarter one is Stretch.
- Deleting a day removes its assigned places. Deleting a trip removes its days,
  itinerary and assigned places.
- The rating and price level are recalculated whenever a review is posted, changed
  or deleted. _Top-rated places_ is a query, not an event.
- Wishlist and bookmark are kept separate. The wishlist feeds the itinerary
  generator (it reads it, no event). Lists are made of bookmarked places, so
  removing a bookmark removes the place from the lists.
- OpenStreetMap has no ratings or price levels. Reviewers give the price level, and the
  seed script creates demo users and reviews so that the rankings work from day one.
  A place's price level is the most common (mode) price level of its reviews, but a place
  that OpenStreetMap tags `fee=no` is free and stays free until at least 2 reviews give a paid price.
- Opening hours come from OpenStreetMap when mapped. Where they are missing the app
  shows "unknown" and cannot warn.
- Travel time between stops is estimated from straight-line distance in the MVP.
  Real routing is Stretch.
- The budget level is a soft target for the average price of the whole trip. Places
  have cost points (free 0, € 1, €€ 2, €€€ 3). The generator keeps the running average
  near the budget level and always includes wishlist places. The planner shows the
  average and warns when it is above the budget. The budget level is optional in a manual itinerary and required to generate. There is no euro amount. See [mvp.md](mvp.md#4-data-for-the-mvp).
- A place can be in several lists, and a list can hold any bookmarked place. The name of a list has 1 to 60
  characters and a user has no two lists with the same name.
- A review can be marked as helpful by other users, one vote for each user and review, never on the own review.
  The reviews of a place can be ordered by newest or by most helpful.
- Where OpenStreetMap has a `charge` tag, the place page shows it as the ticket price, as written. It is only
  information: the budget uses the price level.
- A published itinerary is a copy, so it survives the deletion of the original trip.

#### From the board to the domain model

Each finding of the board became a part of the [domain model](#22-domain-model):

| On the board                                                                  | In the domain model                                                                                  |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Aggregates User, Review, Reminder, Place suggestion                           | The classes User, Review, Reminder and PlaceSuggestion                                               |
| Aggregate Trip, and the events _Days added_ and _Days removed_                | Trip with its parts Day, Itinerary and ItineraryStop. The two events are Days created and deleted with the trip, not classes |
| Aggregate Place, and the event _Place visited_                                | Place with City, Visit and DiscoveredPlace (the places found on the map, which the board does not show yet) |
| Event _Place rating and price level updated_                                  | The derived attributes `/averageRating`, `/reviewCount`, `/ratingScore` and `/priceLevel` of Place   |
| Event _Plan warning raised_                                                   | The derived attributes `/outsideOpeningHours` and `/outsideHourLimits` of ItineraryStop, and `/averageCostPoints` of Itinerary |
| Command _Generate itinerary_, and the nearby places of the planner            | The value objects GenerationRequest and NearbySuggestion                                             |
| Event _Itinerary generated_ and command _Edit itinerary_                      | The attribute `mode` (MANUAL or GENERATED) of Itinerary                                              |
| Aggregate Review, and the helpful votes (added after the board)               | Review and HelpfulVote                                                                                |
| Aggregates Saved places and List                                              | SavedPlace (wishlist and bookmark as its `type`) and SavedList                                       |
| Aggregate Published itinerary                                                 | PublishedItinerary and PublishedStop                                                                 |
| Actor Moderator                                                               | A User with the role ADMIN, not a class of its own                                                   |
| External systems (places data source, notification service, routing, geocoding) | No class: they are outside the model and appear in the [component diagram](#31-component-diagram)    |
| The policies                                                                  | No class. They are rules between aggregates (section 2.1, Policies)                                  |

#### Open questions

The board has no open-issue notes (pink) left. These questions are still open:

- **List entries.** Should a list entry point at the place or at the bookmark? Decided in #234: it points at the place, and the application keeps the rule (see [section 2.2](#22-domain-model)).
- **City of a reviewed place.** A review takes the city whose area holds the place and refuses a place outside the three cities. Decided on 14 Dec 2026: the rule of S19 is the same, so a place far from every city is refused and the nearest city is not used (ADR-002, ADR-011).
- **Travel times.** The provider of real travel times on foot, by car and by public transport is not chosen (Stretch).
- **Reminders.** The channel that sends a reminder (e-mail or push) is not chosen (Stretch).

### 2.2. Domain model

- **Diagram:** ![Domain model](design/domain-model.png)
- **Source:** [domain-model.puml](design/domain-model.puml) (PlantUML)

The domain model defines the problem, that is, the concepts of the business, their data and
how they relate. It has no technical ids and no behaviour. How the problem is solved
(components, patterns, technology) is in the [component diagram](#31-component-diagram).
Terms are defined in the [glossary](GLOSSARY.md).

**How to read the diagram** (the same legend is inside the diagram):

| Notation                          | Meaning                                                                                              |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Box colour                        | Aggregate, as on the EventStorming board: the classes that change together                            |
| Line with a filled diamond        | Composition: the part cannot exist without the whole and is deleted with it                         |
| `/attribute`                      | Derived: calculated from other data, not typed in                                                    |
| `attribute [0..1]`                | Optional: may be unknown                                                                             |
| `<<value object>>`                | Has no identity of its own, defined only by its values                                               |
| `<<enumeration>>`                 | Fixed set of allowed values, shared by several classes                                               |
| `<<post-MVP>>`                    | Designed, not in the MVP                                                                             |
| `<<become>>` (dashed arrow)       | The same thing at a later time: a DiscoveredPlace is saved as a Place                                |

The attributes, multiplicities and rules of each class are in the diagram and its notes, so the table only says what each class stands for.

| Class                           | Aggregate           | What it stands for                                                                                  |
| ------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------- |
| User                            | User                | A person with an account. A user with the ADMIN role is also the moderator of suggestions            |
| City                            | Place               | A city of the catalog. Its time zone gives the dates and times of the trips that go there            |
| Place                           | Place               | A place of the catalog that people review, save, visit and add to trips                              |
| DiscoveredPlace (value object)  | Place               | A place found on the map or in the search that the catalog does not have yet                         |
| Visit                           | Place               | The fact that a user has been to a place. Created when the user posts a review                       |
| PlaceSuggestion (post-MVP)      | Place suggestion    | A place proposed by a user, decided by a moderator                                                   |
| Review                          | Review              | The rating, price level and text a user gives a place                                                |
| HelpfulVote | Review | A vote from a user on another user's review. One vote per user and review; voting on one's own review is forbidden. |
| SavedPlace                      | Saved places        | A place a user wishes to go to (wishlist) or remembers for later (bookmark)                          |
| SavedList                       | List                | A named group of bookmarked places of a user, with a name that is unique among their lists                                                         |
| Trip                            | Trip                | A visit to a city on some dates, with its days and its itinerary                                     |
| Day                             | Trip                | One date of a trip                                                                                   |
| Itinerary                       | Trip                | The plan of a trip: its stops, and the optional budget level and hour limits                         |
| ItineraryStop                   | Trip                | One place visited on a day, optionally at a time                                                     |
| GenerationRequest (value object) | Trip               | What the person gives to generate an itinerary                                                       |
| NearbySuggestion (value object) | Place               | A place of the catalog near a stop, offered to add to the day of that stop                           |
| Reminder (post-MVP)             | Reminder            | A notice sent when the visit time of a stop is near                                                  |
| PublishedItinerary (post-MVP)   | Published itinerary | A copy of an itinerary that a user shares with others                                                |
| PublishedStop (post-MVP)        | Published itinerary | One place of a published itinerary                                                                   |
| PriceLevel (enumeration)        | shared              | The cost points FREE, €, €€ and €€€                                                                  |
| PlaceCategory (enumeration)     | shared              | The type of a place                                                                                  |

Design notes:

- The model leaves out on purpose what belongs to the solution: technical ids, the
  stored password hash (kept by the authentication library, ADR-009), the share token, the OpenStreetMap id and the origin of a
  place, and all operations. The database schema and the components add them.
- Wishlist and bookmark are one class with a type, because they behave the same.
  Only the wishlist feeds the itinerary generator.
- A list is its own aggregate and holds bookmarked places only. In the model a SavedList
  contains SavedPlaces of type BOOKMARK. The database schema is looser: its list entry
  (`ListEntry`) points at the `Place`, not at the bookmark, so the database alone does not stop a
  list from holding a place that is not bookmarked. The application keeps the rule: adding
  an entry requires the bookmark of the user, and removing the bookmark deletes the
  entries of that place in the user's lists (the policy of section 2.1, task "List entries API and bookmark
  cascade" of US-D2-02, built in #234). The lists API of US-D2-01 (#244) only creates,
  renames, deletes and lists the lists. Pointing the entry at the `SavedPlace` is an alternative that was not taken: the
  database would enforce the rule and delete the entries with the bookmark. The entry points at the `Place`, and the add
  route locks the bookmark row (`FOR SHARE`) so that a removal of the bookmark cannot leave an entry behind.
- The price level of a place has two sources that are kept apart. What OpenStreetMap
  says (`osmPriceLevel`: free, or nothing) is never changed by a review. When the
  reviews no longer give a price, the price level goes back to it.
- Visit belongs to the Place aggregate, as on the EventStorming board. The Review
  aggregate only triggers it through a policy, so deleting a review does not remove
  the Visit.
- Place suggestion is its own aggregate (Dream). When a suggestion is approved, a
  policy adds a Place to the catalog in the city it was proposed in.
- A place found on the map is a value object, not a Place: it has no identity in the
  catalog until it becomes one (the dashed `<<become>>` arrow). The rule for its city depends on who saves it: a trip
  takes it in the city of the trip, only if its position is inside that city (a trip
  never holds a place of another city), and a review takes it in the city whose
  area holds it. A review refuses a place outside the three cities (#197, 2 Dec). "The nearest city", the first wording of S19, was dropped on 14 Dec 2026, because it would save a place of Lisbon in Porto (see ADR-002). Since #171 the city comes from a city rule (`cityByArea` for reviews, `cityOfTrip` for stops), one decision in [ADR-011](#adr-011-one-function-saves-a-place-found-on-the-map-and-the-rule-for-its-city-is-an-argument).
- _Top-rated places_ is a read model (a query), not a class.

## 3. High-level architecture

### 3.1. Component diagram

- **Diagram:** ![Component diagram](design/component-diagram.png)
- **Source:** [component-diagram.puml](design/component-diagram.puml) (PlantUML)

The component diagram is the solution: how the system is built to solve the problem
described by the [domain model](#22-domain-model). Green components are built (17 December,
Iteration 4), grey ones are Stretch (designed, not in the MVP). Every MVP component is built.
The system is the box "DeTourist": the Web App, the Backend, the scripts and the database. The people and the pink clouds
(external systems) are outside it.

**How to read the diagram** (the same legend is inside the diagram):

| Notation                         | Meaning                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------- |
| Box with the component icon      | A component: a module with one responsibility                                    |
| Dashed arrow                     | Depends on: the component at the tail calls the one at the arrow                 |
| Solid arrow                      | Connects to a person, the database or an external system                         |
| Lollipop (REST API)              | An interface that the backend offers to the Web App                              |
| Plain line from the REST API     | The component is reachable through the API                                       |
| Box "DeTourist"                  | The boundary of the system. Everything inside is built by the team. People and the pink clouds are outside it |
| Box "Backend"                    | The server side of the one Next.js app. Each component inside is a module        |
| Pink cloud                       | External system we do not build                                                  |
| Cylinder                         | The database                                                                     |

| Component            | Responsibility                                                                                                                                                               | Depends on                                                              |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Web App (built)      | Browser UI for users and admins, including the map and the place page. Most of it calls the REST API. The server-rendered pages (home, place page, trips, trip planner and visited places) read the places and the trips from the database through Prisma instead | Backend REST API, Database (server-rendered pages, Prisma), Map tiles (external) |
| Identity (built)     | Users, authentication (Better Auth, see ADR-009), roles                                                                                                                                                 | Database                                                                |
| Place Catalog (built) | The whole Place aggregate: places, the city buttons, import, opening hours, the visited marker and the list of visited places, rating recalculation, the top-rated list, the best places near a point, the ticket price of a place (the `charge` tag of OpenStreetMap, kept as text and shown on the place page), and saving the places found on the map (ADR-011). Live discovery of places and search outside the catalog are built but outside the committed MVP. Suggestions and moderation are post-MVP | Database, Places data source (external), Geocoding service (external) |
| Reviews (built) | Post, edit and delete reviews, including the price level, and the helpful votes: one vote per person and review, never on the own one, and the reviews ordered by newest or by most helpful, the own review first (US-S9-01). Triggers _mark place visited_ and _recalculate rating_ in Place Catalog (ADR-010 puts both policies in one function) and passes a place found on the map to Place Catalog to be saved (ADR-011). | Place Catalog |
| Saved Places (built) | Wishlist, bookmarks and custom lists: the APIs of the saved places, the lists and their entries, the My places page with its Lists block (create, rename, delete, open a list), the menu that puts a place in a list (on each bookmark, on the place page and when a place is bookmarked) and the saved places panel of the trip planner. Not built: saving a place found on the map, which would go through Place Catalog (ADR-011), and showing at once a change made in another tab | Place Catalog |
| Trip Planner (built) | Trips, days, itineraries. Built: create, list, edit and delete a trip, the itinerary editor, the stops with their visit times and their order, the settings box for the optional budget level and hour limits (form and API), the warning when the average price of the trip is above its budget, the warnings when a visit is outside the opening hours of the place or outside the hour limits (and a note when the hours of the place are not known), the walking time estimated between two stops of a day, the places near a stop, and the Generate itinerary button with its panel (budget level, hours, types) and the question before the stops are replaced, the timetable with drag, resize and keyboard moves, a stored duration for each stop, undo, resizable plan and map panes (ADR-013), and the export of an itinerary as a calendar file and a printable page (ADR-014, S16). Not in the MVP: real travel times from a routing service (Stretch). A place found on the map is passed to Place Catalog to be saved, with the rule for the city of the trip (ADR-011) | Place Catalog, Itinerary Generator, Routing service (external, Stretch) |
| Itinerary Generator (built) | Builds an itinerary from the places of the city. Built: the wishlist first, then the best rated, the budget average, the distance, the hour limits given for the generation, one lunch and one dinner a day, bars from 17:00, a visit time for each stop and the opening hours of the places: a visit starts only when the place is open and stays open for the next hour, and a place with unknown hours can be given any time (`src/domain/itinerary/itinerary.ts`, #75), connected to the Generate button through `POST /api/trips/[id]/generate`, which also answers the wishlist places that fit no day, so the person is told which ones were left out. The generator is passed to that endpoint as a function, so it can be replaced (section 5.3) | Place Catalog, Saved Places |
| Import and seed scripts (built) | The command line side of Place Catalog: imports the places of a city from OpenStreetMap into a snapshot and the database, loads the demo users, places and sample reviews, and fills in the OpenStreetMap price data of places saved before it was kept (the two backfills). They reuse the rules of `src/domain` and are run by hand, except the ticket price backfill, which the deploy workflow also runs | Database, Geocoding service (external), Place Catalog rules |
| Publishing (Stretch) | Published itineraries, sharing, bookmarks                                                                                                                                    | Trip Planner                                                            |
| Reminders (Stretch)  | Scheduler that sends visit reminders                                                                                                                                         | Trip Planner, Notification service (external)                           |

External systems:

- **Places data source** (OpenStreetMap, Overpass), used by Place Catalog to discover places live on the map, outside the committed MVP (see ADR-002).
- **Map tiles** (OpenStreetMap), used by the Web App to draw the map.
- **Routing service** (Stretch, provider chosen later), used by Trip Planner for real travel times.
- **Geocoding service** (Nominatim), used by the import script to load the places of a city (MVP), and, built but outside the committed MVP, by Place Catalog to search outside the catalog (see ADR-002 and ADR-004).
- **Notification service** (e-mail or push, Stretch), used by Reminders.

Each component matches aggregates from the EventStorming (Identity = User, Place
Catalog = Place and Place suggestion, Reviews = Review, Saved Places = Saved places
and List, Trip Planner = Trip, Publishing = Published itinerary, Reminders =
Reminder). The Itinerary Generator is the domain service. The parts of the planner screen that the diagram shows inside the
Web App are described in ADR-013. The policies on the board
are the calls between components: Reviews to Place Catalog (visited and rating),
Saved Places to itself (lists), Trip Planner to Reminders.

### 3.2. Technology

The app is one Next.js project. The React UI and the server side
(route handlers) live in the same codebase, and each backend component above is a
module of it. Data is stored in PostgreSQL through Prisma, with versioned Prisma
migrations. The target setup is development in VS Code inside a dev container, with
one container for the app and one for the database. It is planned: today Docker
Compose runs only the database, and the app runs on the developer's machine.
The MVP is one deployable app plus one database.

### 3.3. Architecture decision records (ADRs)

The main architecture decisions of the project are recorded here, in one place, so
there are no separate files to keep in sync. Domain policies are on the EventStorming
board and in section 2.1.

| ADR     | Decision                                                  | Status                |
| ------- | --------------------------------------------------------- | --------------------- |
| ADR-001 | Full-stack architecture with Next.js 15 App Router       | Accepted              |
| ADR-002 | Places come from import and seed scripts and live discovery (OpenStreetMap) | Accepted (live discovery outside the committed MVP) |
| ADR-003 | Soft budget metric based on cost points                   | Accepted              |
| ADR-004 | Search outside the catalog with Nominatim                 | Accepted (outside the committed MVP) |
| ADR-005 | Honest symbolic places and a Ranking DataTable            | Accepted              |
| ADR-006 | Data and development environment                          | Accepted              |
| ADR-007 | Deployment on Vercel and Neon                             | Accepted              |
| ADR-008 | Rank places by a weighted rating                          | Accepted              |
| ADR-009 | Authentication with Better Auth                           | Accepted              |
| ADR-010 | One function recomputes the stored values of a place      | Accepted              |
| ADR-011 | One function saves a place found on the map, and the rule for its city is an argument | Accepted (built in #171) |
| ADR-012 | CI on every pull request, with integration tests on a real PostgreSQL and a coverage threshold | Accepted              |
| ADR-013 | The planner is a timetable with drag and drop, undo and resizable panes, and every action shows its result before the server answers | Accepted (built in #237) |
| ADR-014 | An itinerary leaves the app as a calendar file built by a pure function and as a printable page | Accepted (built in #101) |

#### ADR-001: Full-stack architecture with Next.js 15 App Router

- **Status:** Accepted
- **Context:** The initial split into two repositories (a React SPA and an Express.js backend) added needless operational friction: duplicated TypeScript interfaces, CORS problems in development and duplicated Docker containers.
- **Decision:** Unify the stack in Next.js 15 with the App Router:
  - _Frontend:_ React Server Components (RSC) for the initial render and static pages. Client Components (`"use client"`) for the interactive Leaflet map and modals.
  - _Backend:_ native Next.js Route Handlers (`src/app/api/`) for the REST endpoints (for example `/api/places` and `/api/reviews`).
  - _Persistence:_ Prisma Client, generated and instantiated as a shared singleton (`src/lib/prisma.ts`).
- **Consequences:**
  - _Positive:_ one process and one port (`3000`). Prisma types and pure domain modules (`src/domain/`) are shared directly between frontend and backend.
  - _Trade-offs:_ the HTTP routes are coupled to the Next.js runtime. Components that depend on the browser DOM (`window`) need dynamic wrappers (`ssr: false`).

#### ADR-002: Places come from import and seed scripts and live discovery (OpenStreetMap)

- **Status:** Accepted. Live discovery is outside the committed MVP (Stretch S19, see [mvp.md](mvp.md)), so in the MVP the catalog comes from the scripts only, for three cities.
- **Context:** Reviews (`Review`), visits (`Visit`) and itinerary stops (`ItineraryStop`) need referential integrity with `Place.id` in the relational database. The public Overpass API servers have strict rate limits (HTTP 429), unpredictable latency (3 s to 60 s) and frequent failures (HTTP 502), so the app must keep working when they do not answer.
- **Decision:** The catalog is the `Place` table in PostgreSQL. Places enter it in three ways:
  - _Scripts (`source = IMPORTED`):_ `scripts/import-osm.ts` is the _Import places_ command and loads the places of one MVP city (`npm run import:osm -- porto`, `paris` or `berlin`) from OpenStreetMap (Nominatim) into a snapshot per city. `prisma/seed.ts` creates the MVP cities (Porto, Paris and Berlin), loads the three snapshots, creates the demo users and the sample reviews (data files in `prisma/data`, not code), and recalculates the ratings and price levels from them. The demo data is not marked in the schema.
  - _Live discovery (`source = LAZY_OSM`, Stretch):_ when the map moves, `GET /api/osm` asks Overpass for the places in the visible area (small areas only, at most 40 places, three mirrors tried in turn with a 2 s timeout, 15 minute in-memory cache). If Overpass does not answer, the map shows the places already in PostgreSQL. A discovered place is saved to PostgreSQL by `POST /api/reviews` when a user posts the first review for it, or by `POST /api/trips/[id]/stops` when a user adds it to a trip (US-E4-01). The trip route saves it in the city of the trip, and only if its position is inside the area of that city (`src/domain/osm/city-areas.ts`, the same areas that the place import uses). A place outside it is refused. If the catalog already has a place with the same OpenStreetMap id, that one is used instead of saving a second copy.
  - _Suggestions (`source = SUGGESTED`):_ approved place suggestions, once they exist (Dream).
- **Alternatives considered:** only the import script, with no live calls. It was the first version of this decision. The demos then need no external network, but a place that was not imported cannot be reviewed.
- **Consequences:**
  - _Positive:_ with live discovery any place on the map can be reviewed or added to a trip, the catalog still works when Overpass is down (it falls back to the database), and relational integrity is kept for all reviews and trips because only saved places can be reviewed.
  - _Trade-offs:_ the map depends on public Overpass servers for places that are not yet saved, and they can be slow or rate-limited. Until #197 (2 Dec 2026) a place saved by `POST /api/reviews` was always assigned to the city Porto, so a place in Paris reviewed from the map was saved in the wrong city. That is fixed. The reviews route now saves the place in the city whose area holds it, like the trip route (the city of the trip and the city areas), and refuses a place outside the three cities. Two copies of the code that saves the place remain. [ADR-011](#adr-011-one-function-saves-a-place-found-on-the-map-and-the-rule-for-its-city-is-an-argument) decides how the two are brought together.

#### ADR-003: Soft budget metric based on cost points

- **Status:** Accepted
- **Context:** OpenStreetMap does not provide meal prices, and only some places have a ticket price. Collecting exact euro amounts would produce false or incomplete data and make the itinerary generator rigid and fragile.
- **Decision:** A discrete cost-point model with a soft target:
  - Cost points by level: `FREE = 0`, `€ = 1`, `€€ = 2`, `€€€ = 3`.
  - Public places without a ticket (for example OpenStreetMap `fee=no`) automatically get `FREE` (0 points). Other places get the statistical mode of the price levels that users give in their reviews. A `FREE` place only changes when at least 2 reviews give a paid price.
  - An itinerary has an optional `budgetLevel`, the target for the average of the whole trip (it moved from `Trip` to `Itinerary` on 12 Nov 2026). The generator keeps the average close to it, and the planner warns when it is exceeded without blocking the user's choices. Places with an unknown price are not counted.
- **Consequences:**
  - _Positive:_ a deterministic, resilient generator that is easy to test with TDD (`src/domain/itinerary/itinerary.ts`). The user can mix free and paid attractions.
  - _Trade-offs:_ it does not compute an absolute monetary budget in euros. Since US-S11-01 (#202) a place with an OpenStreetMap `charge` tag shows it as its ticket price, as text. The budget does not use it.

#### ADR-004: Search outside the catalog with Nominatim

- **Status:** Accepted. Outside the committed MVP scope (see [mvp.md](mvp.md)). The search box runs on submit only.
- **Context:** Text search over the PostgreSQL catalog cannot find a place that is not in our database. The MVP search (city, filters, sort) runs on the catalog only. The public Nominatim service has a strict usage policy: it forbids autocomplete (search as you type), allows at most 1 request per second for the whole application, asks for caching and requires a User-Agent that identifies the application.
- **Decision:** Use the OpenStreetMap geocoding service (Nominatim API) through a dedicated backend endpoint (`/api/osm/search`), within the policy:
  - Search runs only when the user submits (Enter), never while typing.
  - At most 1 request per second in total (extra requests get HTTP 429), results cached on our side, a short timeout and an identifying `User-Agent`. The counter is per server instance, which is enough at this scale.
  - Results are shown in two groups: _Local catalog_ and _Found on OpenStreetMap_.
- **Consequences:**
  - _Positive:_ any public place in the world can be found and shown on the map.
  - _Trade-offs:_ it adds a Geocoding service to the external systems and depends on the network outside the catalog. A place found this way is saved to the catalog when it is first reviewed or first added to a trip (see ADR-002).

#### ADR-005: Honest symbolic places and a Ranking DataTable

- **Status:** Accepted (supersedes an earlier attempt with external stock photography)
- **Context:** Generic stock photography caused visual identity problems (for example local monuments and restaurants shown with photos from other European capitals) and generated needless network traffic.
- **Decision:** No external stock photos. Each place is shown by the symbol of its category ([`src/domain/catalog/categories.ts`](../src/domain/catalog/categories.ts)), and the ranking is a table:
  1. _One symbol per category:_ each category (`PlaceCategory`) has its own icon (`Lucide`), badge and pastel colour.
  2. _Ranking DataTable:_ a Letterboxd/TripAdvisor-style table, ordered by the rating score (ADR-008), showing rank, category, price level and quick actions ("Map" and "Rate").
  3. _View toggle:_ a switch between "Table" and "Cards" that keeps the filters and the page.
  4. _Photos in later tiers:_ landmark photos from Wikimedia Commons are Stretch and photos uploaded with reviews are Dream (see [vision.md](vision.md)).
- **Consequences:**
  - _Positive:_ no wrong or unrelated photos, no calls to an external image server, no layout shifts while images load, and a ranking that is easier to read.
  - _Trade-offs:_ no illustrative photos in the MVP.

#### ADR-006: Data and development environment

- **Status:** Accepted
- **Context:** Four people must work on the same stack with the same results, and teachers must not need to install anything to see the product.
- **Decision:**
  - _Database:_ PostgreSQL, accessed through Prisma. The schema changes only through versioned Prisma migrations stored in the repository. A migration that was already applied is never edited or squashed, so a change is always a new, incremental migration.
  - _Development:_ VS Code inside a dev container (planned), using one `docker-compose.yml` with the app and the database. Today `docker-compose.yml` runs only the database (PostgreSQL 18, the same major version as Neon) and the app runs on the developer's machine.
  - Docker is used only for local work. Deployment does not use it (see ADR-007).
- **Consequences:**
  - _Positive:_ every member has the same environment (once the dev container exists), reproducible migrations and the same database engine (PostgreSQL) locally and in the cloud.
  - _Trade-offs:_ every member needs Docker installed. Local data and the cloud data are separate, so the seed script must be run in each environment. Docker and Neon both run PostgreSQL 18, so a migration that works locally behaves the same in the cloud.

#### ADR-007: Deployment on Vercel and Neon

- **Status:** Accepted
- **Context:** The project needs two separate environments (dev and prod) that teachers can open, at no cost. The repository was private in the course organisation, and Vercel's free plan cannot connect to private organisation repositories (it is public now, checked on 3 Dec 2026, and the pipeline below did not change). The checks of the pull requests are a separate workflow, see ADR-012.
- **Decision:**
  - _App hosting:_ Vercel Hobby (non-commercial use), with two projects, one per environment: branch `dev` and branch `main`. Each is deployed to its own production environment, which gives it a fixed public address (see [deployment.md](deployment.md)).
  - _Database:_ Neon Free, one project per environment. The app uses the pooled connection string and migrations use the direct one.
  - _Pipeline:_ a GitHub Action (`.github/workflows/deploy.yml`) runs on every push to `dev` or `main`: install, lint and tests, build, `prisma migrate deploy` and upload with the Vercel command line tool. Vercel never connects to the repository.
  - _Prisma on Vercel:_ `prisma/schema.prisma` generates the query engine for two targets, `native` (the CI runner) and `rhel-openssl-3.0.x` (the system Vercel Functions run on). With only the first one the pages fail with "could not locate the Query Engine".
  - _Secrets:_ stored only in GitHub secrets and Vercel environment settings, never in the repository or in chat.
  - _Releases:_ `dev` is merged into `main` the day before each review, after backing up the prod database.
  - Full steps: [deployment.md](deployment.md).
- **Alternatives rejected:** Render (its free PostgreSQL expires after 30 days) and Supabase (free projects pause after one week of inactivity).
- **Consequences:**
  - _Positive:_ free, two fixed public addresses, a deployment that is repeatable and visible in GitHub.
  - _Trade-offs:_ Neon suspends the database after 5 minutes without use, so the first request is slower. Free limits apply (Neon: 1 GB and 100 compute-hours per month per project). Both Vercel projects belong to one person's account.
  - _Hobby plan:_ it only deploys commits authored by the account owner. The workflow hides `.git` while it uploads so that the upload carries no commit author. A deploy of a teammate's commit is not proven. If it fails, only the account owner can deploy until the plan changes. The commit that was deployed is visible in the GitHub Action run, not in Vercel.
  - _Data history:_ Neon Free keeps only 6 hours of history, so a prod backup must be taken before each release (see [deployment.md](deployment.md)).

#### ADR-008: Rank places by a weighted rating

- **Status:** Accepted
- **Context:** Ranking by the plain average puts a place with one 5-star review above a place with fifty reviews averaging 4.8. One opinion is weaker evidence than fifty. Our data is also sparse: most places have 0 to 2 reviews, so a rule such as "at least 3 reviews to appear" would leave the top-rated list almost empty.
- **Decision:** Rank by a weighted rating, a Bayesian average (the method IMDb uses for its Top 250): `score = (n / (n + m)) × average + (m / (n + m)) × C`, where `n` is the number of reviews of the place, `average` is its plain average, `m = 6` and `C = 4.0`. These are named constants. Places without reviews have no score and come last. Ties are broken by number of reviews, then by name. The same score sorts every list by rating (the ranking, the top-rated list and the sort in search). The plain average and the number of reviews are still shown. The "minimum rating" filter uses the plain average. The score is computed when ranking from `averageRating` and `reviewCount`, so the schema does not change.
- **Alternatives considered:**
  - _The plain average:_ simple, but one review can win.
  - _A minimum number of reviews:_ simple, but it hides most places while the data is sparse.
  - _The Wilson score:_ it suits up and down votes, not 1 to 5 stars.
- **Consequences:**
  - _Positive:_ one review cannot outrank many, a place moves smoothly as it gets reviews, and the rule is one small pure function that is easy to unit test.
  - _Trade-offs:_ two constants (`m` and `C`) to explain. The order can differ from the order of the displayed averages, so the page shows the number of reviews next to the average. If the catalog gets many more reviews, `C` can become the real average of all reviews.
  - _Revisit:_ `m` should be about the number of reviews that a typical reviewed place has, and `C` the average of all the reviews of the catalog. `m = 6` fits the sample data of the seed (6,549 reviews on 868 places, a median of 6 per reviewed place, a mean rating of 3.89). `C` stays 4.0 because the reviews that the team writes in the seed do not count for it. Check both when real use adds many more users and reviews. Changing them means changing the constants in `src/domain/reviews/rating.ts`, the expected numbers in `rating.test.ts`, and the values and examples in this ADR, [GLOSSARY.md](GLOSSARY.md) and [mvp.md](mvp.md). The examples in [user-stories.md](user-stories.md) (US-B6-01) are not updated when a value changes. The code and this ADR are the reference.

#### ADR-009: Authentication with Better Auth

- **Status:** Accepted
- **Context:** The MVP needs registration, login, logout, and "every write action requires login, users can only change their own data" (see [mvp.md](mvp.md)). The prototype has none of it. The user is chosen with buttons and the review endpoint trusts a `userId` from the request body. Security code (password hashing, sessions, rate limiting) is easy to get wrong, so we prefer a maintained library to our own.
- **Decision:** Use Better Auth (npm `better-auth`, pinned to an exact version) with the Prisma adapter, e-mail and password, and the `username` plugin.
  - _Where:_ the server instance in `src/lib/auth.ts`, the library's routes under `src/app/api/auth/[...all]/route.ts`, and our own `POST /api/register`. There is no browser client of the library, so the login and logout buttons call its endpoints with `fetch`, and the rules of the login form are pure functions in `src/domain/identity/login.ts`.
  - _Passwords:_ hashed by the library (scrypt) and stored in its `Account` table, not in `User`.
  - _Sessions:_ kept in the database (`Session`), valid for 7 days and revocable on the server. Logging out ends the session.
  - _Protecting endpoints:_ every handler that writes data reads the user through `requireUser` (section 5.1), which calls `auth.api.getSession` and answers 401 without one. The user id always comes from the session, never from the request, and middleware alone is not relied on. Against cross-site requests the cookie is `SameSite=Lax` and the write endpoints also check that the `Origin` is this site (`isAllowedOrigin`, `src/domain/identity/origin.ts`).
  - _Registration:_ the only way to create an account is our own `POST /api/register`. The library's sign-up path is switched off, so our validation (one message per wrong field), the duplicate check and our rate limit cannot be skipped.
  - _Login:_ with e-mail or username. The error never says whether the user exists.
  - _Rate limiting:_ on in every environment, so that what is tested locally is what runs live, and stored in the database, because serverless instances have no shared memory (table `RateLimit`).
  - _Not in the MVP:_ e-mail verification, password reset, social login, two-factor authentication.
- **Alternatives considered:**
  - _Our own signed cookie_ (HMAC): little code, but we would own the cryptography and the session handling, and could not revoke a session.
  - _Auth.js v5_ (NextAuth): still a beta (5.0.0-beta.32) and in maintenance mode since September 2025, when the Better Auth team took over its maintenance. Its Credentials provider has no registration, hashing or rate limiting, and its sessions are JWTs that cannot be revoked.
  - _Hosted services_ (Clerk, WorkOS): user data lives on third-party servers, and graders would need accounts there.
- **Consequences:**
  - _Positive:_ a maintained, widely used library, revocable database sessions, hashing and rate limiting that we do not write ourselves, and less security code to defend.
  - _Trade-offs:_ new tables (`Session`, `Account`, `Verification`, `RateLimit`) and new `User` columns (the library requires a `name`, which we set to the username, and `emailVerified`), through incremental migrations. The seed must create users through the library's hashing. The library is a young 1.x package, so we pin the version and upgrade deliberately.
- **Constraints that shape the design:**
  - The migration is written by hand. The library needs a required `name` and `updatedAt` on `User`, and the databases already have users, so the migration adds the columns as nullable, fills them (`name` = username) and then makes them required.
  - Our table names stay. The library's `createdAt` is mapped to our `registeredAt` (`user.fields`), so no existing column or table changes name.
  - `auth.api.signUpEmail` reports some failures by returning an error Response and others (for example the username checks) by throwing `APIError`. The `POST /api/register` wrapper handles both and answers 201 for a success.
  - The old `passwordHash` column was made optional first and dropped in a later migration, once the seed (#19) and the reviews endpoint (#14) no longer wrote it, so that no deploy broke code that still wrote it.
- **Known limits:** registration tells which username or e-mail is taken (the story requires it), e-mails are not verified, and the password policy is length only. HTTP security headers (clickjacking and content type protection) are not set yet.

#### ADR-010: One function recomputes the stored values of a place

- **Status:** Accepted and built in Iteration 2 with US-C2-01 (edit and delete a review): `refreshPlaceStats` and `markPlaceVisited` are in `src/lib/place-stats.ts`.
- **Context:** A place stores three values that are derived from its reviews: `averageRating`, `reviewCount` and `priceLevel`. The rules are pure functions in `src/domain/reviews/rating.ts`, but at the end of Iteration 1 the sequence that applies them (load the reviews, apply the rules, write the three values) was written in the post handler and in the seed, and the visit policy only in the post handler. The rules change often, and the seed had missed the visit policy because it was copied, not shared (it calls `markPlaceVisited` now). Edit and delete (US-C2-01) would add two more copies. The full analysis is in section 4.1 ([change scenarios](#4-future-change-scenarios-coupling-cohesion-and-design-decisions)).
- **Decision:** One function, `refreshPlaceStats(db, placeId)` in `src/lib/place-stats.ts`, recomputes the three values, and `markPlaceVisited(db, userId, placeId)` next to it holds the visit policy. The post, edit and delete handlers and the seed call them and pass their database client. The formulas stay pure in `src/domain/reviews/rating.ts`.
- **Alternatives considered:**
  - _Copying the steps into each handler:_ cheapest now, but four writers become functionally coupled around the most volatile rules.
  - _Computing the values in the database with a trigger or a view:_ a volatile rule moves into SQL, away from the tested code.
  - _Not storing the values and computing them on every read:_ every list and ranking would aggregate thousands of reviews.
- **Consequences:**
  - _Positive:_ functional coupling becomes contract coupling (a caller only says which place changed), a rule change touches one place, the Place policies leave the review handler as the component diagram says, and the seed cannot miss a policy again.
  - _Trade-offs:_ one more module and one more level of indirection, and the function is tested with a database or a fake client, not as a pure function. Two simultaneous requests would compute from a stale list of reviews, so each writer calls the function inside its own transaction and the function first locks the row of the place (`SELECT … FOR NO KEY UPDATE`). The second request waits, then reads the reviews that the first one saved.
  - _Revisit:_ when the stored values grow (for example the rating score is stored), or when `rating.ts` keeps growing with unrelated rules and must be split.

#### ADR-011: One function saves a place found on the map, and the rule for its city is an argument

- **Status:** Accepted and built in #171 (under S19), as the first step of S19 (live discovery, AC2) and of saving a place found on the map to a wishlist or bookmarks. Update, 3 Dec 2026: the bug that motivated it was fixed first in the reviews route (#197: the city by area, `parseDiscoveredPlace`, the place saved in the transaction of the review with an insert that skips duplicates, a refusal outside Porto, Paris and Berlin), but the two copies of the saving code and the two rules for the city were still there. #171 removed the copies and made the rules two functions of one type.
- **Context:** A place found on the map becomes a `Place` the first time it is reviewed or added to a trip. Two handlers do it, each with its own copy of the sequence. Saving a place from the map to a wishlist or bookmarks would add a third copy, and a second source of places would change all of them. The copies already disagree. `POST /api/reviews` assigns the city Porto without checking the position, `POST /api/trips/[id]/stops` assigns the city of the trip, checks the position against the city areas and saves only after the stop is accepted, and S19 asks for a third rule, the nearest city of the catalog. The rules change often (the place-creation block of the reviews route changed 6 times between 1 and 19 Nov 2026, and the stories to come, S19 and ticket prices, touch it again) and the column `osmPriceLevel` (#157) had to be added in both. The full analysis is in section 4.2 ([change scenarios](#4-future-change-scenarios-coupling-cohesion-and-design-decisions)).
- **Decision:** Two steps, because a refusal must save nothing. `parseDiscoveredPlace(placeId, raw, cityRule)` (pure, `src/domain/osm/discovered-place.ts`) checks the data and applies a city rule. `saveDiscoveredPlace(db, discovered)` (new, `src/lib/discovered-places.ts`) inserts the place in the city that the rule chose, with `source = LAZY_OSM` and the price baseline, skipping a duplicate, and returns the saved place. The caller calls it after its own checks, inside its own transaction. Before that it asks `findCatalogPlace(db, placeId)`, in the same file, whether the catalog has the place by id or OpenStreetMap id. A city rule is a function from a position to a city or a refusal, in `src/domain/osm/city-rules.ts`: `cityOfTrip(cityId)` for trips and `cityByArea` for reviews (the city whose area holds the place, the rule of #197). S19 first asked for `nearestCity(cities)`. It was dropped on 14 Dec 2026: a place far from every city is refused, because the nearest city would save a place of Lisbon in Porto, and the area of a city is also the rule of the stops. So `cityByArea` is the rule of S19 too, and saved places will pass it (the Strategy pattern, in function form).
- **Alternatives considered:**
  - _Copying the steps into the saved places route:_ three writers become functionally coupled, and the copies keep drifting.
  - _A separate endpoint that the browser calls before the review, the stop or the saved place:_ it breaks the rule that a refusal saves nothing, and it needs two requests.
  - _An abstract class with a Template Method and one subclass per caller:_ the code base uses functions, and the callers differ in two things only.
- **Consequences:**
  - _Positive:_ functional coupling becomes contract coupling, a change of the rule for the city touches `city-rules.ts` only, Place Catalog owns the creation of a `Place` as the component diagram says, and the reviews handler loses about 80 lines that are not about reviews.
  - _Trade-offs:_ one more module and one more level of indirection. The reviews route no longer assigns Porto (#197), and a place far from every city is refused (decided on 14 Dec 2026, so `nearestCity` is not needed). The function inserts the place ignoring duplicates and then reads it, so two requests for the same new place do not collide (a plain insert that fails would abort the transaction of the caller).
  - _Revisit:_ when a second source of places is added (`Place.osmId` and `source = LAZY_OSM` name the provider), when the city rules need more than a position, or when places outside the three areas are wanted (a new rule, `nearestCity` with a maximum distance, would be added to `city-rules.ts`).

#### ADR-012: CI on every pull request, with integration tests on a real PostgreSQL and a coverage threshold

- **Status:** Accepted (built with US-P2-01 / #80)
- **Context:** Tests and format checks of a pull request only ran when someone ran them by hand, and `deploy.yml` only runs on a push to `dev` or `main`. Before a merge, each pull request has to pass the quality checks, run integration tests against a real PostgreSQL (AC5), produce coverage and fail below a coverage threshold (AC4).
- **Decision:**
  1. _CI apart from deployment:_ `.github/workflows/ci.yml` runs only on pull requests into `dev` and `main`, with the static checks and the tests in two parallel jobs. `deploy.yml` still only deploys, after a merge into `dev` or `main`.
  2. _Lint:_ `eslint` and `eslint-config-next`, with the script `"lint": "next lint"` in `package.json`. CI runs it with `tsc --noEmit`, `knip` and `format:check`.
  3. _A temporary database for the integration tests:_ a `postgres:16` service container on the GitHub Actions runner. CI runs `prisma migrate deploy` and `seed` against it, then tests the API routes end to end without mocking Prisma and without spending the Neon quota.
  4. _Two test suites:_ `npm test` keeps the fast unit and domain tests, which run in about 2 seconds without a database. `npm run test:integration` runs the tests that need the database.
  5. _JSDOM only where needed:_ `node` stays the default test environment. A component test that needs a DOM sets JSDOM in its own file (`// @vitest-environment jsdom`) and uses `@testing-library/react`.
  6. _Coverage threshold:_ Vitest measures coverage with `@vitest/coverage-v8`, and `coverage.thresholds` in `vitest.config.ts` makes `npm run test:coverage` fail when statements, branches, functions or lines fall below the level of 2026-12-16, which #223 raised to about 1 point under what was measured (97 / 95 / 94 / 97). SonarCloud was dropped (#215) because its scan never ran, as the repository had no `SONAR_TOKEN` and no access to the course organisation.
- **Consequences:**
  - _Positive:_ every pull request is checked for types, lint, format, tests and the build without anyone running them. Each run applies the migrations to an empty database, so a migration that cannot run fails before it reaches the dev or prod database. The local test loop stays fast.
  - _Trade-offs:_ starting the PostgreSQL container adds about 45 to 60 seconds, and the ESLint rules have to stay compatible with Prettier. The checks only block a merge when a ruleset or branch protection requires them. A repository admin sets it ([deployment.md](deployment.md#ci-on-pull-requests)).

#### ADR-013: The planner is a timetable with drag and drop, undo and resizable panes, and every action shows its result before the server answers

- **Status:** Accepted and built in #237 (15 Dec 2026, merged on 17 Dec). It extends US-E4-01 and replaces the list of stops of the itinerary editor. The first idea differed in the points listed under _Decisions that differ from the first idea_.
- **Context:** The itinerary editor showed the stops of a day as a list, with buttons to move them. Two things were wrong. Planning a day is about time, and a list does not show how long a visit is or whether two stops overlap. And every action waited for the server: on the dev site the person watched a spinner after each click, because each action was a request followed by a second request to read the stops again. The team also wanted undo, since a removal or a wrong drop is easy to make, and a plan and a map that can be resized, because the plan needs width for several days and the map needs height. The stop had no length, only a visit time.
- **Decision:**
  1. _A stored duration._ `ItineraryStop.durationMinutes` is a nullable column (migration `20261215213952_stop_duration`). `null` means that the person set none, and the block uses the default of the category of the place. The rules are in `src/domain/itinerary/duration.ts`: `parseDurationMinutes(value)` accepts `null`, `undefined` or a whole number of minutes from 15 to 720 that is a multiple of 15, and `defaultDurationMinutes(category)` gives the visit length that the generator plans with (`VISIT_MINUTES` in `itinerary.ts`: 90 for a restaurant or a museum, 60 for a monument, a park or a bar, 45 for a cafe or another type), and 60 for a category that is not in the table. There is one table, so a generated plan has no blocks that overlap (a museum had 90 minutes in the generator and 120 in the timetable until the review of the pull request). The two routes of the stops (`POST /api/trips/[id]/stops` and `PATCH /api/trips/[id]/stops/[stopId]`) call `parseDurationMinutes` and answer 400 for any other value.
  2. _One request for one drag._ The PATCH of a stop takes `dayId`, `position`, `visitTime` and `durationMinutes` together. A drag, a resize or a drop on "Without a time" is one call of `reschedule(stopId, { dayId?, visitTime?, durationMinutes? })` in the hook: one PATCH and one undo entry. A drop on the same day sends `{ visitTime }`, and the server puts the stop in order among the stops with a time. A drop on another day sends `{ dayId, visitTime }`.
  3. _The optimistic update with the rules of the server._ The hook `useItineraryStops(tripId, initialStops)` in `src/hooks/useItineraryStops.ts` changes the stops on screen at once. For that it calls the same pure functions that the routes call, in `src/domain/itinerary/stop-order.ts`: `moveStop`, `setStopTime`, `removeStop` and `placeNewStop`. The prediction and the server cannot disagree about the order, because there is one rule. When the server answers, its stops replace the prediction. A place found on OpenStreetMap (an id that starts with `osm-`) is not predicted, because its id comes from the server: the add waits for the answer.
  4. _A serial queue and one failure rule._ The requests of the hook go through one queue, one at a time and in the order of the actions, because the second action may depend on the id or the order that the first one makes. The hook keeps two lists of stops: the ones on screen and the ones the server last confirmed. When a request fails, the actions queued after it are dropped (they were predicted from a state that never existed), the stops on screen go back to the last confirmed ones and `error` says what failed. When the server answers that the stops changed (`reload`), the hook reads them again. `settled()` returns a promise that resolves when the queue is empty, with `true` if nothing failed meanwhile.
  5. _Undo as inverse requests._ `src/domain/itinerary/undo-stack.ts` holds the pure part. `UndoEntry` is `{ kind: "add"; stopId }`, `{ kind: "remove"; stop }` or `{ kind: "edit"; stopId; before }`, where `before` is the day, the position, the time and the duration of the stop. `inverseOf(entry)` gives the request that takes an entry back: a DELETE for an add, a POST of the whole stop for a removal and a PATCH of the four fields for an edit. Undo sends these requests through the same routes as every other action, so the server checks them again and there is no second write path. A removed stop comes back with a new id, because the route creates it. The hook then calls `remapStopId(stack, oldId, newId)` so that the older entries of that stop point at the new id. The entry is dropped from the stack only when its request is saved. `undo()` queues a job and the job reads the top of the stack when it runs, not when Undo is pressed: a change that is still being saved pushes its entry only after its answer, and Undo has to take that one back, not an older one. Two presses queue two jobs, and a job with nothing on the stack does nothing. The Undo button, Ctrl+Z (not while the focus is in a text field or a select) and the message after a removal all call `undo()`. The message passes its own entry, `undo(entry)`, so it takes back that removal and nothing else, also when a later change is saved first.
  6. _The hook as built._ It returns `stops`, `error` (`{ message, kind }`, with `kind` one of `"add"`, `"edit"`, `"remove"` and `"undo"`, so the page shows the message next to the right place), `pending`, `canUndo` (true also while a change is being saved), `top` (the entry that Undo would take back, as state), `topEntry()` (the same, read at the moment of the call), and the actions `add`, `move`, `setTime`, `setDuration`, `reschedule`, `remove`, `undo`, `reset` and `settled`. Each action returns `Promise<boolean>`, true when it was saved. `reset(stops)` replaces the stops after a generation: it drops the queue, bumps an epoch so that answers of older requests are ignored, and empties the undo stack.
  7. _The timetable._ The pure rules are in `src/domain/itinerary/timetable.ts`: `layoutDay(stops)` gives the blocks of a day, with their lane when stops overlap, and the stops without a time; `hourRange(stops, limits)` gives the hours the grid shows, widened for a stop outside the hour limits; `durationAfterResize` and `snapMinutes` snap to 15 minutes; `dropTarget(...)` says on which day and at which time a block lands, and whether that is a change; `stopNumbers(stops)` gives each stop its number in the day, keyed by place id: a place that is two stops of a day keeps the number of its last stop. `src/domain/itinerary/stop-warnings.ts` has `stopWarnings(stop, visitDate, dayStart, dayEnd)`, the warnings of #67 for a block. The component `Timetable` (`src/components/Timetable.tsx`) draws one column for each day, with the blocks, the area "Without a time" and the handle of the bottom edge. The header of a day is a button (`aria-pressed`): it is the only way to choose the day that new places go to, so there is no second row of day buttons above the timetable. The timetable scrolls sideways when the days do not fit, and a `position: sticky` inside that box never sticks to the window, so the box measures how far the page has scrolled and moves the headers, the areas "Without a time" and a second scrollbar by that much (CSS variables `--stick-top` and `--stick-bottom`); the page stays the only vertical scroll. `@dnd-kit` measures a drop target without its transform, so the collision rule of `Timetable` reads where the areas _Without a time_ are on screen. The second scrollbar is at the top, because the one of the timetable is at the end of a tall day; the two move together and the bottom one is hidden. A block opens `StopCard` in a popover. `StopCard` and its `TimeField` are in `src/components/StopCard.tsx`: the card that was in the list, with the same time field, move buttons, Nearby, details and removal.
  8. _Drag and drop with `@dnd-kit/core`._ `Timetable` uses `DndContext` with a mouse sensor (a drag starts after 4 px, so a click stays a click) and a keyboard sensor (Space to pick up, the arrows to move by 15 minutes or to the next day, Space to drop, Escape to cancel), with announcements for a screen reader. The resize has its own handle, also moved with the arrows. The package `@dnd-kit/modifiers` was added first and removed again: the one rule that we needed (snap to the rows) is a local modifier of a few lines.
  9. _Resizable panes._ `PlannerPanes` (`src/components/PlannerPanes.tsx`) puts the plan and the side panel (search, saved places, map, nearby) in two panels of `react-resizable-panels` 3 (a horizontal group), through the shadcn component `src/components/ui/resizable.tsx`. `LayoutToggle` has three buttons, as in VS Code: side by side, map below and map only. A fourth, the plan only, was built and removed: the map below the plan already gives the plan the whole width. They use `ui/toggle-group.tsx`, `ui/toggle.tsx` and `ui/tooltip.tsx` (Radix). `usePlannerLayout()` keeps the choice in `localStorage` and shows the panes stacked below the `lg` width, whatever was chosen. Both panes stay mounted in every layout: the hidden plan of _map only_ is `display: none` and `inert`, not removed (one tree for every layout, so a layout change only changes classes and never remounts), so a layout change keeps the search text, the view of the map and the open stop card. Only the width of the two columns is resized, and only side by side: there is no vertical divider. With the map below, the two panes are one under the other at their natural height (the map pane has a fixed height of its own), and with map only the map pane has the whole width. The page is the only thing that scrolls (no pane and no timetable has a vertical scroll box; the timetable scrolls sideways only when there are many days, see item 7 for its day headers). Side by side, the pane with the form and the map is `sticky` and as high as the window, so the map stays in view while a long plan scrolls, and the map takes the height that is left. The rules that save and restore the width are plain functions in `src/components/planner-pane-sizes.ts` (`isSplit`, `readSavedSizes`, `loadSizes`, `storeSizes`): a width is saved only from the divider, and a pane dragged shut is never saved.
  10. _The map follows its pane._ `MapResizeController` (`src/components/MapResizeController.tsx`), a child of the map, watches the box of the map with a `ResizeObserver` and calls `invalidateSize` once for each frame, skipping a box whose width or height is 0. `getNumberedIcon(category, order)` in `src/components/map-pins.ts` is a second icon factory with its own cache, so that the pins of the selected day show the order of their stops (section 5.8). The map does not zoom with the mouse wheel until the user presses the "Wheel zoom" button in its corner (`MapWheelZoomToggle`, a child of `MapComponent`, `aria-pressed`, off at every load), so a page that scrolls over the map does not make it jump; the button changes the map in place with `scrollWheelZoom.enable()` and `disable()`. This applies to every map that uses `MapComponent` (the planner and the map of the place explorer, `MapExplorerCard`).
  11. _Feedback._ `sonner` (`src/components/ui/sonner.tsx`) shows the message "<place> removed." with an Undo action. The action works only while its own removal is still the top entry of the stack (`topEntry()` compared with the entry of the removal), so an old message never undoes a newer action.
- **Decisions that differ from the first idea:**
  - A drop on a place that is closed at that time, or outside the hour limits, is accepted and shows the warning of #67 on the block. The first idea refused it. The warning already exists and the hours and limits only advise, so the person decides.
  - The server still accepts any `HH:mm` and never reads the hour limits (US-E4-01 AC7 and AC8 stay true). The snap to 15 minutes is in the interface only. The only new check of the server is the one for `durationMinutes`.
  - The removal message is tied to its own removal (point 11). A message that is not tied to its removal could take back a newer action instead of the removal it names.
  - A same-day drop sends `{ visitTime }` only, not the day. It is still one request and one undo entry.
- **Alternatives considered:**
  - _A calendar library (FullCalendar, react-big-calendar):_ they bring a calendar model (weeks, months, events with dates), while the planner has days of a trip and a time of the day, and a second model of events would sit next to the stops. We would need an adapter between the two, and the styling and the keyboard behaviour would be the library's, not ours.
  - _`@dnd-kit/sortable` or the HTML5 drag and drop:_ the first one orders a list and has no notion of a time axis, the second has no keyboard and no touch support.
  - _Waiting for the server (the old behaviour):_ simplest, and the cause of the slowness that the team felt.
  - _Optimistic update with a library (React Query, SWR):_ it would add a dependency and a cache for one screen. The rules of the order are ours and must be the same on both sides, so the prediction is a call to them.
  - _Undo as a snapshot of the whole itinerary:_ it would overwrite changes made meanwhile by another tab or by the generator.
  - _Remounting the panes on a layout change:_ simpler, and it throws away the search text and the map view.
  - _A fixed-height group with a scroll box in each pane, and a vertical divider for the map below:_ it was built first. The map stayed a small stripe in a big box, there were scroll boxes in the middle of the page, and a vertical split needs a fixed height. Replaced by one page scroll, a sticky side pane and a stacked map.
- **Consequences:**
  - _Positive:_ a click or a drop shows its result at once. A request that fails leaves the screen as the server has it. The order rules exist once and are tested as pure functions (`stop-order.test.ts`, `timetable.test.ts`, `undo-stack.test.ts`, `duration.test.ts`). Undo needs no new route. The hook is step 1 of the refactoring of section 6.1, and `StopCard` and `TimeField` have their own file (part of step 3).
  - _Trade-offs:_ the interface can show a state that the server then refuses, and the person sees the stops jump back with a message. A failure drops the actions queued after it, including ones that would have worked. An undo of a removal is two requests (POST and PATCH), so it can half-apply: the stop is back but not in its place until the next read, and the message says so. Undo is a stack of the actions of this page: it is lost when the page is left or the itinerary is generated again. There are two visible entry points for undo (the button and the message) and a shortcut. The numbered pins can sit under a cluster badge at the default zoom, because the clustering ignores the number. `ItineraryEditor.tsx` is still 981 lines (section 6.1).
  - _Trade-offs (input):_ the timetable drag has a mouse sensor and a keyboard sensor only, no touch sensor: the planner is for the computer for now. The time field in the popover and the keys of the resize handle are the fallback without a pointer.
  - _Revisit:_ when the server should check hour limits (the existing tests of AC7 and AC8 and the generator would change), when a second person can edit the same trip (the queue assumes that this tab is the only writer, apart from the `reload` answer), or when the stops get more fields that a drag can change (add them to `UpdateStopBody` and to `RestoreBody`).

#### ADR-014: An itinerary leaves the app as a calendar file built by a pure function and as a printable page

- **Status:** Accepted and built in #101 (S16, Export to PDF or calendar).
- **Context:** US-S16-01 asks for two exports: a PDF with the days, stops and times, and an `.ics` file with one event for each timed stop. The issue leaves open what happens to the stops without a time (AC3). The app is on Vercel, where a server-side PDF needs a headless browser or a library that is heavy for a serverless function.
- **Decision:**
  1. _The calendar file is text built by a pure function._ `buildIcs({ trip, days, stops, now })` in `src/domain/itinerary/export-ics.ts` returns `{ ics, exported, skipped }`. It writes one `VEVENT` for each stop that has a visit time, with the place name as summary, the address as location and the position as `GEO`. The end is the start plus `durationMinutes`, or `defaultDurationMinutes(category)` (ADR-013) when the stop has none. It escapes the text and folds the lines at 75 bytes without splitting a multi-byte character, as RFC 5545 says. The times are floating local times, with no zone.
  2. _A stop without a time is left out of the calendar file_ (the team's answer to AC3). The page says how many (`ExportTripLinks`). The printable page shows every stop.
  3. _One route reads and sends it._ `GET /api/trips/[id]/export` (`src/app/api/trips/[id]/export/route.ts`) reads the trip of the logged-in user (404 for another user's trip, like every trip route), reads the stops with `listStops`, calls `buildIcs` and sends the file as `text/calendar` with a download name from `exportFileName(tripName)`.
  4. _The PDF is the print dialog of the browser._ `/trips/[id]/print` is a server page with the days and the stops in order, their times and durations. `PrintButton` calls `window.print()`, where "Save as PDF" is one of the printers. The site header and footer are `print:hidden`, and a `@media print` rule gives the page the light colours whatever the theme.
- **Alternatives considered:**
  - _A server-side PDF (a library such as pdfkit, or a headless browser):_ a dependency and a heavy serverless function for a page that the browser already prints, and the layout would be written twice.
  - _The `ical-generator` package:_ about 150 lines of our own code against a dependency, and the file has one fixed shape.
  - _All-day events for the stops without a time:_ they would fill the top of a calendar with things that have no hour. The person can still see them on the printed page.
  - _Events with a zone (`TZID` and a `VTIMEZONE` block):_ correct for a person who travels with the calendar, but the block is long and wrong in a subtle way when the zone rules change. The stored times are the wall-clock times of the city, so floating times keep them.
- **Consequences:**
  - _Positive:_ no new dependency and no new table. The rules live in a pure function that is tested without a server, and the route is a thin reader.
  - _Trade-offs:_ a floating time shows the same hour in any zone, so a person who opens the file in another zone sees the wall-clock time of the city, not the converted one. The PDF depends on the print dialog of the browser, so its look is the browser's. The file is a snapshot: a later change of the trip is not in a calendar that already imported it (the `UID` is the stop id, so importing again updates the same events).
  - _Revisit:_ when events must be fixed to an instant (add a `VTIMEZONE` block), when a server-side PDF is needed (e-mail, S14), or when reminders (S5) need the same events.

## 4. Future change scenarios: coupling, cohesion, and design decisions

A change scenario is a plausible future change. Each one is documented with a coupling analysis (strength,
distance, volatility), a cohesion analysis and an explicit design decision. One scenario is added at the end of
each iteration, and its decision is recorded as an ADR in [section 3.3](#33-architecture-decision-records-adrs).

| Scenario | Written at | Decision |
| -------- | ---------- | -------- |
| 1. Edit and delete a review (US-C2-01), section 4.1 below | End of Iteration 1 | [ADR-010](#adr-010-one-function-recomputes-the-stored-values-of-a-place) |
| 2. Save a place found on the map to a wishlist or bookmarks, section 4.2 below | End of Iteration 2 | [ADR-011](#adr-011-one-function-saves-a-place-found-on-the-map-and-the-rule-for-its-city-is-an-argument) |

The coupling analyses use the scales of the course (Khononov, _Balancing Coupling in Software Design_):

| Level | Distance (structural)                                                 | Level | Volatility (expected change)                         |
| ----- | --------------------------------------------------------------------- | ----- | ---------------------------------------------------- |
| D1    | Methods within the same class                                         | V1    | Very low: no foreseeable change, effectively frozen  |
| D2    | Different classes in the same package                                 | V2    | Low: changes are rare, about once a year or less     |
| D3    | Classes in different packages of the same top-level package           | V3    | Medium: changes several times a year                 |
| D4    | Classes in different top-level packages of the application            | V4    | High: changes about monthly or more often            |
| D5    | Classes in different libraries, modules or components                 |       |                                                      |

The strength levels, from the weakest, are contract, model, functional and intrusive coupling.

### 4.1. Scenario 1 — Edit and delete a review (Iteration 1)

#### Change scenario and design context

**The scenario.** US-C2-01 Edit and delete my review (MVP feature C2, issues #39, #40 and #41, planned for Iteration 2).
A user can change the rating, price level or text of their own review, or delete it. Acceptance criteria that
matter here:

- After an edit or a delete, the place's rating and price level are recalculated (AC1, AC2).
- When the only review of a place is deleted, the place has no rating and no price level (AC3).
- A visit survives the deletion of the review (AC5).

The story already states the rule: "Recalculation uses the same functions as US-C1-01". The change is plausible
because it is in the MVP, and it is sensitive because the rating and price rules change often (see "Volatility, from git" in the coupling analysis).

**The design at the end of Iteration 1.** A place stores three values that are derived from its reviews: `averageRating`, `reviewCount` and `priceLevel`
(the domain model marks them as derived, with a `/`). The rules are pure functions in [`src/domain/reviews/rating.ts`](../src/domain/reviews/rating.ts)
(`calculateAverageRating`, `calculatePlacePriceLevel`). The sequence that uses them, "load the reviews of the
place, apply the rules, write the three values", exists in these places:

| Where                                                                           | What it does                                                                                    |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `POST /api/reviews` ([`src/app/api/reviews/route.ts`](../src/app/api/reviews/route.ts))                            | Steps 5 and 6 of the handler, after creating the review                                         |
| [`prisma/seed.ts`](../prisma/seed.ts) (`recalculateRatings`)                                         | The same sequence for the demo data, because the seed writes reviews straight into the database |
| The migration of #37 ([`prisma/migrations/20261105190000_unique_review_per_user_and_place`](../prisma/migrations/20261105190000_unique_review_per_user_and_place)) | The average and the count again, in SQL, once                                                   |

Marking the place as visited (the other policy of the Review aggregate, see the EventStorming) is written inline
in the same handler. The decision of this scenario was built in Iteration 2 (see the status of [ADR-010](#adr-010-one-function-recomputes-the-stored-values-of-a-place)), so the post, edit and delete handlers and the seed now call the same two functions.

#### Coupling and cohesion analysis

**Coupling analysis.** The analysis uses Khononov's three dimensions on the scales of the course: strength (contract, model,
functional, intrusive), distance (D1 to D5) and volatility (V1 to V4). The "top-level packages" are `app`, `components`, `domain`,
`hooks`, `lib` and `types` under `src`, and `prisma` and `scripts` next to it.

**The relationships.**

| #   | Relationship                                                                         | Strength   | Distance | Volatility | Verdict           |
| --- | ------------------------------------------------------------------------------------ | ---------- | -------- | ---------- | ----------------- |
| R1  | `POST /api/reviews` and `prisma/seed.ts`                                             | Functional | D4       | V4         | Worth redesigning |
| R2  | `POST /api/reviews` and the functions of `rating.ts`                                 | Contract   | D4       | V4         | Balanced          |
| R3  | The SQL of the migration and `calculateAverageRating`                                | Functional | D5       | V1         | Tolerable         |
| R4  | The future edit and delete handlers and `POST /api/reviews`, if the steps are copied | Functional | D3       | V4         | Worth avoiding    |

**Evidence.**

- **R1. Strength:** both must know how the stored values of a place are derived from its reviews: which
  functions to apply, in which order, and which three columns to write. The formulas are shared, but the
  sequence is written twice, so a change of what is stored forces a change in both. That is functional coupling.
  **Distance:** `src/app/api/reviews/` and `prisma/` are different top-level packages (D4).
  **Volatility:** see "Volatility, from git" below (V4).
- **R2. Strength:** the route passes arrays of numbers and strings and gets a value back. Nothing else is
  shared, so it is contract coupling. The volatility of the rules is absorbed here, so the route does not change
  when a rule changes. Distance is D4 (`app` and `domain`), which is acceptable at this strength.
- **R3. Strength:** both must know the rule "mean of the ratings, rounded to one decimal, half up". The rule is
  written in TypeScript and in SQL, so it is functional coupling. **Distance:** a migration is not source code of
  the application (D5). **Volatility:** an applied migration never changes (V1). The product of the three is
  low, because the relationship is strong and far but frozen.
- **R4.** If the sequence is copied into the two new handlers, three handlers must change together whenever
  the stored values change. They sit in `app/api/reviews` and `app/api/reviews/[id]` (D3). The rules are V4, so
  this is the relationship that would hurt most, and it does not exist yet, as it is the scenario.

**Volatility, from git.**

The rules behind the stored values changed five times between 2 and 5 Nov 2026 (`rating.ts`): the rating score
(#107, 2 Nov), a place without a price is unknown (#17, 3 Nov), the weight of the score from 3 to 6, rounding
half up, and a free place stays free until two reviews say it is paid (all 5 Nov). The reviews route changed
five times in the same days. That is more than once a month, so V4.

**Cohesion analysis.** The handler `POST /api/reviews` runs seven steps, in sequence: authenticate, validate the input,
create the place if it was found on the map, refuse a second review, create the review, mark the place visited,
recompute the three stored values. The steps are sequential (the output of one is the input of the next), but
they belong to two components of the component diagram. Creating the review is Reviews. Ingesting the place,
marking it visited and recomputing its values are policies of the Place aggregate, owned by Place
Catalog. The diagram says "Reviews calls Place Catalog", but in the code one function does both. Cohesion is
therefore low at the level of the component, and edit and delete would repeat the steps that are not about reviews.

`rating.ts` is cohesive around the price level and the rating of a review (average, mode, score), but it
also holds the formatting of a price level for the screen (`formatPriceLevel`) and the cost points of a trip
(`calculateAverageCostPoints`, used by the itinerary). It is a candidate to split later. It is not part of this
decision, because splitting it would not reduce the copies of the sequence.

#### Alternatives, decision, and consequences

**Options.**

| Option                                                                   | Effect on strength, distance, volatility                                                                        | Cost                                                                                         |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| A. Do nothing: copy the steps into the edit and delete handlers          | Functional coupling between four writers (R4 and R1), V4                                                        | Cheapest now, most expensive at each rule change                                             |
| B. One function that recomputes the three values, called by every writer | Functional becomes contract: each caller knows only "this place changed". V4 stays but is absorbed in one place | One module and one level of indirection                                                      |
| C. Compute the values in the database (trigger or view)                  | Moves a volatile rule into SQL, far from the tested domain code (D5), harder to test                            | A new technology for the rules, migrations on every rule change                              |
| D. Stop storing the values and compute them on read                      | Removes the sequence entirely                                                                                   | Every list, ranking and filter aggregates the reviews of thousands of places on each request |

**Decision.** Option B ([ADR-010](#adr-010-one-function-recomputes-the-stored-values-of-a-place)). One function in [`src/lib/place-stats.ts`](../src/lib/place-stats.ts) recomputes the three stored values of a place:
`refreshPlaceStats(db, placeId)`. Next to it, `markPlaceVisited(db, userId, placeId)` holds the visit policy.
The post handler, the future edit and delete handlers and the seed call them, passing their database client.
The formulas stay where they are, in `src/domain/reviews/rating.ts`, which stays pure and free of the database.

The change is made when US-C2-01 is built, in Iteration 2, as its first step, so that edit and delete never
contain a copy.

Before and after:

![Before the decision](design/change-scenario-1-before.png)

![After the decision](design/change-scenario-1-after.png)

**Why this is better balanced, not only more decoupled.**

- **Strength:** R1 and R4 go from functional to contract. The callers no longer know which functions to apply
  or which columns hold the values.
- **Distance:** it does not change. Callers stay where they are, and the knowledge now lives in one place, so
  the distance a change has to travel is one file.
- **Volatility:** it does not change. The rules still change often, but a change touches `rating.ts` and, if
  the stored values change, `place-stats.ts`, and nothing else.
- **Cohesion:** the policies of the Place aggregate leave the review handler, so the handler does what the
  Reviews component is for. The code follows the component diagram.

**Costs and risks.**

- One more module and one more level of indirection to read.
- Two requests that arrive together would compute from a stale list of reviews, and the last one to finish
  would store a wrong rating until the next change (found by calling the endpoints in parallel against a local
  database). The function locks the row of the place at its start, inside the transaction of each writer, so
  the second request waits and then reads what the first one saved. The lock is in one place because the new
  module is.
- The function needs the database, so it is tested with a database or with a fake client, not as a pure
  function.

**When to revisit.**

- The stored values are no longer enough (for example the rating score must be stored) and the function grows.
  If it must run for thousands of places at once, option D or a scheduled job becomes worth discussing.
- `rating.ts` keeps growing with unrelated rules and must be split (see the cohesion analysis above).

### 4.2. Scenario 2 — Save a place found on the map (Iteration 2)

#### Change scenario and design context

**The scenario.** A user finds a place on the map or in the search, one that the catalog does not have yet, and wants to put it on
the wishlist or to bookmark it, without writing a review first (an extension of US-D1-01, saved places, not yet a story of its
own). The saved places API takes the id of a catalog place only, so such a place needs a `Place` row before it can be
saved. The same step already exists in two features: a place found on the map is saved to the catalog when it is reviewed and when
it is added to a trip. The wishlist would be the third, and a second source of places beside OpenStreetMap, which the component
diagram already allows for (the places data source is an external system), would make every one of them change at once.
All of these touch the same knowledge: how a place found on the map becomes a `Place`. The change is plausible because
reviewing, planning and saving are the three things a user does with a place, and it is sensitive because the rules of that
step are volatile.

**The design today.** Two handlers turn a place from the map into a `Place` row, each with its own copy of the sequence:

| Where                                    | How a place from the map is saved                                                                                                                                                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/reviews` ([`route.ts`](../src/app/api/reviews/route.ts), about 80 lines)     | Before the review. City: the first city whose name contains "Porto", created if it does not exist. A missing position becomes the centre of Porto. The position is not checked. Name, address and category fall back to defaults. No handling of two requests creating the same place. |
| `POST /api/trips/[id]/stops` ([`route.ts`](../src/app/api/trips/[id]/stops/route.ts), about 60 lines) | After the stop is accepted, so a refusal saves nothing (#60). City: the city of the trip, and only if the position is inside its area ([`city-areas.ts`](../src/domain/osm/city-areas.ts)). The data is checked by `parseDiscoveredPlace`. A lost race on the unique OpenStreetMap id answers 409. |

**Update, 3 December.** The table above is the state when the scenario was written (19 Nov). PR #197 (2 Dec) changed the first row: the reviews route now
checks the data with `parseDiscoveredPlace`, takes the city whose area holds the position (`cityContaining`), refuses a place outside Porto, Paris
and Berlin, and saves the place in the transaction of the review with an insert that skips duplicates. The Porto assignment is gone, so the evidence of the
drift is smaller. The functional coupling of R1 is not: each route still has its own sequence (look up, check, find the city, insert), and now the
two rules for the city are written in two different forms. The decision (ADR-011) is therefore unchanged. #171 built it (see the implementation status of section 6.3).

Both write `source = LAZY_OSM`, set the price baseline with `osmPriceLevelOf` and reuse a place that has the same OpenStreetMap
id. The two rules differ, and neither is the one that the story S19 (live discovery) asks for, "the nearest city
of the catalog". The copies have already drifted, as a rule written twice tends to do (ADR-002 records the
Porto assignment of reviews as a known limitation). The import script and the seed also create
places, but from snapshot files, in bulk and with `source = IMPORTED`. It is a different path, outside this scenario. One change shows
the cost of the copies. The column `osmPriceLevel` (#157) had to be written in both handlers, in separate commits, and in the
import, the seed and the backfill script.

#### Coupling and cohesion analysis

**Coupling analysis.** The scales are the same as in section 4.1: strength (contract, model, functional, intrusive), distance D1 to D5
(D3 is another package under the same top-level package, D4 another top-level package) and volatility V1 to V4.

**The relationships.**

| #   | Relationship                                                                                       | Strength   | Distance | Volatility | Verdict           |
| --- | -------------------------------------------------------------------------------------------------- | ---------- | -------- | ---------- | ----------------- |
| R1  | `POST /api/reviews` and `POST /api/trips/[id]/stops`                                               | Functional | D3       | V4         | Worth redesigning |
| R2  | Both routes and [`src/domain/osm/osm.ts`](../src/domain/osm/osm.ts) (`osmIdFromDiscoveredPlaceId`, `osmPriceLevelOf`)          | Contract   | D4       | V3         | Balanced          |
| R3  | `POST /api/trips/[id]/stops` and `parseDiscoveredPlace` ([`src/domain/osm/discovered-place.ts`](../src/domain/osm/discovered-place.ts))     | Model      | D4       | V3         | Tolerable         |
| R4  | A future saved-places handler and the two routes, if the steps are copied again                    | Functional | D3       | V4         | Worth avoiding    |

**Evidence.**

- **R1. Strength:** both must know how the data sent by the browser becomes a row of `Place`: the id of the place is its
  OpenStreetMap id, the origin is `LAZY_OSM`, the price baseline is kept apart from the reviews, an existing place with the same
  OpenStreetMap id is reused, and a city is chosen. No code is shared: the rule is written twice, so this is functional coupling
  (if the copies were removed, both sides would still have to change together). The two copies already disagree on the city,
  which shows that copies drift. **Distance:** `src/app/api/reviews` and `src/app/api/trips/[id]/stops` are different
  packages under the top-level package `app` (D3), and they belong to two components, Reviews and Trip Planner.
  **Volatility:** counted on the lines of the place-creation block only, not on the whole files (git). The block of the reviews
  route changed 6 times between 1 and 19 Nov 2026, and the block of the stops route 4 times since it was written on 18 Nov.
  Most of those changes are about knowledge that belongs here: the price rule (#17, #38, #40) and the format of the id. Four of the
  six in the reviews route came in the first week, while those stories were reworked, and two followed (12 and 19 Nov), about one
  a week. The next changes are already in the backlog: the rule for the city (S19, AC2), another attribute from OpenStreetMap
  (ticket prices, S11) and the wishlist. That is monthly or more often: V4. The history alone, with the first week counted as
  one rework, would be closer to V3. The stories to come keep it at V4.
- **R2. Strength:** the routes pass a string or a price level and get a value back (`"node/123"` or `null`, `"FREE"` or `null`).
  They do not know the format of the id. That is contract coupling, and it absorbs the volatility of the rules behind it.
  **Volatility:** counted on these two functions only (git), not on the 398 lines of `osm.ts`. `osmIdFromDiscoveredPlaceId`
  changed twice, both on 3 Nov, and `osmPriceLevelOf` was written on 3 Nov and changed once, on 19 Nov (#40): V3.
  **Distance:** `app` and `domain` (D4), acceptable at this strength and at this volatility.
- **R3. Strength:** the stops route spreads the object returned by `parseDiscoveredPlace` into `place.create`
  (`...discovered`), so it must know the fields of `DiscoveredPlace`, which are columns of `Place`: model coupling.
  **Distance:** `app` and `domain` (D4). **Volatility:** the type is new, but it follows the columns of `Place`, which got a
  new one on 19 Nov (#157) and a time zone on `City` on 12 Nov: several times in a few weeks, V3. Until #197 (2 Dec) the reviews route
  did not use `parseDiscoveredPlace` at all. It read the same fields by hand.
- **R4.** If saving a place from the map to a wishlist copies the steps, three handlers must change together whenever the rule
  changes. They would sit in `app/api/reviews`, `app/api/trips/[id]/stops` and `app/api/saved-places` (D3), and the rule is V4.
  The relationship does not exist yet, as it is the scenario.

**Cohesion analysis.** The component diagram says that Place Catalog owns the `Place` aggregate and that Reviews and Trip Planner
call it. The code says that Place Catalog owns none of the creation, because Reviews and Trip Planner call `prisma.place.create`
themselves. In the reviews handler about 80 lines (from "On-the-fly ingestion" to the 404) are about places, not about
reviews, and they run before the first rule of the review itself. In the stops handler the lookup by id and by OpenStreetMap
id, the parsing and the creation sit inside the same transaction callback as the ordering of the stops, which is what this
handler is for (`stop-order.ts`). The sequence is the same, but it is written in two components that are not the owner. Cohesion is low at
the level of the component, and a third copy would make it lower. `discovered-place.ts` is cohesive (it checks the data of a place of
the map and nothing else), so it is the natural place for the shared part to grow.

#### Alternatives, decision, and consequences

**Options.**

| Option                                                                                                  | Effect on strength, distance, volatility                                                                                         | Cost                                                                                                                  |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| A. Do nothing: copy the steps into the saved places route and fix the city of reviews on its own         | Functional coupling between three writers (R1 and R4), V4. The copies keep drifting                                              | Cheapest now, most expensive at each change of the rule                                                               |
| B. One function in Place Catalog that saves a place from the map. The rule for its city is an argument (a Strategy, as a function) | Functional becomes contract: a caller says "this place, with this city rule". V4 stays but is absorbed in one place         | One module, one level of indirection, and two small functions for the two city rules                                  |
| C. A separate endpoint "save a place from the map" that the browser calls before the review, the stop or the saved place | One writer, but the place is saved before the caller has accepted its request                                                | Breaks the rule of #60 that a refusal saves nothing (orphan places), needs two requests, and puts the order of the steps in the browser |
| D. An abstract class with a Template Method and one subclass per caller                                  | Removes the copies, in the form of a class hierarchy                                                                              | The code base uses functions and modules, not classes, and the callers differ in two things only, which arguments say more simply than subclasses |

**Decision.** Option B ([ADR-011](#adr-011-one-function-saves-a-place-found-on-the-map-and-the-rule-for-its-city-is-an-argument)). In two steps, because a refusal must save nothing:

1. `parseDiscoveredPlace(placeId, raw, cityRule)` in `src/domain/osm/discovered-place.ts` stays pure. It checks the data, asks
   the city rule where the place goes, and returns the place with its city, or a refusal.
2. `saveDiscoveredPlace(db, discovered)` in the new `src/lib/discovered-places.ts`, next to `place-stats.ts`, inserts the place
   in the city that the rule chose (ignoring duplicates, then reading back the place with its OpenStreetMap id or its id) with
   `source = LAZY_OSM` and the price baseline, and returns it. The caller calls it after its own checks: the stop is accepted,
   the review is not a duplicate, the saved place is not saved yet. A first function of the same file, `findCatalogPlace(db, placeId)`,
   finds a place that the catalog already has, by its id or its OpenStreetMap id, so the caller knows whether it has a place to parse.

A city rule is a function from a position to a city or a refusal. There are two, in the new `src/domain/osm/city-rules.ts`:
`cityOfTrip(cityId)`, the rule the stops route uses (the city of the trip, if the position is inside its area), and
`cityByArea`, the rule the reviews route uses since #197 (the city whose area holds the position, and a refusal outside the three
cities). `nearestCity(cities)`, the rule that S19 first asked for, was dropped on 14 Dec 2026: the nearest city would save a place of
Lisbon in Porto, and a place in Maia, outside the area of Porto, could not be added to a Porto trip. A new rule can still be added
in the same file, and `parseDiscoveredPlace`, `saveDiscoveredPlace` and the routes will not change. The reviews route and, later, the saved places route pass `cityByArea`,
the stops route passes `cityOfTrip`. The change was made with the first story that needs it (#171, under S19), so that no
third copy is ever written.

**The pattern, in the course's terms.** The two callers need the same behaviour and differ in how the city is chosen.
Without a design, that difference becomes a flag inside the function (`if (tripId) … else …`), which the course calls the "flag-based approach": each
new caller adds a case, and the function has to be edited every time. The Strategy pattern captures the varying part
separately and plugs it in. In TypeScript the strategy is a function, which is the idiom of this code base (CUPID: idiomatic).

| Pattern role           | In this design                                           | Explanation                                                                      |
| ---------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Strategy (interface)   | The type `CityRule`: position in, city or refusal out    | One signature, so any rule can be plugged in                                     |
| Concrete strategy A    | `cityOfTrip(cityId)` in `city-rules.ts`                  | The city of the trip, if the position is inside its area (a trip never holds a place of another city) |
| Concrete strategy B    | `cityByArea` in `city-rules.ts`                          | The city whose area holds the position, also the rule of S19 (`nearestCity` was dropped) |
| Context                | `parseDiscoveredPlace`                                   | Validates the data and delegates the choice of the city to the rule it is given  |
| Client                 | The route handlers (two today, the third is planned)     | Each one chooses the rule and decides when to save                               |

Template Method was considered and not used (option D): it would put the steps in an abstract class and let each caller
override the city, but the callers do not need to inherit anything, and a function with one argument is smaller than a class
with three subclasses.

Before and after:

![Before the decision](design/change-scenario-2-before.png)

![After the decision](design/change-scenario-2-after.png)

**Why this is better balanced, not only more decoupled.**

- **Strength:** R1 and R4 go from functional to contract, because the callers no longer know the columns of `Place`, the origin, the
  price baseline or how to reuse a place by its OpenStreetMap id. R3 disappears, because the route no longer builds the data
  of `place.create`.
- **Distance:** it does not change. Callers stay in `app`, and the knowledge now lives in Place Catalog, so the distance a change has to travel
  is one module.
- **Volatility:** it does not change. The rule for the city is still V4, but it now changes in `city-rules.ts` and nowhere else.
- **Cohesion:** the creation of a `Place` moves to its owner, the reviews handler loses about 80 lines that are not about
  reviews, and the stops handler keeps only what is about stops.

**Costs and risks.**

- One more module and one more level of indirection, and two small rules to test (one with a list of cities).
- The behaviour of the routes does not change: the reviews route keeps the city whose area holds the place (#197 replaced Porto with that), now as the rule
  `cityByArea`. S19 said "the nearest city that is in the catalog" and did not say what to do with a place that is far from every city. It was decided on 14 Dec 2026
  to keep `cityByArea` and refuse such a place.
- The reviews handler must save the place inside the transaction of the review, as the stops handler already does, so that a
  refused review saves no place (done in #197).
- Two users who save the same new place at the same moment race on the unique OpenStreetMap id. When the scenario was written the stops route answered 409 and the
  reviews route had no handling for it (not tested against the running app); since #197 the reviews route skips the duplicate insert. The function inserts the place ignoring duplicates (`ON CONFLICT DO NOTHING`) and then reads it, because a plain
  insert that fails would abort the transaction of the caller (checked on the local database). The second request then gets the place
  that the first one saved.

**When to revisit.**

- A second source of places beside OpenStreetMap: `parseDiscoveredPlace` is the only code that knows the OpenStreetMap payload
  (it plays the role of an adapter), but `Place.osmId` and `source = LAZY_OSM` carry the name of the provider. The model would
  need a provider and an external id then.
- With more than two city rules, or rules that need data, `CityRule` would receive the data, or the rules would become a small registry.
- If the import script and the seed ever need the same checks, they can call `saveDiscoveredPlace`.

## 5. Existing design pattern instances

Pattern instances found in the code at the end of Iteration 4 (checked on 17 Dec 2026). Sections 5.1 and 5.2 were written in
Iteration 3 and sections 5.3 to 5.8 are new. The patterns are those of the
Design Patterns book (Gamma et al.). The code is written with functions and React components rather than
classes, so here a "class" of a pattern is a module, a function or a component. The mapping tables name each one.

### 5.1. One check of the caller for every endpoint — Facade

#### Problem in context

Every endpoint that reads or changes a person's own data (trips, stops, itinerary settings, reviews, saved
places, visits) has to answer the same three questions before it does anything: who is calling (the session
cookie, read through Better Auth, ADR-009), whether the request may change data at all (a request that changes
data must come from the site itself, US-A1-02 AC4), and what to answer when one of them fails (401 or 403 with a
message the page can show). The three pieces live in different places: the authentication library, the access
policy in the domain, and the Web `Response`. There are 28 calls in 15 route files (36 handlers in all, the rest are public). If each handler asked the
three pieces itself, the order of the checks, the status codes and the messages would be repeated 28 times. A change
to any of them would touch every handler, and a handler that skipped one check would open a hole that the others do
not have.

#### The pattern: selection and implementation

**Pattern and rationale.** Facade: one simple entry point in front of a subsystem that the clients would otherwise
have to drive step by step. A handler calls `requireUser(request)` and gets either the user or the response to send
back. It never touches the session API or the access policy. The facade does not add rules of its own: the rules
stay in `decideAccess`, which is pure and tested without the authentication library.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Facade | [`requireUser`](../src/lib/guard.ts) in `src/lib/guard.ts` | Reads the session, asks the policy, builds the refusal. Returns a tagged result: `{ ok: true, user }` or `{ ok: false, response }`. |
| Subsystem classes | `auth.api.getSession` ([`src/lib/auth.ts`](../src/lib/auth.ts)), [`decideAccess`](../src/domain/identity/access.ts), [`isAllowedOrigin`](../src/domain/identity/origin.ts), `Response.json` | The session comes only from the cookie, never from the body. The policy decides 403 (wrong origin on a request that changes data) before 401 (not logged in). |
| Clients | The handlers of `src/app/api/` for trips, stops, itinerary, reviews and helpful votes, saved places, lists and visits, e.g. [`src/app/api/trips/[id]/route.ts`](../src/app/api/trips/[id]/route.ts) | Each starts with `const guard = await requireUser(request); if (!guard.ok) return guard.response;` and uses `guard.user.id` as the owner. |

**Illustration:**

![Facade: requireUser](design/pattern-facade-guard.png)

#### Consequences and alternatives

- _Benefits:_ the origin rule is written once in the policy and every endpoint applies it. The user id always
  comes from the same place, which is what the ownership checks of trips and reviews rely on. The route tests replace
  one module (`vi.mock("@/lib/guard")`, in 14 test files) instead of the authentication library.
- _Costs and limits:_ the pages that render on the server (`/`, `/places/[id]`, `/trips`, `/trips/[id]`, `/my-places`,
  `/visited`) still call `auth.api.getSession` directly, because they redirect to the login page or show the page to a
  visitor instead of answering 401. So the
  facade covers the API, not the whole app. A second function for pages (`requireUserOrRedirect`) would close that
  gap. A handler can still forget to call the facade, and nothing forces it.
- _Alternative: Next.js middleware_ in front of `/api/*`. It would make forgetting impossible, but the middleware
  cannot hand the user to the handler without reading the session a second time, it runs for public endpoints too
  (places, OSM search) and needs a list of exceptions, and the 401 and 403 rules would move away from the handlers
  that are tested with them. _Alternative: a wrapper_ `withUser(handler)` (a Decorator of the handler) gives the same
  single entry point with less code per handler, but each route is less direct to read. It is a reasonable next
  step if more endpoints are added.

### 5.2. Every save button on a page shows the same saved state — Observer

#### Problem in context

A place can be saved to the wishlist or bookmarked (US-D1-01) from many places of the interface: each row of the
ranking table, each card, the popup of each map pin and the place page. The My places page and the Saved tab of the
planner list the saved places and can remove them. On the home page the same place often has two buttons on screen at
once (its row and its open popup). They must agree. Saving from the popup must change the row at once, a removal
on My places must remove the entry from the list, and while a request is running both buttons must show that it is
busy and refuse a second click. If each button kept its own state and asked the server itself, the page would make
one request per button and the buttons would disagree after any change.

#### The pattern: selection and implementation

**Pattern and rationale.** Observer: one subject holds the state and notifies every dependent object when it
changes, so the dependents do not know about each other. `SavedPlacesProvider` loads the saved places once per page,
applies every change through a pure reducer, and publishes the result. Each button or list subscribes with
`useSavedPlaces()` and reads `isSaved` and `isPending`. React's context is the notification mechanism: a change
of the published value re-renders the subscribers. The design decision is the single subject with its rules, not
the mechanism.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Subject | [`SavedPlacesProvider`](../src/components/SavedPlacesProvider.tsx) | Holds `SavedPlacesState` (status, saved entries, pending changes, message). `toggle` and `reload` are the only ways to change it. |
| State and its rules | [`savedPlacesReducer`](../src/domain/saved-places/saved-places.ts) in the domain | Pure: `change-started` applies the change at once (optimistic), `change-done` keeps it, `change-failed` undoes it and sets the message. |
| attach / getState | `useSavedPlaces()` | A component subscribes by calling it. It returns null outside a provider, so a button renders nothing there. |
| Concrete observers | [`SavePlaceButtons`](../src/components/SavePlaceButtons.tsx) (table, cards, map popup, place page), [`MyPlacesView`](../src/components/MyPlacesView.tsx), [`PlannerSavedPlaces`](../src/components/PlannerSavedPlaces.tsx) | Each reads the state it shows and calls `toggle`, which answers whether the change was made. None of them calls the API. |
| Second subject | [`SavedListsProvider`](../src/components/SavedListsProvider.tsx) | Holds the lists of the user, the places of each list and the changes that are running (US-D2-01, US-D2-02). Its rules are the pure [`savedListsReducer`](../src/domain/saved-places/saved-lists.ts). It is also an observer of the first subject: a place that the page saw bookmarked and no longer sees leaves every list, and a list entry is sent only when the bookmark is not still being sent. |
| attach / getState (lists) | `useSavedLists()` | Returns null outside a provider, so the buttons of the lists render nothing there (the trip planner). |
| Observers of the lists | [`SavedListsPanel`](../src/components/SavedListsPanel.tsx), [`AddToListButton`](../src/components/AddToListButton.tsx), [`AddToListMenu`](../src/components/AddToListMenu.tsx), and `SavePlaceButtons`, which opens the menu when a place is bookmarked | They read the lists and the entries and call `addPlace` and `removePlace`. The answer of an entries request is dropped when a newer request or a change has come after it. |
| notify | A new context value after each dispatch | Every subscriber re-renders with the same state. |

**Illustration:**

![Observer: saved places](design/pattern-observer-saved-places.png)

#### Consequences and alternatives

- _Benefits:_ one request per page instead of one per button. Two buttons for the same place always agree, even
  while a change is pending. A failed save is undone in every button at once and explained once. The rules are in a
  pure reducer with unit tests.
- _Costs and limits:_ every subscriber re-renders on every change, including the rows of other places. With a page
  of 20 rows this is not visible. With hundreds of pins it could be, and the context would then have to be split per
  place, or replaced by a store with selectors. The state is per page: another tab does not see a change until it reloads.
- _Alternative: each button fetches and keeps its own state:_ simple, but it is exactly the disagreement described
  above, with one request per button. _Alternative: a global store library_ (Redux, Zustand): the same pattern
  with selectors, but a new dependency for one list is not justified at this size.

### 5.3. The generation is given the algorithm that plans the days — Strategy

#### Problem in context

The Generate itinerary button (US-E8-01, #76) does a fixed series of steps: check the request, choose the places the
generator may use (the wishlist and the best rated places of the chosen types), ask the question when the trip
already has stops, plan the days, replace the stops and save the settings, all in one database transaction. Only
the planning of the days is likely to change. The generator of #74 was written by another person and
changed its signature while the button was being built (it takes constraints and places, and answers with stops
that have a start minute). The backlog had the next changes, the opening hours of the places (#75, built on 15 Dec) and,
later, real travel times from a routing service (Stretch). If the button called the generator directly, every one
of those changes would reach the endpoint, the choice of places and their tests.

#### The pattern: selection and implementation

**Pattern and rationale.** In a Strategy the part that changes is a function behind one type, and the code that uses it
receives it as an argument instead of importing it. `generateAndSaveItinerary` does everything around the plan and
calls `options.generate(request, candidates)`. It does not know how the days are planned.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Strategy (interface) | `PlanGenerator` in [`src/domain/itinerary/generation-plan.ts`](../src/domain/itinerary/generation-plan.ts) | A function type: a `PlanRequest` (the date of each day, budget level, hour limits) and the candidate places in, the planned days with `"HH:mm"` times out. Written in the language of the trip, so it holds no type of the generator. |
| Concrete strategy | [`runGenerator`](../src/lib/run-generator.ts) in `src/lib/run-generator.ts` | Translates the request into the constraints of [`generateItinerary`](../src/domain/itinerary/itinerary.ts) (the five phases of a day: sights, lunch, sights, dinner, bars) and reads the plan back as days and times. The only file that knows the shape of the algorithm. |
| Context | [`generateAndSaveItinerary`](../src/lib/generate-itinerary.ts) in `src/lib/generate-itinerary.ts` | Picks the candidates, asks the question, saves the result. Holds the strategy in `options.generate`. |
| Client | [`POST /api/trips/[id]/generate`](../src/app/api/trips/[id]/generate/route.ts) | Chooses the strategy: it passes `generate: runGenerator`. |
| Other concrete strategies | The fakes of `generate-itinerary.test.ts` | A test passes a function that returns a fixed plan, so the saving and the question are tested without the real algorithm. |

**Illustration:**

![Strategy: the generator](design/pattern-strategy-generator.png)

#### Consequences and alternatives

- _Benefits:_ when #211 changed the generator, only `run-generator.ts` and its test
  changed (commit 8537a66): the endpoint, the choice of candidates and the transaction stayed as they were. The context is
  tested with a fake in a few lines. The opening hours of #75 were added inside the strategy the same way: the endpoint, the
  choice of candidates and the transaction did not change. The request did change, because the hours depend on the
  weekday: `PlanRequest` has `dayDates` instead of the number of days, so the context passes the date of each day
  (a few lines of `generate-itinerary.ts`) and the strategy passes the hours of each place to the algorithm.
- _Costs and limits:_ there is one strategy in production, so for now the flexibility is paid for and used only by the
  tests. The strategy is also the only place that copies each field of a candidate into the algorithm's own type. In #75
  the first version forgot to copy `openingHours` there: the field is optional in the algorithm, so the compiler did not
  complain, and the tests of the algorithm passed. The review found it by running a generation on the data of Porto, and
  a test of `runGenerator` now covers it. The type is synchronous, so real travel times from a routing service would need `Promise<PlannedDay[]>` and the
  context would have to wait for it inside the transaction. The route chooses the strategy, and the person has no way
  to ask for another algorithm. The strategy answers only the days, so the wishlist places that fit no day are worked out
  by the context, which compares the candidates with the stops (`leftOut` in `generate-itinerary.ts`, shown to the person after
  a generation, #216). If the strategy answered the places it left out, the context would not repeat that reasoning.
- _Alternative: call `generateItinerary` from the context:_ one file less, but the endpoint would depend on the
  generator's types, which changed once already. _Alternative: a class hierarchy_ (`PlanGenerator` as an abstract
  class): the same flexibility with more code, and the project writes its domain as functions.

### 5.4. OpenStreetMap vocabulary stays at the border — Adapter

#### Problem in context

OpenStreetMap describes a place with free tags (`tourism=museum`, `fee=yes`, `charge="5 EUR"`, `opening_hours`) and
Nominatim answers with another format (`display_name`, `extratags`, `address`). The domain speaks of a
`PlaceCategory`, a `PriceLevel`, a name, an address and coordinates. Five parts of the system need the translation: the import and
backfill scripts, the live discovery on the map, the search outside the catalog, the review of a place found on the map and the
addition of such a place to a trip. If each part read the tags, the rule that a museum is a museum, or that a
place with `fee=no` is free, would exist five times and would change five times when OpenStreetMap or the product changes.

#### The pattern: selection and implementation

**Pattern and rationale.** An Adapter is a class (here, a module of functions) that converts the interface of an existing
component into the one the clients expect. The adaptee is the format of OpenStreetMap and Nominatim, which we do not
control. The target is the types of the domain. Nothing past the adapter sees a tag.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Target | `PlaceCategory`, `PriceLevel`, `OsmSearchResult`, `ImportedPlace`, `DiscoveredPlace` | What the rest of the application understands. |
| Adapter | [`src/domain/osm/osm.ts`](../src/domain/osm/osm.ts): `mapOsmCategory`, `mapOsmPriceLevel`, `osmChargeFromTags`, `parseCharge`, `openingHoursFromTags`, `parseNominatimResult`, `placeFromNominatim` | Pure functions from tags and raw items to domain values. They reject what they cannot translate (`null`) instead of guessing. |
| Second adapter, for input from the browser | [`parseDiscoveredPlace`](../src/domain/osm/discovered-place.ts) | Validates the place that the page sends (a place found on the map) and builds the domain value with the rule for its city. |
| Adaptee | The `OsmTags` and `NominatimRawItem` formats | Defined in the same file as the types that describe what we read. |
| Clients | `prisma/seed.ts`, the scripts of `scripts/`, the routes `/api/osm`, `/api/osm/search`, `/api/reviews`, `/api/trips/[id]/stops`, and the place page | Eleven of the thirteen files that import the adapter. The other two are the components that use `discoveredPlaceId`. |

**Illustration:**

![Adapter: OpenStreetMap](design/pattern-adapter-osm.png)

#### Consequences and alternatives

- _Benefits:_ the ticket price of #202 touched one function (`osmChargeFromTags`) plus the clients that store it. A new
  tag is one test of a pure function. The functions need no network and no database, which is why they are tested as
  plain unit tests.
- _Costs and limits:_ it is a module of functions with the types of the adaptee next to the adapter, so a
  second source of places (another service than OpenStreetMap) would need a common interface that does not exist yet.
  The file has 510 lines and groups several jobs (tags, Nominatim, addresses, grids for the import), a Divergent
  Change like the one of section 6.2. Two components (`PlaceExplorer` and `ItineraryEditor`) import `discoveredPlaceId` from it in the browser, so the
  border of the adapter is not only the server.
- _Alternative: a class per source_ (`OverpassSource`, `NominatimSource`) implementing one `PlaceSource` interface:
  the right shape if a second provider is ever added (ADR-002 keeps the door open). With one provider it would be an abstraction without a
  second implementation.

### 5.5. One database client for the server — Singleton

#### Problem in context

Every route handler, server page and script that reads or writes data needs the database client. A `PrismaClient`
keeps a pool of connections to PostgreSQL. In development Next.js reloads the modules at every save, so a
client created at the top of a module would open a new pool each time, until the database refuses connections. On
Vercel each server instance has a small number of connections to share (ADR-007, a pooled connection on Neon).

#### The pattern: selection and implementation

**Pattern and rationale.** A Singleton is a class that has one instance, which the others reach at a known point. In
TypeScript the module system gives most of it. The module `src/lib/prisma.ts` is evaluated once per process and its
export is the one instance. The only extra piece is for development, where the instance is also kept on `global`,
because a hot reload creates the module again but not `global`.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Singleton | `prisma` in [`src/lib/prisma.ts`](../src/lib/prisma.ts) | `globalForPrisma.prisma \|\| new PrismaClient(...)`, so a second evaluation reuses the first instance. |
| Access point | `import { prisma } from "@/lib/prisma"` | Imported by 25 files that are not tests: the route handlers, the server pages and two modules of `src/lib`. |
| Clients | The route handlers, the server pages, `src/lib/auth.ts` and `src/lib/register-rate-limit.ts` | They call `prisma` directly. The seed and the scripts run as separate processes and create their own `PrismaClient`. |

**Illustration:**

![Singleton: prisma](design/pattern-singleton-prisma.png)

#### Consequences and alternatives

- _Benefits:_ one pool for the process, no exhausted connections in development, and nothing to pass around.
- _Costs and limits:_ a hidden global dependency. The code that imports `prisma` cannot be given another database,
  so 26 test files replace the whole module with `vi.mock("@/lib/prisma")`. The domain code avoids the problem
  in the other direction: `refreshPlaceStats` and `markPlaceVisited` (`src/lib/place-stats.ts`, ADR-010) receive a
  `DatabaseClient` as an argument, so they run inside a transaction and are tested with a fake. The route handlers do
  not follow that rule. The singleton is also per process: with several instances each one has its own pool,
  so the total number of connections still has to be limited on the database side.
- _Alternative: pass the client in_ (dependency injection from the route to every function). It is explicit and
  testable, and it is what the `DatabaseClient` argument already does inside `src/lib`, but it would add a parameter to
  every handler. _Alternative: create the client in each handler._ Not viable, for the reason above.

### 5.6. The map is loaded only where it can run — Virtual Proxy

#### Problem in context

Three pages show a map: the home page, the trip planner and the page of a place. The map is Leaflet (479 lines in
`MapComponent.tsx`, plus the library), and Leaflet reads `window` as soon as it is imported. Next.js renders the pages
on the server first, where `window` does not exist, so a page that imported the map directly would fail to render.
The library is also large, and a page without a map should not load it. The pages need a map that they can use like any other
component, without knowing that it exists only in the browser and arrives late, and the first paint must not jump when it arrives.

#### The pattern: selection and implementation

**Pattern and rationale.** A Virtual Proxy is a stand-in with the same interface as an object that is costly to
create. It creates the real object only when it is needed and gives a placeholder meanwhile. `MapWrapper` takes the
props of the map, loads `MapComponent` in the browser only, shows a grey box until it is there, and then passes the props on. The
clients do not change when the real map changes, and they do not handle the loading themselves.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Proxy | [`MapWrapper`](../src/components/MapWrapper.tsx) | Holds `DynamicMap`, built with `dynamic(() => import("./MapComponent"), { ssr: false, loading })`, and renders it inside a box of the height of the map. Passes every prop on. |
| Real subject | [`MapComponent`](../src/components/MapComponent.tsx) | The Leaflet map with clustering, pins and popups. It is not imported anywhere else, so it is never part of the server render. |
| Stand-in while loading | The `loading` element of `dynamic` | A grey pulsing box that has the same size as the map, so the page does not jump when the map arrives. |
| Clients | [`MapExplorerCard`](../src/components/MapExplorerCard.tsx) (home page) and [`ItineraryEditor`](../src/components/ItineraryEditor.tsx) (planner) | They use `<MapWrapper ... />` as they would use the map. |
| Resize of the real subject | [`MapResizeController`](../src/components/MapResizeController.tsx) | A child of `MapComponent` that watches the box of the map with a `ResizeObserver` and calls `invalidateSize`, so the map measures itself again when a layout button or the divider of the planner changes its pane. It does nothing while the width or the height of the pane is 0. |
| Second instance | [`PlaceMap`](../src/components/PlaceMap.tsx) in front of [`PlaceMapInner`](../src/components/PlaceMapInner.tsx) | The small map of the place page, with the same arrangement. |

**Illustration:**

![Virtual Proxy: the map](design/pattern-virtual-proxy-map.png)

#### Consequences and alternatives

- _Benefits:_ the pages render on the server without Leaflet, the map code is loaded by the browser only on pages that
  show a map, and the placeholder has the size of the map. A page that needs a map writes one line.
- _Costs and limits:_ the mechanism is `next/dynamic`, so the loading itself is done by the framework. What belongs to the
  project is the surrogate with the same interface, the placeholder and the box that gives both the same height. The proxy is
  not fully transparent, because the props are declared twice (`MapWrapperProps` and the parameter list of `MapComponent`),
  so a new prop has to be added to both, and nothing warns when it is missing from `MapWrapper`. The first view of
  a page shows the placeholder until the map code has arrived.
- _Alternative: import the map directly and guard it_ with `typeof window !== "undefined"` or an effect that sets a
  flag after mounting. It works, but every client repeats the guard and the placeholder, and the library is still
  part of the first bundle. _Alternative: render the map once at the top of the app:_ it would have to exist on
  pages that do not need it.

### 5.7. The home page comes back as it was left — Memento

#### Problem in context

The home page holds a lot of state that the person built by hand: the city of the ranking, the search text, the
filters, the page of the ranking, the table or card view, where the map is and how far it is zoomed, and how far down
the page is. A person who opens a place and comes back (the Back button, or the DeTourist link) expects to find the
page as it was. The page is built again on every visit, so without help that state is lost and the map
returns to Porto. The state belongs to the page, and it has many parts that other code should not have to know about.

#### The pattern: selection and implementation

**Pattern and rationale.** A Memento is a snapshot of the state of an object, kept outside it, so that the object
can be returned to that state later. The originator saves its state and restores it, and the caretaker keeps the
snapshot without looking inside. `PlaceExplorer` saves its own state after each change and reads it back when it
opens. The module that keeps it knows nothing about filters or maps.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Originator | [`PlaceExplorer`](../src/components/PlaceExplorer.tsx) | Calls `rememberExplore({ cityId, searchQuery, filters, currentPage, viewMode })` after each change, and `rememberExplore({ center, zoom })` and `rememberExplore({ scrollY })` for the map and the scroll. Starts its state from `recallExplore()`. |
| Memento | `ExploreMemory` in [`src/lib/explore-memory.ts`](../src/lib/explore-memory.ts) | The snapshot: centre, zoom, city, search text, filters, page, view mode, scroll position. |
| Caretaker | The functions of the same module (`rememberExplore`, `recallExplore`, `forgetExplore`) with their private `memory` | Keeps one snapshot for the life of the page and hands out a copy made with `structuredClone`. A later change replaces only its own fields. |
| Condition for the restore | `cameBackByHistory()` | The scroll position is given back only after Back or Forward, so a normal link to the home page starts at the top. |

**Illustration:**

![Memento: the home page](design/pattern-memento-explore.png)

#### Consequences and alternatives

- _Benefits:_ the page returns as the person left it, and the code that builds the page asks for the snapshot once,
  at the start. The snapshot is copied when it is read, so a page cannot change it by accident, which a test checks.
  The rules of when the scroll counts are in one place and have tests (`explore-memory.test.ts`, 7 cases).
- _Costs and limits:_ TypeScript cannot make the snapshot opaque as the pattern asks, so every field is visible to
  whoever reads it. The memory is a variable of the module, which makes it a global that the tests have to reset
  (`forgetExplore`). It lives in the page and is lost on a refresh or in a new tab, as intended. Because it is saved
  piece by piece with `Partial`, a snapshot can hold fields from different moments.
- _Alternative: put the state in the URL_ (query string). It survives a refresh and can be shared, but the map
  centre and the filters would have to be encoded and decoded, and every change of the map would add a history
  entry. _Alternative: `sessionStorage`:_ survives a refresh, but it needs serialization and a rule for when it
  becomes old, and it would restore the page for a person who opens the site again, which was not wanted (#187).

### 5.8. One icon for every pin of the same type — Flyweight

#### Problem in context

A map of a city shows hundreds of pins, and each pin needs an icon: a coloured marker with an SVG inside. Leaflet takes an
icon object for each marker. Building one for every pin would create hundreds of identical objects, each one with the same
HTML string, and the map redraws the pins on every move of the viewport and every change of the clusters. Only a
few things differ from pin to pin, namely where it is and what its popup says. The look depends only on the type of the place
(seven types, one colour each).

#### The pattern: selection and implementation

**Pattern and rationale.** A Flyweight shares an object between many users, by keeping the part of the state that is the same
(the intrinsic state) in the shared object and letting the user supply the rest (the extrinsic state). A factory keeps the shared objects
and gives the same one back for the same key. Here the key is the type of the place. The icon is the shared part. The position
and the popup stay with each marker.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Flyweight factory | [`getCategoryIcon(category)`](../src/components/map-pins.ts) with `ICON_CACHE` | Looks the type up in a `Map`. Builds the icon the first time and returns the same object afterwards. An unknown type gets the colour of `OTHER`. |
| Flyweight | The `L.DivIcon` of a type | Intrinsic state: the colour and the SVG. It is shared by every pin of that type. |
| Context (extrinsic state) | The `Marker` of each place in [`MapComponent`](../src/components/MapComponent.tsx) and [`PlaceMapInner`](../src/components/PlaceMapInner.tsx) | Holds the position and the popup of its place and asks the factory for the icon: `icon={getCategoryIcon(place.category)}`. |
| Second factory | [`MapClusterMarker`](../src/components/MapClusterMarker.tsx) with `CLUSTER_ICON_CACHE` | The same idea for the numbered badge of a cluster, keyed by the count. |
| Third factory | [`getNumberedIcon(category, order)`](../src/components/map-pins.ts) with `NUMBERED_ICON_CACHE` | The pin of a stop of the selected day in the planner: the pin of its category with the order of the stop in the day (`stopNumbers` in `timetable.ts`). The key is the category and the number. The digit is `aria-hidden`, so the title stays the name of the place. |

**Illustration:**

![Flyweight: map pins](design/pattern-flyweight-pins.png)

#### Consequences and alternatives

- _Benefits:_ at most seven icon objects for all the pins, however many places the map shows, and no
  new HTML string per pin on a redraw. The rule that gives a type its colour is written once.
- _Costs and limits:_ the instance is small, and the saving only matters on a map with many pins. The caches are never
  emptied, which is harmless for seven types but lets the cluster cache hold one icon for each count that was ever shown, and the numbered cache one for each category and number.
  The icon objects of Leaflet can be changed by anyone who holds them, so the sharing is safe only because nothing changes
  them. The file `map-pins.ts` has a test for `getNumberedIcon` only (`map-pins.test.ts`); `getCategoryIcon` has none of its own.
- _Alternative: build an icon per marker:_ simplest to read, and fine for tens of pins, but the cost grows with the number
  of pins, which is what the clustering and the view culling of `MapComponent` already try to limit.

## 6. Existing code smells and possible refactorings

Smells found in the code in Iteration 3 (sections 6.1 to 6.3, measured again on 14 Dec 2026) and in Iteration 4
(sections 6.4 and 6.5), checked again on 17 Dec 2026, named after the catalogue of _Refactoring: Improving the Design of Existing Code_ (Fowler, 2nd
edition). Each one makes a change that the backlog already plans harder than it needs to be, and the third one caused a bug
(fixed in #197, and #171 removed the duplicated code). 6.3 is refactored (#171), 6.1 is partly refactored (ADR-013), and the other three are not started. They are collected in
the epic [#228](https://github.com/MESW-LES-2627/les-project-group-7/issues/228) of the backlog (see the status of each).

### 6.1. Large Class (and Long Function): the itinerary editor

**Location and evidence.** [`src/components/ItineraryEditor.tsx`](../src/components/ItineraryEditor.tsx), 1113 lines on `dev` on 13 Dec (933 on 1 Dec), 1228 lines on 14 Dec, after the Generate button of #76 and its review fixes (#216), which
added about 115 lines to the same file, and 1237 lines on 15 Dec, after the time picker of #232 (the rule that saves the time of a stop when the focus leaves its two selects, about 20 lines, is in `TimeField` in the same file). The component `ItineraryEditor` alone ran from line 120 to line 727 before #216 (about 608 lines)
and ran from line 123 to line 818 at the end of Iteration 3 (about 696 lines), with 13 React hook calls. Update, 17 Dec 2026 (the timetable and the hook, ADR-013): the file has 981 lines and the component `ItineraryEditor` starts at line 130. The measures above are those of the smell, and the list below is what the editor owned when it was found.
It owns, at the same time: the stops of every day and their order, the visit times chosen and not yet saved (`timeDrafts`),
the add-a-place search, the tabs of the side panel (Search, Saved, Map, Nearby), the HTTP calls for adding, moving,
timing and removing a stop with their error messages, the leave-the-page guard, the trip price summary (#70), the limits of the day and their dialog (#145) and, in `StopCard`, the removal question (#186), the warnings of a stop (#67) and, in #216, the Generate button with its panel and its question.
`StopCard`, `TabStrip` and `TimeField` are in the same file.

What the editor still owns on 16 Dec 2026: the limits of the day and their dialog (#145), the visit times typed and not yet saved (`timeDrafts`), the add-a-place search and the tabs of the side panel (`TabStrip` is still in this file), the trip price summary (#70), the leave-the-page guard, the Generate panel with its question and the wishlist places it left out, the removal message with its Undo action, the shortcut Ctrl+Z, and the choice of the day, the map focus and the Nearby stop. It no longer owns the HTTP calls, the order of the stops, the undo or the layout of the panes: they are in `useItineraryStops`, `Timetable`, `StopCard` and `PlannerPanes`.

**Design consequences.** Several stories of Iteration 3 changed this one file at the same time: the walking time
between stops (#72), the stop warnings (#67), the settings box (#145), the UI pass of the trip pages (#186) and the
suggestions panel (#64). That is Divergent Change at the level of a file, and in practice it produced merge
conflicts (the Nearby button of #189 against the UI pass in the component, the price summary of #180 against the
suggestions panel in its test file, and on 3 Dec the merges of #194, #198 and #199, which all had to be reconciled in
`ItineraryEditor.tsx` or its test file). It also produced a defect. #67 read the hour limits from the props of the
page, while #145 keeps the live limits in the state of the editor, so the warnings stayed stale after the limits were
saved. The review of #199 caught it and it was fixed before the merge; one owner of the limits would have made it
impossible.
Reading one behaviour means scrolling past the others, and the tests of the editor (`ItineraryEditor.test.tsx`)
have to render the whole editor to check one of them.

**Possible refactoring.** In small steps, each one green:

1. _Extract Function_ for the HTTP calls into a hook, `useItineraryStops(tripId, initialStops)`, that returns the
   stops and `add`, `move`, `setTime`, `remove`. The component keeps only what it shows.
2. _Extract Class_ (here a component each) for the trip price summary (`TripPriceSummary`) and the side panel
   (`PlannerPanel` with its tabs), each with its own props.
3. _Move_ `StopCard`, `TabStrip` and `TimeField` to their own files.

The behaviour to keep is the one the existing component tests check (add, move, time, remove, the messages, the
summary). They stay unchanged and must pass after each step. Risk: the parts share the editor's state, so the
extraction has to pass it down explicitly. Doing it in one big step would collide with the open work on the same
file, so each step should be merged on its own.

**Implementation status (16 Dec 2026).** Started, with ADR-013.

1. _Step 1, the hook: done_, as `useItineraryStops(tripId, initialStops)` in `src/hooks/useItineraryStops.ts`. It returns more than the plan said (`add`, `move`, `setTime`, `remove`): also `setDuration`, `reschedule`, `undo`, `reset(stops)`, `settled()`, and `canUndo`, `top`, `topEntry()`, `pending` and `error` (with a `kind`). Its actions return `Promise<boolean>` and show their result before the server answers. The editor makes no HTTP call for the stops any more.
2. _Step 2, `TripPriceSummary` and `PlannerPanel`: not done._ The price summary, the tabs of the side panel and the add-a-place search are still in `ItineraryEditor.tsx`.
3. _Step 3, move `StopCard`, `TabStrip` and `TimeField` to their own files: partly done._ `StopCard` and `TimeField` are in `src/components/StopCard.tsx`. `TabStrip` is still in `ItineraryEditor.tsx`.

The component tests of the editor (`ItineraryEditor.test.tsx`) still render the whole editor, but they reach a stop through the popover of its block. The behaviour they check is the same as before.

### 6.2. Divergent Change: `rating.ts`

**Location and evidence.** [`src/domain/reviews/rating.ts`](../src/domain/reviews/rating.ts) (210 lines, unchanged on 14 Dec) holds four
unrelated groups of code:

- The price levels and how they are shown: `PRICE_LEVELS`, `isPriceLevel`, `formatPriceLevel` (imported by four
  files of the interface, one of them `PriceText`, which others use).
- The average rating and the ranking score of ADR-008: `calculateAverageRating`, `ratingScore`, `RATING_SCORE_M`,
  `RATING_SCORE_C`.
- The price level of a place from its reviews: `calculatePriceLevelMode`, `calculatePlacePriceLevel`,
  `PAID_REVIEWS_TO_LEAVE_FREE`.
- The cost of a trip: `COST_POINTS` and `calculateAverageCostPoints`, used only by `src/domain/itinerary/`
  (`trip-average.ts` and the generator).

**Design consequences.** The module changes for four different reasons: a new label for a price (UI), a new
ranking formula (catalog), a new rule for the price of a place (reviews), and a new budget rule (trip planner).
The trip planner depends on the reviews module only to know how many points "€€" is worth, which is the kind of
dependency the coupling analysis of section 4 tries to avoid (the itinerary is a different subdomain from the
reviews). The name also misleads: a reader looking for how a trip is costed does not look in `reviews/rating.ts`.

**Possible refactoring.** _Move Function_, applied group by group:

1. Move `PRICE_LEVELS`, `PriceLevel`, `isPriceLevel` and `formatPriceLevel` to `src/domain/catalog/price-level.ts`
   (a place has a price level whether or not it has reviews).
2. Move `COST_POINTS` and `calculateAverageCostPoints` to `src/domain/itinerary/cost-points.ts`.
3. Leave the rating and the place price rules in `rating.ts`, importing the price level.

Each move is mechanical (the compiler finds every importer) and the unit tests of each function move with it.
Risk: low. The imports of about eighteen files change, so it is best done when few open branches touch them.

**Implementation status.** Not started.

### 6.3. Duplicated Code: saving a place found on the map

**Location and evidence.** The code before #171, which this smell and section 4.2 describe: two endpoints saved a place that OpenStreetMap knows and the catalog did not:
[`POST /api/reviews`](../src/app/api/reviews/route.ts) (when the place is reviewed for the first time) and
[`POST /api/trips/[id]/stops`](../src/app/api/trips/[id]/stops/route.ts) (when it is added to a trip). Both looked the
place up by its OpenStreetMap id and then called `place.create` with the same fields (`osmId`, `name`, `address`, `category`,
coordinates, `priceLevel`, `osmPriceLevel`, `cityId`, `source: "LAZY_OSM"`). The copies drifted. Until 2 Dec the
stops route validated the payload with `parseDiscoveredPlace` and used the city of the trip, while the reviews route
checked each field inline, fell back to "Discovered Place" and to the coordinates of Porto, and always assigned the city
Porto. PR #197 aligned the reviews route (it validates with `parseDiscoveredPlace`, takes the city whose area holds the
position, refuses other places and saves inside the transaction of the review), but the two inserts remained, one with
`create` and one with `createMany`, and the rule for the city was still two different pieces of code.

**Design consequences.** This is the case that scenario 2 (section 4.2) analysed. The wishlist of places found on
the map (#171) would have added a third copy, and every change to what a place stores (the ticket price of #202 added
`osmCharge`) had to be made in each copy. The drift was a real defect, because a place in Paris reviewed from the map was saved
in Porto until #197.

**Possible refactoring.** The decision is already recorded as ADR-011: _Extract Function_ for the shared steps
(`saveDiscoveredPlace(db, discovered)`), with _Parameterize Function_ for the city (`cityRule`, the city of the trip
or the city whose area holds the place). The _Substitute Algorithm_ step, making the reviews route validate with `parseDiscoveredPlace`
like the stops route, was done in #197, together with a test that a place reviewed outside Porto is saved in its own
city. The tests to keep are the route tests of both endpoints.

**Implementation status.** Done in #171: `src/lib/discovered-places.ts` holds the shared steps (`findCatalogPlace`, `saveDiscoveredPlace`), the city comes from a
city rule given to `parseDiscoveredPlace` (`cityOfTrip` and `cityByArea` in `src/domain/osm/city-rules.ts`), and both routes call them. The bug was fixed before, on 2 Dec in #197.
A smaller instance of the same smell was fixed on
1 Dec 2026. The budget levels (`€`, `€€`, `€€€`) were defined twice, in `itinerary-settings.ts` and in
`trip-average.ts`, and could drift so that a level saved by the settings API would never warn. PR #193 removed the
second copy and made `trip-average.ts` import the original, with a test that the trip average accepts every level
the settings accept.

### 6.4. Duplicated Code: the same cache written twice, and not as it says

**Location and evidence.** Two route handlers keep an in-memory cache with a time to live:
[`src/app/api/osm/route.ts`](../src/app/api/osm/route.ts) (`osmCache`, the boxes of the map) and
[`src/app/api/osm/search/route.ts`](../src/app/api/osm/search/route.ts) (`searchCache`, the searches outside the
catalog). Both declare the same `CacheEntry` (a timestamp and the data), the same `CACHE_TTL_MS` of 15 minutes, a
maximum number of entries (200 and 100), the same check on reading (`Date.now() - cached.timestamp < CACHE_TTL_MS`),
and the same eviction on writing (take `keys().next().value` and delete it when the map is full). The comments of both
files say "LRU cache", but the code removes the first key that was inserted, and reading an entry does not move it,
so the policy is FIFO. A box that is asked for all the time leaves the cache when 200 other boxes have been cached after
it. The comment of `GET /api/osm` also says that the mirrors have a timeout of 4.5 s, and the code waits 2 s (line 71).
A neighbouring concern is already extracted: the minimum time between two calls to Nominatim is
`createMinIntervalLimiter` in [`src/domain/osm/rate-limit.ts`](../src/domain/osm/rate-limit.ts), a small factory with
its own tests.

**Design consequences.** A change to the lifetime, the size or the eviction has to be made twice, and the two have
already drifted (200 and 100 entries). A third endpoint that needs a cache (the routing service of the Stretch scope, or the
Overpass lookups of #75) would copy the block a third time. The wrong comment makes a reader trust a policy that is
not there, and the cache has no test for the policy that is claimed (the test says "evicts the oldest box", which
is what the code does and not what the comment says).

**Possible refactoring.** _Extract Class_ (here a small factory function that returns the cache) `createTtlCache<T>({ ttlMs, maxEntries })` in
`src/domain/osm/ttl-cache.ts`, with `get(key)` and `set(key, value)`, taking `now` as an optional argument so it can be
tested without waiting. Both routes then declare one line. In the same step the policy is decided and named: either
refresh the entry on a read (a real LRU) or call it FIFO in the comments. The tests to keep are the existing cache tests
of both routes (repeated box, older than 15 minutes, full cache); a unit test of the factory covers the policy.

**Implementation status.** Not started.

### 6.5. Primitive Obsession: the time of day is text in one place and minutes in another

**Location and evidence.** A time of the day is a value with rules (two digits, up to 23:59, the order inside the day,
opening hours that pass midnight), and the code treats it as a bare string or number in six places:

- [`src/domain/itinerary/visit-time.ts`](../src/domain/itinerary/visit-time.ts): `parseVisitTime` checks the form `HH:mm` of a stop.
- [`src/domain/itinerary/hour-limits.ts`](../src/domain/itinerary/hour-limits.ts) and
  [`itinerary-settings.ts`](../src/domain/itinerary/itinerary-settings.ts): the hour limits are text, and the two
  files compare them with `<` and `>` on strings (a comment says that `HH:mm` with two digits compares as text in the
  order of the day).
- [`src/domain/itinerary/itinerary.ts`](../src/domain/itinerary/itinerary.ts): the generator counts in minutes since midnight
  (`LUNCH_START`, `DINNER_START`, `VISIT_MINUTES`...) and, since #75, has its own `hhmm` (minutes to `HH:mm`) to ask the
  opening hours and to give each stop its `visitTime`.
- [`src/lib/run-generator.ts`](../src/lib/run-generator.ts) (lines 16 to 23): `toTime` and `minutesOf`, the two
  conversions between those minutes and `HH:mm`, written for the generator. `toTime` converts `startMinute` again, although
  each stop of the plan already has its `visitTime` since #75.
- [`src/domain/osm/opening-hours.ts`](../src/domain/osm/opening-hours.ts) (`toMinutes`) and
  [`opening-hours-rows.ts`](../src/domain/osm/opening-hours-rows.ts) (`afterMidnight`): a third and a fourth way of
  reading and shifting a time, for the opening hours.

**Design consequences.** Every change of the rules of the time of day has to be found in six places, and the
last story needed exactly that: the opening hours in the generator (#75, built on 15 Dec) compare the minutes of the generator with
the text of the opening hours, and it added a conversion of its own (`hhmm`), because `toTime` is in `src/lib`, outside the domain. The conversions do not agree on the edges. `toTime` takes the hours modulo 24, so a
time after midnight would be shown as an early morning time (today the end of the day cannot pass 23:59, so it does not
happen), and the comparison of text works only because every other part writes two digits. A small defect in one of
them is not caught by the tests of the others.

**Possible refactoring.** _Replace Primitive with Object_, in small steps. A module `src/domain/time/time-of-day.ts`
with `parseTimeOfDay(text)`, `formatTimeOfDay(minutes)`, `minutesOf(text)` and `isBefore(a, b)`, written first with
unit tests for the edges (00:00, 23:59, 24:00 in opening hours, a bad string). Then _Move Function_ for the conversions of
`run-generator.ts`, the comparison of the hour limits and the parsing of `visit-time.ts`, one file per step. The
opening hours keep their own parser (their grammar is larger) but use the module for the minutes. The tests to keep are
those of each file; none of them changes.

**Implementation status.** Not started.
