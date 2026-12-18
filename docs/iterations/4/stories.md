# Stories in Iteration 4

Group 7 · MESW LES 2026-27 · Iteration 4 (4 to 18 Dec 2026)

The stories planned for this iteration (see [sprint-4-plan.md](../../sprints/sprint-4-plan.md)), with the issues and the
pull requests that deliver them. A story counts as done only when all its issues are merged (see the
[Definition of Done](../../definition-of-done.md)). The acceptance criteria of each story are in
[user-stories.md](../../user-stories.md). State on 17 Dec 2026, to be checked again when the tag is created.

## Done

| Story                                                            | Issues                                                                                                                                                     | Pull requests          |
| :--------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------- |
| US-E8-01 Generate an itinerary (#73)                             | #147 Generation input, #74 Generator rules, #75 Visit times inside the hour limits and opening hours, #76 Generate button, replace confirmation and saving | #213, #211, #231, #216 |
| US-D2-01 Manage my lists (#47)                                   | #48 Lists API, #49 Lists UI                                                                                                                                | #244, #239             |
| US-D2-02 Put places in lists (#50)                               | #51 List entries API and bookmark cascade, #52 "Add to list" UI                                                                                            | #234, #240             |
| US-S11-01 See ticket prices from OpenStreetMap (#96)             | #201 Charge parser, #202 Save the charge tag, #203 Price on the place page (#190 closed as superseded)                                                     | #241, #214             |
| US-S9-01 Mark reviews as helpful (#94)                           | #208 Helpful votes API, #209 Helpful button and sort                                                                                                       | #235, #238             |
| US-S19-01 Discover places that are not yet in the catalog (#104) | #171 One function saves a place found on the map                                                                                                           | #229                   |
| US-S7-01 Reorder stops by dragging (#92)                         | #236 Planner usability pass (stops are dragged, resized and moved with the keyboard)                                                                       | #237                   |
| US-S18-01 Search for a place outside the catalog (#103)          | Built before the iteration, see [ADR-004](../../design.md)                                                                                                 | -                      |

E8 and D2 are the last MVP features. S9, S11 and S19 are Stretch stories that came in whole. S7 and S18 are Stretch stories that were not in the plan: S7 came with the planner usability pass (#236), and S18 was built earlier.

## Other work in the iteration

- Planner usability (#236, also delivers the Stretch story US-S7-01): the stop duration is stored, the timetable shows the day, stops are dragged, resized and moved
  with the keyboard, the panes are resizable, Undo and Ctrl+Z take back the last change, and saves are faster
  ([#237](https://github.com/MESW-LES-2627/les-project-group-7/pull/237), [ADR-013](../../design.md)).
- Time fields in 24 hours in every browser, with a `TimePicker` (#230, [#232](https://github.com/MESW-LES-2627/les-project-group-7/pull/232)).
- Tests and CI: the untested routes and components are covered (#219, #221), the coverage threshold is raised from
  92/94/90/92 to 97/95/94/97 (#223, #237), the CI reports the coverage and drops SonarCloud (#215, #218), and the
  acceptance criteria are linked to tests and checked by `lint:docs` (#220, #222).
- Pipeline: the deploy tries the migration step once more when the database did not answer
  ([#227](https://github.com/MESW-LES-2627/les-project-group-7/pull/227)).
- Rules: the Product Owner's planning and documentation changes go to `dev` without approval
  ([#212](https://github.com/MESW-LES-2627/les-project-group-7/pull/212)), and the rulesets of `dev` and `main` are files
  of the repository ([#233](https://github.com/MESW-LES-2627/les-project-group-7/pull/233)). Issue #205, which applies them on GitHub, is still open.
- Release checklist: README, known issues and the docs match what was built (#206,
  [#245](https://github.com/MESW-LES-2627/les-project-group-7/pull/245)).

## Not done

- #228 Refactor the code smells of the design report (epic): not started as an iteration task, it stays in the backlog
  with the smells written in section 6 of the design report.
- #207 The demo scenario on `prod` and the usability pass: runs after the merge of `dev` into `main`.
- The Stretch stories S1 to S6, S8, S10 and S12 to S17 stay in the backlog. S7 and S18 are already built (see above).
