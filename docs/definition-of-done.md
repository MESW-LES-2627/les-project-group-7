# Definition of Done

Group 7 · MESW LES 2026-27

Work is **Done** only when every rule that applies to it is true. Work that does not
meet the rules goes back to the backlog. The rules are short on purpose, so we can check
all of them at every pull request.

Three levels: [Story](#1-story-done) (merged into `dev`),
[Iteration](#2-iteration-done) (`dev` goes to `main` and prod, every two weeks) and
[Release](#3-release-done) (final MVP, 18 Dec 2026).

---

## 1. Story Done

A story or task is Done when it is merged into `dev` and all of this is true.

- [ ] The issue has acceptance criteria that a person can check, and says which
      MVP feature it belongs to (see [mvp.md](mvp.md)).
- [ ] One teammate other than the author reviewed and approved it.
- [ ] Build, lint and tests pass on the pull request (the CI of [ADR-012](design.md#adr-012-ci-on-every-pull-request-with-integration-tests-on-a-real-postgresql-and-a-coverage-threshold) runs them).
- [ ] Each acceptance criterion of the story has a test with `// @covers US-... ACn` or is marked manual in `scripts/acceptance-table.ts`; `npm run docs:acceptance` updated [acceptance-tests.md](acceptance-tests.md).
- [ ] Business rules have automated unit tests (for example rating recalculation,
      days from trip dates, opening-hours check, generator rules).

A rule can be skipped only if it clearly does not apply. Say so in the pull request.

The Product Owner can push planning and documentation changes (sprint plans, snapshots,
docs) straight to `dev` without a teammate's approval. The branch rules let the Maintain
role, which only the Product Owner holds, bypass them
([#205](https://github.com/MESW-LES-2627/les-project-group-7/issues/205)). Code from
anyone goes through a pull request that a teammate approves.

`GalaxyXYZ888` can also push changes of this Definition of Done straight to `dev`: the branch rules list that user as a bypass (always). GitHub cannot limit a bypass to some files, so it is an agreement of the team to use it only for this document, and any other change goes through a pull request.

The branch rules are files in `.github/rulesets` ([deployment.md](deployment.md#branch-rules)). An admin has not imported them yet (#205 is open), so at the final release GitHub enforces none of them, and the rules above are kept by the team.

---

## 2. Iteration Done

The review dates are 23 Oct, 6 Nov, 20 Nov, 4 Dec and 18 Dec.

- [ ] Every planned story meets the story rules, or goes back to the backlog.
      Partly done stories do not count.
- [ ] Before the review (22 Oct, 5 Nov, 19 Nov, 3 Dec, 17 Dec), `prod` is
      updated through a pull request.
- [ ] `main` is deployed to prod, and the demo scenario from [mvp.md](mvp.md) (as
      far as the iteration covers it) passes on prod.
- [ ] [vision.md](vision.md), [mvp.md](mvp.md), [design.md](design.md) and the
      [glossary](GLOSSARY.md) match what was built. Changes of scope are written down.

---

## 3. Release Done

The final MVP release (18 Dec 2026) is Done when all of this is true.

- [ ] Every MVP feature in [mvp.md](mvp.md) meets the story rules.
- [ ] The full happy path scenario runs from start to finish on prod.
- [ ] No open bug blocks a main flow or loses data.
- [ ] The README explains how to run the app locally, how it is deployed, which
      environment variables it needs and how to load the places and demo data.
- [ ] The known issues are written down and honest.
- [ ] OpenStreetMap attribution ("© OpenStreetMap contributors") is shown.
- [ ] Every team member can explain how the system works.

---

## 4. Changing this document

The team can change it at any retrospective. All five members must agree, and the
change is made in git like any other.
