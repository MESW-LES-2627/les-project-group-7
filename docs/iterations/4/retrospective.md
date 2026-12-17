# Retrospective — Iteration 4

Group 7 · MESW LES 2026-27 · Iteration 4 (4 to 18 Dec 2026)

This retrospective is about how we worked: planning, coordination, reviews and the rules we set ourselves. The facts come
from the [sprint plan](../../sprints/sprint-4-plan.md), the pull requests and GitHub, on 17 Dec 2026. This is a draft, and
the team confirms it in the retrospective meeting and changes what it does not agree with.

## What went well

- Whole stories again, and all of them. The 6 planned stories (E8, D2-01, D2-02, S9, S11 and S19) have all their issues
  merged, and none is half done. The two last MVP features, the generator and the lists, are in `dev`.
- The plan came on the first day. It was merged on Mon 7 Dec ([#210](https://github.com/MESW-LES-2627/les-project-group-7/pull/210)),
  with an estimate for each task, the order of merges and the tag `sprint-4-start`. In Iteration 3 it came 5 days late.
- The checks got stronger. The coverage threshold went from 92/94/90/92 to 97/95/94/97 with a real coverage of about
  98/96/95/98 ([#237](https://github.com/MESW-LES-2627/les-project-group-7/pull/237)), and `lint:docs` now checks that
  each acceptance criterion points to a test ([#222](https://github.com/MESW-LES-2627/les-project-group-7/pull/222)).
- Reviews. 20 of the 23 pull requests merged in the iteration have an approval from a teammate (12 of 17 in Iteration 3).
- A usability problem found by using the product was fixed in the same iteration: the planner got a timetable, resizable
  panes and Undo ([#237](https://github.com/MESW-LES-2627/les-project-group-7/pull/237)).

## What went badly

### Planning

| Milestone of the plan                | Planned    | What happened                                                                     |
| :----------------------------------- | :--------- | :-------------------------------------------------------------------------------- |
| #147 and #48 merged (unblock others) | Tue 8 Dec  | #147 on Sun 13, #48 on Thu 17.                                                    |
| #74 and #201 merged                  | Wed 9 Dec  | #74 on Sun 13, #201 (with #203) on Thu 17.                                        |
| #202, #49 and #208 merged            | Thu 10 Dec | #202 on Sun 13, #208 on Wed 16, #49 on Thu 17.                                    |
| #75, #76, #51 and #203 merged        | Fri 11 Dec | #76 on Mon 14, #75 on Tue 15, #51 and #203 on Thu 17.                             |
| Checkpoint of the board and open PRs | Mon 14 Dec | No `sprint-4-checkpoint.md`, no record of it.                                     |
| #52, #171 and #209 merged            | Mon 14 Dec | #171 on Tue 15, #52 and #209 on Thu 17.                                           |
| Freeze                               | Wed 16 Dec | 6 pull requests of stories merged on Thu 17 (#234, #238, #239, #240, #241, #244). |

- The plan was kept in order but not in dates. Every unblocking task was late, and the Lists API (#48) was the last one
  of its story: #49, #51 and #52 waited for it and the whole of D2 was merged on the last day.
- Scope was added without removing anything again. The planner usability (#236), the time picker (#230) and the coverage
  work (#223) were not in the plan, and nothing came out of it.
- The checkpoint left no trace for the second time, so the late tasks were not decided there.

### Delivery

- The work arrived at the end, worse than before. 9 of the 23 pull requests were merged on the last day, 17 Dec, and the
  plan wanted the freeze on 16 Dec. In Iteration 3 it was 7 of 17 on the last two days.
- The release steps are squeezed. The merge of `dev` into `main`, the demo on `prod` (#207) and the tag all depend on
  merges of the same day, so a problem found on `prod` has no time to be fixed in the iteration.
- #228 (refactor of the code smells) and #207 (demo on `prod`) are not done.

### Reviews and rules

- 3 of the 23 pull requests have no approval from a teammate: #231, #233 and #239.
- The required checks and the approval are still not applied on GitHub. The rulesets are files of the repository (#233),
  and #205 is open, so for the second iteration a merge without approval or a push to `dev` is possible.

## Reflection

### What went well and what went badly

The stories are the good news. All six planned stories are done, the last two MVP features are in `dev`, and the coverage
is at 98%. The cost was the end of the iteration. Tasks that were planned for 8 to 11 Dec were merged on 13 to 17 Dec, and the
review, the fixes and the release steps all landed on the same few days. The plan was good on paper (estimates, order of
merges, whole stories) but nothing checked it during the iteration. The checkpoint of 14 Dec would have been the place to cut
or move the late tasks, and it left no record. We said the same after Iteration 3 and did not change it, so this is a habit of
the team more than bad luck.

Two other things worked against us. Work that was not in the plan (the planner, the time picker, the coverage) was taken on
without taking anything out, so the plan stopped describing what we did. And the rules we wrote for ourselves, such as the
freeze and the approval of a teammate, were still only text, because nothing in GitHub enforced them.

### Two people carried most of the project

Most of the work was done by two of the five members. They opened 17 of the 23 pull requests of the iteration (12 and 5),
and all 22 approvals on those pull requests are theirs (12 and 10). The other three members opened 6 pull requests between
them (3, 2 and 1), and none reviewed a pull request in a way that GitHub records as an approval. Several tasks of the plan
were finished by someone other than the assignee: the Lists API (#48) in #244, and the charge parser and the price on the
place page (#201, #203) in #241. The two members also have the most work outside the stories: the CI, the tests, the
documentation, the rulesets and the planner.

This is not a complaint about effort, and we do not know every reason behind these numbers: the other members may have had
other courses, deadlines or work that GitHub does not show. What we can say is that the project depended on two people more
than the plan said. The plan gave them 32 of 68 points and spread the rest over three people. When a task of a third person
was late, the two members took it, which probably made the last week fuller for them.

### Working in a professional way with a small active team

Even with two people doing most of the work, the way we worked stayed professional, and that is worth keeping:

- Every change went through a pull request with a description, the CI checks and, almost always, an approval of a teammate.
- Design decisions are written down as ADRs, and the code follows them. [ADR-013](../../design.md) was written with the
  planner and the diagrams were updated in the same pull request.
- Tests came with the code, and the coverage thresholds were raised on purpose, from 92/94/90/92 to 97/95/94/97.
- The documentation (README, glossary, acceptance criteria, AI log) was kept up to date, and `lint:docs` fails when it is not.
- Production was protected by the pipeline (`dev` first, then `main`) and the migrations have a checklist.

There is also a risk in it. When two people write and review almost everything, a review is a check by someone who knows the
code too well, and there is nobody to ask about the parts they did not write. Knowledge of the planner, the generator and
the pipeline sits with them. If one of them is absent, the project stops.

### What we take from it

- A task that is late and unblocks others goes to the people with free time on the day, not to the two members by default.
  The checkpoint decides this, and it is written down.
- The plan counts reviews as work. A review is a task with an owner and an estimate, spread over all members.
- Every member reviews at least one pull request of a teammate in each iteration, so the knowledge does not stay in two heads.
- The two members who carried the project say when they are full, and the plan is changed on that day instead of at the end.

## Did we do what Iteration 3 said?

| Action of the Iteration 3 retrospective                                                       | Done?   | Evidence                                                                                     |
| :-------------------------------------------------------------------------------------------- | :------ | :------------------------------------------------------------------------------------------- |
| The plan is merged on the first day, with an estimate per task, and the start is tagged.      | Yes     | [#210](https://github.com/MESW-LES-2627/les-project-group-7/pull/210), tag `sprint-4-start`. |
| The tasks that unblock others are merged in the first week, and week 2 has no dependent task. | No      | #48 and #201 were merged on 17 Dec, and #49, #51, #52 and #203 waited for them.              |
| The checkpoint is written down.                                                               | No      | There is no note in `docs/sprints`.                                                          |
| A story added during the iteration replaces one of the same size, and the plan says so.       | No      | #236, #230 and #223 came in and the plan was not changed.                                    |
| Pull requests are open two days before the freeze.                                            | No      | 6 pull requests of stories were merged the day after the freeze.                             |
| An admin sets the required checks and one approval on `dev` and `main`.                       | In part | Rulesets as files in #233, #205 still open.                                                  |
| The order of merges is agreed when two people need the same file.                             | Yes     | The plan has a section for it.                                                               |

## What we would change after the MVP

| Action                                                                                                      | How we know it happened                                                       |
| :---------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| An unblocking task is the first one started, and it is merged before the others that wait for it start.     | The merge date of each unblocking task is before the start of its dependents. |
| The checkpoint has a file with a decision for each late task, made on the day.                              | `docs/sprints/sprint-N-checkpoint.md` exists on the day of the checkpoint.    |
| The branch protection is set on the first day of the iteration, not as a task of the iteration.             | A merge without approval is refused by GitHub.                                |
| A task added in the middle replaces one of the same size, and the plan is changed in the same pull request. | The plan shows what came in and what went out.                                |
