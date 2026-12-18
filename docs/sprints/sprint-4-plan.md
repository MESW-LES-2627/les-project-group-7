# Sprint 4 plan (Iteration 4)

Group 7 · Iteration 4 (4 to 18 Dec 2026, same as the Iteration field on board #20). This is the last iteration, and the final MVP release is on 18 Dec.

Rules from the Iteration 3 retrospective: the plan is merged on day one with estimates and a tag, week 2 has no dependent task, the checkpoint is written down, the order of merges is below, and an admin sets required checks and one approval (N1).

Rule kept from Iteration 3: a story comes in only if all its tasks come in, and no epic is left half done.

## Calendar

| Date       | Milestone                                                                                          |
| :--------- | :------------------------------------------------------------------------------------------------- |
| Mon 7 Dec  | Planning, estimates agreed, plan merged, tag `sprint-4-start`                                      |
| Tue 8 Dec  | #147 and #48 merged: unblock #76, #49 and #51                                                      |
| Wed 9 Dec  | #74 merged: unblocks #75 and #76. #201 merged: unblocks #203                                       |
| Thu 10 Dec | #202, #49 and #208 merged                                                                          |
| Fri 11 Dec | #75, #76, #51 and #203 merged. The pull request of #52 is open                                     |
| Mon 14 Dec | Checkpoint (note in `docs/sprints/sprint-4-checkpoint.md`). #52, #171 and #209 merged. R2 on `dev` |
| Wed 16 Dec | Freeze: nothing new from a story is merged after this day                                          |
| Thu 17 Dec | `dev` goes to `main`, `prod` ready for the review. The demo scenario of `mvp.md` runs on prod (R2) |
| Fri 18 Dec | Review and final MVP release, tag `iter-4`, CLAIM, stories and retrospective                       |

## Stories closed whole in this iteration

| Epic | Story                                                      | Tasks (all)                                     |
| :--- | :--------------------------------------------------------- | :---------------------------------------------- |
| E8   | #73 US-E8-01 Generate an itinerary                         | #147, #74, #75, #76                             |
| D2   | #47 US-D2-01 Manage my lists                               | #48, #49                                        |
| D2   | #50 US-D2-02 Put places in lists                           | #51, #52                                        |
| S11  | #96 US-S11-01 See ticket prices from OpenStreetMap         | #201, #202, #203 (#190 is closed as superseded) |
| S9   | #94 US-S9-01 Mark reviews as helpful                       | #208, #209                                      |
| S19  | #104 US-S19-01 Discover places that are not yet in catalog | #171 (its only task)                            |

E8 and D2 are the last MVP features. S9, S11 and S19 are Stretch and come in because they fit whole.

## Issues, estimates and assignees (68 points)

Estimates are a proposal, and each person confirms their own at the planning. Size on the board: 1 to 2 points XS, 3 S, 5 M, 8 L.

| Assignee         | Issues                                                                                                                                      | Pts |
| :--------------- | :------------------------------------------------------------------------------------------------------------------------------------------ | :-: |
| joaopachecowork1 | #74 Generator rules (8), #75 Visit times inside the hour limits and opening hours (5), #171 One function saves a place from the map (5)     | 18  |
| GalaxyXYZ888     | #147 Generation input (3), #76 Generate button, replace confirmation and saving (5), #202 Save the charge tag (5), N1 Branch protection (1) | 14  |
| alamindawancmt   | #201 Charge parser (2), #48 Lists API (3), #51 List entries API and bookmark cascade (5)                                                    | 10  |
| mclcavalcante    | #49 Lists UI (5), #52 "Add to list" UI (5)                                                                                                  | 10  |
| JorgeCaldas78    | #208 Helpful votes API (5), #209 Helpful button and sort (3), #203 Price on the place page (3), R1 (3), R2 (2)                              | 16  |

The generator, the migration with its backfill, the ADR-011 refactor and the Generate panel are with joaopachecowork1 and GalaxyXYZ888, who work together on E8. alamindawancmt has the APIs of D2 and the parser, mclcavalcante the screens of D2, and JorgeCaldas78 the helpful votes, the price on the place page and the release checklist.

New issues:

| Issue     | What                                                                                                                                                      | Pts |
| :-------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- | :-: |
| N1 (#205) | Required checks and one approval on `dev` and `main`                                                                                                      |  1  |
| R1 (#206) | Release checklist: README (run, deploy, environment variables, load the data), known issues, and vision, mvp, design and glossary matching what was built |  3  |
| R2 (#207) | The demo scenario on `dev` and then on `prod`, and a usability pass by someone who did not write the pages                                                |  2  |

Iteration 2 planned 64 points for 4 people in 14 days. This plan has 68 points for 5 people in 12 days. joaopachecowork1 has 18, as in Iteration 2, and JorgeCaldas78 has 16, with S9 as his Stretch story.

## Order per person

| Who              | Mon 7 – Tue 8                             | Wed 9 – Fri 11                                                       | Mon 14 – Wed 16                                   |
| :--------------- | :---------------------------------------- | :------------------------------------------------------------------- | :------------------------------------------------ |
| joaopachecowork1 | #74                                       | #74 merged Wed 9, #75 merged Fri 11, #171 starts after #202 (Thu 10) | #171 merged Mon 14, reviews                       |
| GalaxyXYZ888     | N1 (Mon), #147 merged Tue 8, #202 started | #202 merged Thu 10. #76 wired after #74 and #147, merged Fri 11      | Reviews, fixes                                    |
| alamindawancmt   | #201 started, #48 merged Tue 8            | #201 merged Wed 9. #51 after #48, merged Fri 11                      | Fixes, help where late                            |
| mclcavalcante    | #49 and #52 skeletons on fake data        | #49 wired after #48, merged Thu 10. #52 wired after #51 on Fri       | #52 merged Mon 14, fixes                          |
| JorgeCaldas78    | #208 (R1 audit when waiting)              | #208 merged Thu 10, #203 merged Fri 11, #209 wired Fri               | #209 merged Mon 14, R2 on `dev`, R1 merged Tue 15 |

A skeleton is the screen on fake data, with the API contract written in the issue (as #61 was in Iteration 2). Each person wires it in week 1, so no task starts in week 2 waiting for another one.

## Dependencies and order of merges

- #209 waits for #208 (the screen starts on fake data). #75 waits for #74. #76 waits for #74 and #147. #49 and #51 wait for #48. #52 waits for #51. #203 waits for #201 and #202. #171 waits for #202.
- #74 is merged before #75 (same person). #202 is merged before #171 starts, because both change the reviews route and the stops route, and they have two owners. #49 is merged before #52 (both change the My places view, same owner). #147 is merged before #76 (both change the itinerary settings box).

## Outside Iteration 4

- The Stretch stories S1 to S6, S8, S10 and S12 to S17 stay in the backlog. S7 and S18 are not planned: S7 comes with the planner usability pass (#236) and S18 was already built (ADR-004).

## Risk and cut line

- At the checkpoint of Mon 14 Dec a late E8 or D2 task comes first, and Stretch stops. #171 goes back to the backlog whole, then S9, then S11.
- #202 needs the migration on `dev` and `prod`, and then the backfill (a dry run first). It goes in the checklist of the pull request of Thu 17 Dec.
