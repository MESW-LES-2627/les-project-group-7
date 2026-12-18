# AI log

Group 7 · MESW LES 2026-27

This log says how the team used AI. It has one section per iteration.

## Responsibility

Everything produced with AI was approved by the team, all code was checked by at least two members of the team, and all code in the repository is owned by the team. The team decides the scope, the product rules and what is merged.
Nothing runs on dev or prod unless a team member decides it. Secrets and connection strings are never given to the AI
tool or written in the repository.

## Conventions: what AI can be used for and how

1. **Tools.** Members can use the AI tools listed in this log. A new tool is added to the log in the iteration it is
   first used.
2. **Allowed uses.** AI can be used for code, tests, database migrations, scripts, debugging, documents, brainstorming
   and planning.
3. **Decisions.** AI can suggest options, but a team member chooses. Scope and product rules are decided by the team.
4. **Understanding.** The author must understand everything they submit and be able to explain it. Code that the
   author cannot explain is not submitted.
5. **Review.** Work made with AI follows the same review as any other work: the author checks it first, then one
   teammate other than the author reviews and approves the pull request.
6. **Tests.** Code made with AI must pass build, lint and tests like any other code. The author checks that tests
   written with AI really test the rule, and a test is not changed only to make it pass.
7. **Secrets and personal data.** Passwords, tokens, connection strings, `.env` files and personal data of real users
   are not given to the AI tool or written in the repository.
8. **Environments.** AI does not merge, deploy or change data on dev or prod without the explicit decision of a team
   member, who checks the command or change first.
9. **Checking facts.** Libraries, APIs and facts suggested by AI are checked against their official source. A new
   dependency must exist, be maintained and have a licence the project can use.
10. **No invented data.** A value the team does not know (a price level, opening hours) stays empty. AI does not fill
    it with a guess.
11. **Reviews.** A review by an AI tool, including GitHub Copilot, does not replace the approval of a teammate. For a
    change to a page, the reviewer also opens the page in a browser and uses it.
12. **Parallel writes.** Code that changes the same data from requests that can arrive together is tested with
    parallel requests against a real database, not only with unit tests.

## Iteration 1 (23 Oct to 6 Nov 2026)

### What the team used it for

- The OpenStreetMap import script, the grid search of Paris and Berlin, and the seed that loads about 1,000 places
  per city with sample reviews ([#121](https://github.com/MESW-LES-2627/les-project-group-7/pull/121),
  [#131](https://github.com/MESW-LES-2627/les-project-group-7/pull/131)).
- The migration that adds one review per user and place. It deletes the repeated reviews first
  ([#132](https://github.com/MESW-LES-2627/les-project-group-7/pull/132)).
- Rules and their unit tests: the rating score ([#117](https://github.com/MESW-LES-2627/les-project-group-7/pull/117)),
  filters and sorting ([#122](https://github.com/MESW-LES-2627/les-project-group-7/pull/122)), the search that
  ignores accents ([#126](https://github.com/MESW-LES-2627/les-project-group-7/pull/126)) and the price level of a
  place ([#129](https://github.com/MESW-LES-2627/les-project-group-7/pull/129)).
- The ADRs, the domain model, the change scenario for editing and deleting a review, the glossary and the deployment
  guide.
- Comparing designs before choosing one (the rating score, the login library) and splitting the stories into issues.

### Problems we found in code written with AI

| Problem                                                                                                                                                                               | How we found it                                                          | Fix                                                                                                                                                           |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The import of the prototype guessed a price level from the category (241 `FREE`, 166 `€` and 94 `€€` in Porto, all guessed) and wrote opening hours that OpenStreetMap does not have. | Checking the Porto data against OpenStreetMap while writing the stories. | A price level only comes from `fee=no` or from reviews, and unknown hours stay empty ([#121](https://github.com/MESW-LES-2627/les-project-group-7/pull/121)). |
| The average rating used `toFixed(1)`, which turns 4.35 into 4.3.                                                                                                                      | Two places of the demo data showed the wrong average.                    | The rounding works on whole numbers ([`74dab2a`](https://github.com/MESW-LES-2627/les-project-group-7/commit/74dab2a)).                                       |
| Opening a map pin near the edge crashed the page with "Maximum update depth exceeded".                                                                                                | Testing the map by hand on `dev` after two pull requests were merged.    | [#130](https://github.com/MESW-LES-2627/les-project-group-7/pull/130). There is no automated test, because the tests run without a browser.                   |
| The search box saved an OpenStreetMap id as `4242` and the import as `way/4242`, so one place could be saved twice.                                                                   | Reviewing the import code.                                               | One function builds every id ([#121](https://github.com/MESW-LES-2627/les-project-group-7/pull/121)).                                                         |

### How we checked the work

- We broke the code on purpose to see if the tests fail (mutation check). The tests caught 6 of 7 changes in
  [#129](https://github.com/MESW-LES-2627/les-project-group-7/pull/129) and 7 of 7 in
  [#132](https://github.com/MESW-LES-2627/les-project-group-7/pull/132).
- The migration that deletes repeated reviews ran on a Neon branch of dev and on a copy of prod before it went near
  prod ([#132](https://github.com/MESW-LES-2627/les-project-group-7/pull/132)).
- We called the endpoints with `curl` against a local database: 26 checks in
  [#118](https://github.com/MESW-LES-2627/les-project-group-7/pull/118), 21 in
  [#129](https://github.com/MESW-LES-2627/les-project-group-7/pull/129) and 15 in
  [#132](https://github.com/MESW-LES-2627/les-project-group-7/pull/132).

### What we changed because of it

When we do not know a value, such as a price level or opening hours, we leave it empty. This is now convention 10.

### Tools

- Claude Code (Anthropic)
- GitHub Copilot
- ChatGPT

## Iteration 2 (6 to 20 Nov 2026)

### What the team used it for

- Claude Code was used for the Edit trip API and its dialog with the warning before stops are lost
  ([#165](https://github.com/MESW-LES-2627/les-project-group-7/pull/165)), for the map, the rating of a place and the
  saved places in the planner ([#169](https://github.com/MESW-LES-2627/les-project-group-7/pull/169),
  [#170](https://github.com/MESW-LES-2627/les-project-group-7/pull/170)), for the fixes asked in the reviews of #160 and
  #166.
- It also helped to compare the reviews of #160 and #166 with the code, and to write the plan of the usability review of
  Iteration 3.
- GalaxyXYZ888: I used Claude Code for the Create trip API with its days and an empty itinerary
  ([#148](https://github.com/MESW-LES-2627/les-project-group-7/pull/148)), the day synchronisation when the dates of a
  trip change ([#154](https://github.com/MESW-LES-2627/les-project-group-7/pull/154)), and the polish of the My trips
  page ([#153](https://github.com/MESW-LES-2627/les-project-group-7/pull/153)). I used it for the Stops API: add, list,
  move, set the time of and remove the stops of an itinerary, with the order rule for stops with a time
  ([#156](https://github.com/MESW-LES-2627/les-project-group-7/pull/156)), and for the lock that makes the changes of
  one itinerary wait for each other
  ([#161](https://github.com/MESW-LES-2627/les-project-group-7/pull/161)). I also used it for the order of the reviews,
  the "Open place page" button and the matching buttons of the review form
  ([#163](https://github.com/MESW-LES-2627/les-project-group-7/pull/163)), and for the backfill script of the
  OpenStreetMap price ([#157](https://github.com/MESW-LES-2627/les-project-group-7/pull/157)).
- A script outside the repository runs the deploy workflow with `act` in Docker while GitHub Actions does not start. I
  used Claude Code to run it and deploy `dev` after merges, and to take a snapshot of the Neon `dev` database before
  the migrations. The secrets are in files outside the repository. The tool ran the script that reads them and did not
  print them, and I had the log of each deploy searched for their values.

### Problems we found in code written with AI

| Problem                                                                                                                                                                                                                                                                                                                                           | How we found it                                                                                                         | Fix                                                                                                                                                                                                                                                    |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Stops API ran every change in a serializable transaction. Two parallel moves deadlocked and the person got a 500, and in a rare case a change that was not saved. When several changes arrived together, all but one failed with "try again".                                                                                                 | Calling the API with parallel requests against a real PostgreSQL, while reviewing #157. The unit tests did not show it. | Every writer locks the itinerary first (`FOR NO KEY UPDATE`), the transaction is read committed, and a deadlock that still happens is answered 409 and not 500 ([#161](https://github.com/MESW-LES-2627/les-project-group-7/pull/161)). Convention 12. |
| The planner of #61 was merged working, but it was a form above columns that scrolled sideways, with no map to choose from, and a stop said nothing about its place. A review by a tool had not said anything about it. On #158 the only review was a Copilot comment that said it could not review because of quota, and no teammate approved it. | Using the page on 19 Nov, after the merge.                                                                              | A usability review of the whole demo scenario in Iteration 3, a redesign of the planner ([#174](https://github.com/MESW-LES-2627/les-project-group-7/pull/174)), and convention 11.                                                                    |
| The header of the logged-in pages was 411 px wide with the link "My places", and 467 px with the link of #166, so every page scrolled sideways on a phone. The two pull requests also conflicted in the same file.                                                                                                                                | The review of #160 and #166, with a real browser at 390 px.                                                             | The username is only for screen readers below `sm`, and the two links were solved together.                                                                                                                                                            |

### How we checked the work

- Parallel requests against a local PostgreSQL, which found the deadlock of #161.
- The reviews of #160 and #166 used a merged tree of `dev` and the branch, a real database and a browser at 390 px, in
  light and dark.
- While GitHub Actions does not start, the checks of the pipeline are run by hand on a computer: format, types, lint,
  knip and the tests, and the pull request is only merged after they pass.

### What we changed because of it

Two conventions, 11 and 12 above. The team agrees on them at the retrospective.

### Tools

- Claude Code (Anthropic)
- GitHub Copilot (asked to review pull requests; its review did not run on #158)
- ChatGPT

## Iteration 3 (20 Nov to 4 Dec 2026)

### What the team used it for

- GalaxyXYZ888: I used Claude Code to review the pull requests ([#194](https://github.com/MESW-LES-2627/les-project-group-7/pull/194), [#195](https://github.com/MESW-LES-2627/les-project-group-7/pull/195), [#196](https://github.com/MESW-LES-2627/les-project-group-7/pull/196), [#198](https://github.com/MESW-LES-2627/les-project-group-7/pull/198) and [#199](https://github.com/MESW-LES-2627/les-project-group-7/pull/199)). It built the merged tree of `dev` and the pull request, ran the type check, the tests and the format check, and tested the pages in a real browser with a real database before I wrote anything on GitHub. After that I did manual testing for every pull request reviewed in my local branch. I used it for the fix of the city of a place found on the map and then reviewed ([#197](https://github.com/MESW-LES-2627/les-project-group-7/pull/197)), and for the fixes, the tests and the documentation of the pipeline ([#152](https://github.com/MESW-LES-2627/les-project-group-7/pull/152)). I also used it to write the drafts of the claim and the stories of this iteration ([#200](https://github.com/MESW-LES-2627/les-project-group-7/pull/200)), and to bring the glossary, the user stories, the deployment guide and the README up to date.
- joaopachecowork1: I used Claude Code for the opening-hours check
  ([#181](https://github.com/MESW-LES-2627/les-project-group-7/pull/181)), the nearby ranking
  ([#183](https://github.com/MESW-LES-2627/les-project-group-7/pull/183)) and the suggestions panel on a stop
  ([#189](https://github.com/MESW-LES-2627/les-project-group-7/pull/189)), each written test first, and for the single
  definition of the budget levels ([#193](https://github.com/MESW-LES-2627/les-project-group-7/pull/193)). I used it for
  the UI/UX pass of the trip pages and their rows in the usability table
  ([#198](https://github.com/MESW-LES-2627/les-project-group-7/pull/198)), for my commits to the pass of the other pages
  (My trips, [#192](https://github.com/MESW-LES-2627/les-project-group-7/pull/192)), and for the CI pipeline with
  GalaxyXYZ888: the conflicts with `dev`, a script that runs the steps of `ci.yml` on a computer
  (`scripts/ci-local.sh`), ADR-012 and the CI section of `deployment.md`
  ([#152](https://github.com/MESW-LES-2627/les-project-group-7/pull/152)). I also used it to write the sprint plan
  ([#178](https://github.com/MESW-LES-2627/les-project-group-7/pull/178)) and to translate the sprint plans and snapshots
  into English.

### Problems we found in code written with AI

| Problem | How we found it | Fix |
| :------ | :-------------- | :-- |
| The first tests of the suggestions panel passed even with the panel wired wrong: without the `key` of the panel, searching around the first stop instead of the chosen one, taking the places of the trip from the open day only, or with Add always enabled ([#189](https://github.com/MESW-LES-2627/les-project-group-7/pull/189)). | A review by five reviewer agents (TypeScript, React, accessibility, tests and code) before the pull request; the tests reviewer listed the four gaps. | One editor test for each gap: each of the four mistakes now makes a test fail. |

### Problems found in pull requests by reviewing them with AI

| Problem | How we found it | Fix |
| :------ | :-------------- | :-- |
| The budget levels were defined twice, in `trip-average.ts` ([#179](https://github.com/MESW-LES-2627/les-project-group-7/pull/179), [#180](https://github.com/MESW-LES-2627/les-project-group-7/pull/180)) and in `itinerary-settings.ts` ([#182](https://github.com/MESW-LES-2627/les-project-group-7/pull/182)). A level added to one copy only would be saved by the settings and never give the over-budget warning, and no test would fail. | While applying a review comment on #179 and #180 (the free level stays out of the budget levels). | One definition, and a test that the trip average accepts every level the settings accept ([#193](https://github.com/MESW-LES-2627/les-project-group-7/pull/193)). |

### Problems with the AI tool itself

| Problem | How we found it | Fix |
| :------ | :-------------- | :-- |
| The tool created the branch of #66 from `origin/dev` with `origin/dev` as its upstream, so the commit and sync of VS Code pushed the commit straight to `dev` on 26 Nov. | Opening the pull request failed: the commit was already on `dev`. | `dev` was put back with `--force-with-lease` and the commit went through [#181](https://github.com/MESW-LES-2627/les-project-group-7/pull/181). A new branch is created with `--no-track`. |
| The tool staged `usability.md` for the next commit before the previous one existed, so the commit of the trip dialogs (`8f21dd1`, [#198](https://github.com/MESW-LES-2627/les-project-group-7/pull/198)) also added the usability table. | Reading the commit after it was made. | The content was right, so the commit stayed. The files of a commit are staged only when the commit before it exists. |

### How we checked the work

- The functions were written test by test (red, then green). The opening-hours check has 82 tests, including every
  minute of the day for each weekday, intervals that cross midnight, real OpenStreetMap values and input that must not
  throw ([#181](https://github.com/MESW-LES-2627/les-project-group-7/pull/181)). In the nearby ranking the code was
  changed on purpose in 8 places (radius, `<=`, sort direction, tie, exclusion…) and each change made a test fail
  ([#183](https://github.com/MESW-LES-2627/les-project-group-7/pull/183)).
- Each fix of the UI/UX pass of the trip pages has a test that failed before the fix, for example the error of a failed removal
  shown at the top of the page instead of in the area of the plan
  ([#198](https://github.com/MESW-LES-2627/les-project-group-7/pull/198)). GalaxyXYZ888 then went through the pages in
  dark and light mode, at 1280 and 390 px, with the mouse and with the keyboard.
- Until the pipeline was merged, `scripts/ci-local.sh` ran the steps of `ci.yml` on a computer, with PostgreSQL in a
  temporary Docker container for the integration tests ([#152](https://github.com/MESW-LES-2627/les-project-group-7/pull/152)).

### Tools

- Claude Code (Anthropic)
- ChatGPT (OpenAI)
- Gemini (Google)

## Iteration 4 (4 to 18 Dec 2026)

### What the team used it for

- JorgeCaldas78: I used ChatGPT to help implement and test the helpful votes backend
  ([#235](https://github.com/MESW-LES-2627/les-project-group-7/pull/235)) and frontend
  ([#238](https://github.com/MESW-LES-2627/les-project-group-7/pull/238)).
  During the frontend review, we found that vote counts and voting states could become
  inconsistent between the review modal and the place page. I used ChatGPT to help analyse
  and fix the synchronisation, including cases where stale server responses could overwrite
  a confirmed vote. I checked the changes by reviewing the code, running targeted unit
  tests and running the full test suite. I also used ChatGPT to update the release
  documentation ([#245](https://github.com/MESW-LES-2627/les-project-group-7/pull/245))
  and address documentation validation issues caused by differences between Windows
  and Linux. I verified the changes using Prettier, documentation validation and the CI
  results. For #207, I used ChatGPT to help organise the demo scenarios, prepare the
  usability test tasks and document the results. I performed the functional tests
  manually in DEV and collected feedback from a teammate.
- joaopachecowork1: I used Claude Code for the planner usability pass (#236): the stored stop duration and its
  migration, the Undo rules and the `useItineraryStops` hook, the timetable, dragging, resizing and keyboard moves of
  stops, the resizable panes, ADR-013 and the diagrams
  ([#237](https://github.com/MESW-LES-2627/les-project-group-7/pull/237)). I used it for the tests that raised the
  coverage and its thresholds (#223, same pull request), and to review the frontend of the helpful votes
  ([#238](https://github.com/MESW-LES-2627/les-project-group-7/pull/238)) before approving it.
- GalaxyXYZ888: I used Claude Code for the input of the generator and the Generate button with its replace confirmation
  ([#213](https://github.com/MESW-LES-2627/les-project-group-7/pull/213),
  [#216](https://github.com/MESW-LES-2627/les-project-group-7/pull/216)), the OpenStreetMap charge tag
  ([#214](https://github.com/MESW-LES-2627/les-project-group-7/pull/214)), the ticket price on the place page
  ([#241](https://github.com/MESW-LES-2627/les-project-group-7/pull/241)) and the retry of the migration step in the
  deploy ([#227](https://github.com/MESW-LES-2627/les-project-group-7/pull/227)). I used it to review teammates' pull
  requests, among them [#211](https://github.com/MESW-LES-2627/les-project-group-7/pull/211),
  [#222](https://github.com/MESW-LES-2627/les-project-group-7/pull/222),
  [#229](https://github.com/MESW-LES-2627/les-project-group-7/pull/229),
  [#231](https://github.com/MESW-LES-2627/les-project-group-7/pull/231),
  [#233](https://github.com/MESW-LES-2627/les-project-group-7/pull/233),
  [#235](https://github.com/MESW-LES-2627/les-project-group-7/pull/235),
  [#237](https://github.com/MESW-LES-2627/les-project-group-7/pull/237) and
  [#244](https://github.com/MESW-LES-2627/les-project-group-7/pull/244), and to write fixes into
  [#229](https://github.com/MESW-LES-2627/les-project-group-7/pull/229),
  [#231](https://github.com/MESW-LES-2627/les-project-group-7/pull/231),
  [#237](https://github.com/MESW-LES-2627/les-project-group-7/pull/237) and
  [#238](https://github.com/MESW-LES-2627/les-project-group-7/pull/238). For every pull request that Claude Code helped
  me review, I also reviewed it myself and tested it locally on my own machine.
- mclcavalcante: I used Claude Code for the Lists block of the Saved page
  ([#239](https://github.com/MESW-LES-2627/les-project-group-7/pull/239)) and the Add to list menu on Saved, the place
  page and the Bookmark button ([#240](https://github.com/MESW-LES-2627/les-project-group-7/pull/240)), with their
  tests. I reviewed what it wrote myself, especially the tests, to make sure the code did what I asked and was good
  code. It wrote code comments that our rules do not want; I found them by reading the diff before the review and
  removed them in their own commit. I checked the result with tsc, lint, prettier, knip, the unit tests and the
  coverage, and by going through the acceptance criteria on the Saved page and the place page with the seeded demo
  user.
- alamindawancmt: I used Antigravity to write the main code and the unit tests of the Lists API (#48) and of the List
  entries API and bookmark cascade (#51,
  [#234](https://github.com/MESW-LES-2627/les-project-group-7/pull/234)). After that I reviewed the code myself to make
  sure it matched our project rules and requirements: the check of the login and of the owner, so that one user cannot
  reach the lists of another, the validation kept clean, and the right error messages. I did the branch cleanup by hand
  (removing duplicate code and updating the criteria table) and ran the type check, the formatting and the tests on my
  own machine to confirm that everything worked.

### Problems we found in code written with AI

| Problem | How we found it | Fix |
| :------ | :-------------- | :-- |
| The tests of the itinerary editor render the whole editor, so with the suite running in parallel 2 of 4 runs went past the default 5 s of a test. | Running `npm run test:coverage` four times in a row before the pull request. | A timeout of 20 s for those tests, and a check that the CI runs them in time. |
| The `.puml` files of the diagrams were updated, but their PNG files were not: there was no PlantUML on the computer of the author. | Comparing the diagram files with the list of changed files before the pull request. | The `.puml` files are the source. The PNG files of `component-diagram`, `pattern-flyweight-pins` and `pattern-virtual-proxy-map` were generated again with PlantUML and match them. |
| The Generate panel said wishlist places are always included, but the ones that fit no day were dropped without a word ([#216](https://github.com/MESW-LES-2627/les-project-group-7/pull/216)). | A teammate's review. | The left-out places are listed and the panel text says so. |
| A place with a ticket price still showed "Price unknown" next to it ([#241](https://github.com/MESW-LES-2627/les-project-group-7/pull/241)). | Opening the page before the pull request. | The label is not shown when there is a ticket price. |

### Problems found in pull requests by reviewing them with AI

| Problem | How we found it | Fix |
| :------ | :-------------- | :-- |
| In the helpful vote button the count and "already voted" were copied from the props once, so after a vote the other buttons kept old counts and the "Most helpful" order stopped matching the numbers ([#238](https://github.com/MESW-LES-2627/les-project-group-7/pull/238)). | Reading the component with Claude Code and following what `router.refresh()` changes. | The state comes from the props, and only the vote in progress is kept in the component. |
| The generator was never given the opening hours, so a plan for Porto visited Casa da Música at 09:00, before it opens at 09:30 ([#231](https://github.com/MESW-LES-2627/les-project-group-7/pull/231)). | Running the generator on the local Porto data. | The hours are passed to the generator, with a test. |
| The generator ranked places by the plain average, so one 5-star review beat 4.7 stars from 20 ([#211](https://github.com/MESW-LES-2627/les-project-group-7/pull/211)). | Running the generator on the local Porto data. | Places are ranked by the weighted rating of ADR-008. |
| Ctrl+Z pressed before a second move was saved took back the first move ([#237](https://github.com/MESW-LES-2627/les-project-group-7/pull/237)). | Trying the planner with 2 s added to each save. | Fixed in the same pull request before the merge. |

### Problems with the AI tool itself

| Problem | How we found it | Fix |
| :------ | :-------------- | :-- |
| A "request changes" review was posted on [#231](https://github.com/MESW-LES-2627/les-project-group-7/pull/231) when [#233](https://github.com/MESW-LES-2627/les-project-group-7/pull/233) was meant. The tool did not notice that [#231](https://github.com/MESW-LES-2627/les-project-group-7/pull/231) had conflicts and that no review had been asked for. | The review showed on the wrong pull request. | It was dismissed. The number and title of the pull request are now confirmed before a review is posted. |

### How we checked the work

- The checks of each pull request were run on a computer before the push: format, `lint:docs`, `tsc`, lint, knip,
  `test:coverage` (1933 tests), `test:integration` and the build.
- The coverage on `dev` is 98.10 / 96.07 / 95.17 / 98.10, with the thresholds at 97 / 95 / 94 / 97. Only
  `src/app/api/auth/**` is left out.
- The planner was used with the keyboard and with simulated events. Dragging with the mouse between days, the divider
  of the panes, the light theme and a narrow window were not checked by hand (see #237).
- Pull requests with code were reviewed on a local merge with `dev`, with the type check and the tests, and the pages
  were tried in a browser with a local database.
- The custom lists were tried again on the DEV site after the merges.

### Tools

- Claude Sonnet (Anthropic)
- Claude Code (Anthropic)
- Antigravity (Google)
