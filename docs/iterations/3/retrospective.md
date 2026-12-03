# Retrospective — Iteration 3

Group 7 · MESW LES 2026-27 · Iteration 3 (20 Nov to 4 Dec 2026)

This is a draft, written from what the repository and the pull requests show. The team confirms it in its
retrospective meeting and changes what it does not agree with.

## What went well

- Six of the seven stories of the plan are merged whole, as the plan asked: nothing is left half done. A person can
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

## What did not go well

- The freeze of 2 Dec was not kept: of the 15 pull requests merged after the plan, 5 were merged on 3 Dec (#194, #195,
  #196, #198, #199), all of them tasks of a story, and the review of each one was done in a few hours.
- The pipeline (#80, pull request #152) is still open, so US-P2-01 is not done, and the tests and SonarCloud do not
  run on pull requests.
- Three pull requests touched the same editor file and its test file at the same time (#194, #198, #199), and the last
  ones had to be reconciled by hand. One of the results was the stale limits of #199. The file is the Large Class of
  section 6.1 of the design report.
- A pull request was written with a placeholder e-mail as author (#199), so GitHub does not show who wrote it.
- The issues stay open after their pull request is merged (#65, #67, #71, #185).
- The start of the iteration has no tag (`sprint-3-start`) and no snapshot file.

## What we change

- Pull requests ready before the freeze, not on the day after it. A task that is not ready on the freeze day moves to the
  next iteration with its story.
- Two people do not change the same file in the same days without agreeing on the order of the merges. Splitting the
  itinerary editor (section 6.1) is planned before the next stories of the editor.
- The pipeline pull request is reviewed first in Iteration 4.
- Every commit uses the author's own name and e-mail.
- Issues are closed when their pull request is merged, and the start of the iteration is tagged.
