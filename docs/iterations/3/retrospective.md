# Retrospective — Iteration 3

Group 7 · MESW LES 2026-27 · Iteration 3 (20 Nov to 4 Dec 2026)

This retrospective is about how we worked: planning, coordination, reviews and the rules we set ourselves. The facts come
from the [sprint plan](../../sprints/sprint-3-plan.md), the pull requests and GitHub. This is a draft: the team confirms
it in the retrospective meeting and changes what it does not agree with.

## What went well

- **Whole stories only.** The plan took a story in only with all its tasks, and left E8 and D2 out whole. The 7 planned
  stories are done and none is half done, which was the problem of Iteration 2.
- **The dependencies were written in the plan.** The tasks that unblock others were put in the first week, and #66,
  #144 and #146 were merged 1 to 3 days after their date. Nobody was blocked for the whole second week.
- **Reviews that test the work.** The reviewer built the pull request together with `dev`, used it in a real browser
  and wrote what failed before approving. Three pull requests (#194, #198, #199) were fixed and merged the same day,
  and the fixes were pushed to the author's branch only when the team asked for it.
- **One issue per pull request held.** A bug found while reviewing went to its own pull request (#197) instead of being
  mixed into the one under review.
- **Someone other than the author used the product.** The usability review was done by a person who did not write the
  pages, and each problem in [usability.md](usability.md) has a decision. It turned into a story with an owner for each
  part (US-P1-02).

## What went badly

### Planning

| Milestone of the plan                      | Planned | What happened                                                              |
| :----------------------------------------- | :------ | :------------------------------------------------------------------------- |
| Planning and tag `sprint-3-start`          | 24 Nov  | Plan merged on 25 Nov (#178), 5 days after the start. No tag, no snapshot. |
| #66, #144 and #146 merged (unblock others) | 26 Nov  | #66 and #144 on 27 Nov, #146 on 29 Nov.                                    |
| Usability review                           | 27 Nov  | Merged on 2 Dec.                                                           |
| Checkpoint of the board and open PRs       | 30 Nov  | No record of it.                                                           |
| Freeze                                     | 2 Dec   | 6 pull requests of stories merged on 3 Dec.                                |

- **The plan came late.** The iteration started on 20 Nov and the plan was ready on 24 Nov, so the first week had 3
  working days.
- **No estimates.** The plan says "each one estimates their own" at the planning, but the estimates were not written
  down. We cannot compare what we expected with what happened, and an overloaded week did not show in the plan.
- **The second week was overloaded with dependent tasks.** 4 of its 6 tasks waited for another one (#64, #67, #70,
  #145). Each delay pushed the end: #146 was 3 days late, so #67 was only opened on 3 Dec. The three tasks of one member
  were all opened on 1 Dec.
- **Scope was added without removing anything.** US-P1-02 came out of the usability review in the middle of the
  iteration and was not in the plan.
- **The checkpoint of 30 Nov left no trace**, so the late tasks were not decided there, as the risk section of the plan
  asked.

### Delivery

- **The work arrived at the end again.** 7 of the 17 pull requests were merged on 2 and 3 Dec. In Iteration 2 it was 14
  of 21 on the last two days. It improved, but it is the same problem.
- **The freeze was not kept.** 6 pull requests of stories were merged on 3 Dec (#152, #194, #195, #196, #198, #199).
- **A pull request stayed open too long.** The pipeline (#152) was open from 15 Nov to 3 Dec. It had two owners and no
  date for its review, so no pull request of the iteration ran through it.

### Reviews and rules

- **The approval rule of the Definition of Done was not met again.** 5 of the 17 pull requests have no approval from a
  teammate (#178, #182, #183, #188, #192). On #183 the only review was a Copilot comment that could not run. A docs
  commit went to `dev` without a pull request (`b73cb45`).
- **Nothing enforces the rules.** `dev` and `main` have no required checks and no required approval, so a red CI, a
  merge without approval or a push straight to `dev` are all possible.

### Coordination

- **Three people changed the same file in the same days** (#194, #198, #199) without agreeing on the order of the
  merges. The last ones were reconciled by hand, and one problem (the stale limits of #199) came from that.

## Did we do what Iteration 2 said?

| Action of the Iteration 2 retrospective                                                         | Done?         | Evidence                                                                                       |
| :---------------------------------------------------------------------------------------------- | :------------ | :--------------------------------------------------------------------------------------------- |
| A teammate other than the author uses the product on `dev` and writes down what got in the way. | Late          | [usability.md](usability.md), merged on 2 Dec instead of 23 Nov.                               |
| No pull request is merged without an approval from a teammate.                                  | In part       | 12 of 17 have one; #178, #182, #183, #188 and #192 do not.                                     |
| A pull request covers one issue and says "Part of #N".                                          | Mostly        | #193 covers #69 and #70.                                                                       |
| The freeze is kept: after Wed 2 Dec nothing new of a story is merged.                           | No            | 6 merged on 3 Dec.                                                                             |
| The pipeline runs.                                                                              | Yes, on 3 Dec | [#152](https://github.com/MESW-LES-2627/les-project-group-7/pull/152); no required checks yet. |
| The start of each sprint is tagged.                                                             | No            | There is no `sprint-3-start`.                                                                  |

## What we change in Iteration 4

| Action                                                                                                                                           | How we know it happened                                                                                             |
| :----------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| The plan is merged on the first day of the iteration, with an estimate for each task, and the start is tagged.                                   | The plan's pull request is merged on the first day, it has an estimate column, and the tag `sprint-4-start` exists. |
| The tasks that unblock others have a merge date in the first week, and the second week has no task that waits for another one.                   | The "order per person" table of the plan has no dependent task in week 2.                                           |
| The checkpoint happens and is written down: for each late task, the team decides to keep it or move its story whole to the next iteration.       | A short note of the checkpoint in the sprint folder, with a decision for each late task.                            |
| A story added during the iteration replaces one of the same size, and the change is written in the plan.                                         | The plan shows what came in and what went out.                                                                      |
| Pull requests are open for review at least two days before the freeze, and a pull request open for more than a week is raised at the checkpoint. | No pull request of a story is opened on the freeze day or later.                                                    |
| An admin sets the required checks and one required approval on `dev` and `main`.                                                                 | The branch protection of GitHub refuses a merge without them, and a push straight to `dev`.                         |
| When two people need the same file in the same days, they agree on the order of the merges first.                                                | The order is written in the issue or the pull request.                                                              |
