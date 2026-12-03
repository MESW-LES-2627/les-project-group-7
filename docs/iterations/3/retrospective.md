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

## What we change

- Two people do not change the same file in the same days without agreeing on the order of the merges. Splitting the
  itinerary editor (section 6.1) is planned before the next stories of the editor.
- A repository admin sets `SONAR_TOKEN` and the required checks on `dev` and `main`.
- The start of the iteration is tagged.
