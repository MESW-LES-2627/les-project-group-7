# Retrospective — Iteration 3

Group 7 · MESW LES 2026-27 · Iteration 3 (20 Nov to 4 Dec 2026)

This is a draft, written from what the repository and the pull requests show. The team confirms it in its
retrospective meeting and changes what it does not agree with.

## What went well

- The stories of the plan are merged whole, as the plan asked: nothing is left half done. A person can
  now set the budget level and the hour limits of a trip, see the best places near a stop, see the average price against
  the budget, see the walking time between stops, and get a warning when a visit is outside the opening hours or the
  hour limits.
- The pages work on a phone (#195) and the trip, place, review and account pages had a UI pass with a usability list
  ([usability.md](usability.md)).
- Pull requests were built together with `dev` and tested in a real browser before they were merged, and that found
  problems before they reached `dev`: a walking estimate lower than the one of the suggestions (#194), a delete button
  without a hover (#198) and warnings that ignored the limits saved in the dialog (#199). The authors' branches were
  fixed and merged the same day.
- A bug that nobody had reported was found while reviewing and fixed in its own pull request: a place from the map
  reviewed in Paris or Berlin was saved in Porto (#197).
- The design report has the three pattern instances and three code smells that the iteration asked for.
- The pipeline (#152) is merged: every pull request now runs the format check, types, lint, knip, the tests with coverage, the build and the integration tests against a real PostgreSQL with the migrations and the seed.

## What did not go well

- The pipeline was merged the day before the end of the iteration, so no pull request of the iteration ran through it. The SonarCloud scan
  needs the secret `SONAR_TOKEN`, which is not set, and no rule requires the CI jobs before a merge, so a red CI does not
  block a pull request yet ([deployment.md](../../deployment.md#ci-on-pull-requests)).
- Three pull requests touched the same editor file and its test file at the same time (#194, #198, #199), and the last
  ones had to be reconciled by hand. One of the results was the stale limits of #199. The file is the Large Class of
  section 6.1 of the design report.
- The start of the iteration has no tag (`sprint-3-start`) and no snapshot file.
- The freeze of 2 Dec was not kept: 6 pull requests of stories were merged on 3 Dec (#152, #194, #195, #196, #198,
  #199).
- The review rule of the Definition of Done was not met again: 5 of the 17 pull requests merged into `dev` from 25 Nov
  to 3 Dec have no approval from a teammate (#178, #182, #183, #188, #192). On #183 the only review was a Copilot
  comment that said it could not review because of quota. A docs commit also went to `dev` without a pull request on
  3 Dec (`b73cb45`).
- The plan had the usability review on 27 Nov, and it was merged on 2 Dec, so the problems it found were fixed in the
  last days of the iteration.

## How the plan held

The plan is [sprint-3-plan.md](../../sprints/sprint-3-plan.md). The dates below are the merge dates of the pull requests.

| Milestone of the plan                                 | Planned | What happened                                                                                                            |
| :---------------------------------------------------- | :------ | :----------------------------------------------------------------------------------------------------------------------- |
| Planning and tag `sprint-3-start`                     | 24 Nov  | The plan was merged on 25 Nov (#178), 5 days after the start of the iteration. No tag.                                   |
| #66 and #146 merged (they unblock #67), #144 merged   | 26 Nov  | #66 and #144 on 27 Nov, #146 on 29 Nov.                                                                                  |
| Usability review on `dev`                             | 27 Nov  | Merged on 2 Dec.                                                                                                         |
| Checkpoint of the board and of the open pull requests | 30 Nov  | Nothing in the repository shows it happened.                                                                             |
| Freeze                                                | 2 Dec   | 6 pull requests of stories merged on 3 Dec: #67 (#199), #72 (#194), #78 (#195), #145 (#196), #80 (#152) and #186 (#198). |

What went well in the planning:

- The rule "a story enters only with all its tasks" worked. The 7 planned stories are done, and E8 and D2 moved whole to
  Iteration 4, so there is no story half done.
- The plan named the dependencies (#67 after #66 and #146, #145 after #144, #64 after #63, #70 after #69) and the
  tasks that unblock others were planned for the first week. They were merged 1 to 3 days after the planned date,
  and every first-week task except #78 and the pipeline (#63, #66, #69, #144, #146) was merged by 30 Nov.

What went badly in the planning:

- The iteration started on 20 Nov and the plan was only ready on 24 Nov and merged on 25 Nov, so the first week had 3
  working days.
- The plan has no estimates ("each one estimates their own" at the planning), so we cannot compare what we expected
  with what happened, and an overloaded week did not show in the plan.
- The second week was too full. 4 of the 6 tasks planned for 30 Nov to 2 Dec waited for another task (#64, #67, #70,
  #145), and the three tasks of one member (#78, #145, #72) were all opened as pull requests on 1 Dec. Each delay in the chain moved
  the end: #146 was 3 days late, so #67 was only opened on 3 Dec.
- A story was added during the iteration without taking anything out: US-P1-02 (#185, with #186 and #187) came from the
  usability review and is not in the plan.
- The pipeline (#152) was opened on 15 Nov and merged on 3 Dec. The plan gave it to two people for the two weeks, with
  no date for the review.

## Did we do what Iteration 2 said?

| Action of the Iteration 2 retrospective                                                         | Done?         | Evidence                                                                                                                  |
| :---------------------------------------------------------------------------------------------- | :------------ | :------------------------------------------------------------------------------------------------------------------------ |
| A teammate other than the author uses the product on `dev` and writes down what got in the way. | Late          | [usability.md](usability.md), merged on 2 Dec, with a decision for each row.                                              |
| No pull request is merged without an approval from a teammate.                                  | In part       | 12 of 17 have an approval; #178, #182, #183, #188 and #192 do not.                                                        |
| A pull request covers one issue and says "Part of #N".                                          | Mostly        | #193 covers #69 and #70.                                                                                                  |
| The freeze is kept: after Wed 2 Dec nothing new of a story is merged.                           | No            | 6 merged on 3 Dec.                                                                                                        |
| The pipeline runs.                                                                              | Yes, on 3 Dec | [#152](https://github.com/MESW-LES-2627/les-project-group-7/pull/152); `SONAR_TOKEN` and the required checks are missing. |
| The start of each sprint is tagged.                                                             | No            | There is no `sprint-3-start`.                                                                                             |

## What we change

- Two people do not change the same file in the same days without agreeing on the order of the merges. Splitting the
  itinerary editor (section 6.1) is planned before the next stories of the editor.
- A repository admin sets `SONAR_TOKEN`, the required checks and one required approval on `dev` and `main`, so a red
  CI or a pull request without an approval cannot be merged, and nobody can push straight to `dev`.
- Pull requests are ready for review before the freeze day. A task that is not ready on the freeze day moves to the
  next iteration with its story.
- The start of the iteration is tagged.
- The plan is merged on the first day of the iteration, with an estimate for each task, and the tasks that unblock
  others have a merge date in the first week.
- The second week has no task that waits for another one. A task whose dependency is late is decided at the checkpoint
  and moves with its story to the next iteration.
- A story added during the iteration replaces one of the same size, decided by the team and written in the plan.
