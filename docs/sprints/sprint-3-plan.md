# Sprint 3 plan (Iteration 3)

Group 7 · Iteration 3 (20 Nov to 4 Dec 2026, same as the Iteration field on board #20)

Rules from the Iteration 2 retrospective: no PR is merged without a teammate's approval, one PR covers one issue ("Part of #N"), the freeze holds, the pipeline runs, the sprint start has a tag, and someone who is not the author uses the product on `dev` in the first week.

Rule for this sprint: **a story comes in only if all its tasks come in, and no epic is left half done.** What does not fit whole moves whole to Iteration 4.

## Calendar

| Date       | Milestone                                                                              |
| :--------- | :------------------------------------------------------------------------------------- |
| Tue 24 Nov | Planning, estimates agreed, tag `sprint-3-start`                                       |
| Thu 26 Nov | #66 and #146 merged: unblock #67. #144 merged: unblocks #145                           |
| Fri 27 Nov | `docs/iterations/3/usability.md` (someone who is not an author uses the demo on `dev`) |
| Mon 30 Nov | Checkpoint: board and open PRs of each member                                          |
| Wed 2 Dec  | Freeze: nothing new from a story is merged after this day                              |
| Thu 3 Dec  | Review fixes only. `prod` ready for the review                                         |
| Fri 4 Dec  | End of the iteration, demo and retrospective                                           |

## Stories closed whole in this iteration

| Epic | Story                                                  | Tasks (all)                                |
| :--- | :----------------------------------------------------- | :----------------------------------------- |
| E4   | #58 US-E4-01 Build an itinerary by hand                | #144, #145 (the others are already merged) |
| E5   | #62 US-E5-01 Nearby suggestions                        | #63, #64                                   |
| E6   | #65 US-E6-01 Warn outside opening hours or hour limits | #66, #146, #67                             |
| E6   | #68 US-E6-02 Average price vs budget                   | #69, #70                                   |
| E7   | #71 US-E7-01 Walking time between stops                | #72                                        |
| P1   | #77 US-P1-01 Any browser and phone                     | #78                                        |
| P2   | #79 US-P2-01 Dev and prod environments                 | #80                                        |

## Issues and assignees

Estimates are left for planning: each person estimates their own.

| Assignee         | Issues                                                                  |
| :--------------- | :---------------------------------------------------------------------- |
| GalaxyXYZ888     | #144 Settings API, #146 Hour-limits check, #80 Pipeline (co-owner)      |
| joaopachecowork1 | #66 Opening-hours check, #63 Nearby ranking, #64 Suggestions panel, #80 |
| mclcavalcante    | #78 Responsive, #145 Settings box, #72 Estimates in the day view        |
| JorgeCaldas78    | #69 Trip average, #70 Average in the trip view, #67 Warning on the stop |

## Order per person

| Who              | Week 1 (24–27 Nov)                    | Week 2 (30 Nov–2 Dec)       |
| :--------------- | :------------------------------------ | :-------------------------- |
| GalaxyXYZ888     | #144 and #146 (merged by Thu 26), #80 | #80 merged                  |
| joaopachecowork1 | #66 (merged by Thu 26), #63           | #64, review of #80          |
| mclcavalcante    | #78                                   | #145 after #144, #72        |
| JorgeCaldas78    | #69                                   | #70, #67 after #66 and #146 |

## Dependencies

- #67 waits for #66 and #146. #145 waits for #144. #64 waits for #63. #70 waits for #69.
- #72 and #67 use the Stops API, which is already merged.

## Outside Iteration 3 (whole in Iteration 4)

- E8 #73 and the tasks #74, #75, #76 and #147. Depends on #144, #146 and #66.
- D2 #47 to #52 (lists).
- The Stretch stories (S1 to S19).

## Risk

- If #66 or #146 misses the merge on Thursday 26, #67 and story #65 do not close. In that case the decision is made at the 30 Nov checkpoint, and the whole story moves to Iteration 4 instead of being left half done.
