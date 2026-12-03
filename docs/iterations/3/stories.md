# Stories in Iteration 3

Group 7 · MESW LES 2026-27 · Iteration 3 (20 Nov to 4 Dec 2026)

The stories planned for this iteration (see [sprint-3-plan.md](../../sprints/sprint-3-plan.md)), with the issues and the
pull requests that deliver them. A story counts as done only when all its issues are merged (see the
[Definition of Done](../../definition-of-done.md)). The acceptance criteria of each story are in
[user-stories.md](../../user-stories.md). State on 3 Dec 2026, to be checked again when the tag is created.

## Done

| Story | Issues | Pull requests |
| :---- | :---- | :---- |
| US-E4-01 Build an itinerary by hand (#58) | #144 Itinerary settings API, #145 Itinerary settings box (the other issues of the story were done in Iteration 2) | #182, #196 |
| US-E5-01 See the best places nearby while planning (#62) | #63 Nearby ranking function, #64 Suggestions panel on a stop | #183, #189 |
| US-E6-01 Warn when a visit is outside opening hours or my hour limits (#65) | #66 Opening-hours check, #146 Hour-limits check, #67 Warning on the stop | #181, #188, #199 |
| US-E6-02 Compare the trip's average price with the budget (#68) | #69 Trip average, #70 Average and warning in the trip view | #179, #193, #180 |
| US-E7-01 See the walking time between stops (#71) | #72 Estimates in the day view | #194 |
| US-P1-01 Use the app on any browser and phone (#77) | #78 Responsive check and fixes for the existing pages | #195 |
| US-P1-02 Clear feedback and the same behavior on every page (#185) | #186 Trip pages, #187 Place, review and account pages. The findings are in [usability.md](usability.md) | #198, #192 |

The issues #65, #67, #71 and #185 are still open on GitHub although their pull requests are merged: the pull requests
target `dev`, so the issues are closed by hand.

## Started, not done

| Story | Done | Missing |
| :---- | :---- | :---- |
| US-P2-01 Separate dev and prod environments (#79) | The two environments exist and are deployed by the workflow of the repository ([deployment.md](../../deployment.md)) | #80 Pipeline for dev and prod with real PostgreSQL and SonarCloud: pull request #152 is open |

## Not planned for this iteration

- US-E8-01 (the basic generator, #73 with #74, #75, #76 and #147) and the lists of saved places (US-D2, #47 to #52) moved
  whole to Iteration 4, as the plan says. The first algorithm of the generator is in `src/domain/itinerary/itinerary.ts`
  and is not connected to the app.
- US-S11-01 Show the ticket price from OpenStreetMap (#190, Stretch): pull request #191 is open.

## Other work in the iteration

- The Iteration 2 pull requests that were left in review: the saved places page and the visited places page (#160, #166),
  the trip planner on one screen (#169, #174).
- A place found on the map and reviewed is saved in the city it is in, and refused outside Porto, Paris and Berlin
  (#197). Before, it was always saved in Porto.
- The budget levels are defined once (#193), so a level that the settings accept always works in the trip average.
- The pull requests of the last days were built together with `dev` and tested in a real browser before they were
  merged: the walking estimate was made equal to the one of the suggestions near a stop (#194), the delete button
  kept its hover after the colour change (#198), and the warnings of a stop follow the limits as soon as they are saved
  (#199).
- Design report (DOO) of the iteration: three pattern instances and three code smells with refactorings, the domain
  model and the component diagram brought up to date ([design.md](../../design.md)).
