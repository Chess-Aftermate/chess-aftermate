# Phase 2 plan: full review

Goal: trustworthy labels, the four missing ones, and a reason for every weak move. Ends at Gate 2.

## What was measured first (19 December 2026)

| Finding | Effect on the plan |
| --- | --- |
| One review peaks at 341 MB. A second in the same panel reaches 393 MB, because memory from stopped workers lingers. | Reuse the workers between reviews (step 1). |
| A smaller engine hash (8 or 4 MB) saves nothing: 391 and 394 MB. | The fix proposed at Gate 1 is dropped. |
| 3 workers peak at 349 MB, but Pass 1 takes 4.7 s of its 5 s. | Stay at 4 workers. |
| The PRD's Pass 2 rule selects 56 of 62, 52 of 52 and 64 of 67 moves in the saved games. | It is a second full pass, about 37 s for 80 plies. Narrow it (change 1). |
| The CC0 `chess-openings` data is 56 kB compressed and names the opening in all 43 saved games. The book part ends after about 3 plies. | Use it for both Book and opening names (change 2). |

## Changes to the PRD

Approving this plan approves these.

1. **Narrower Pass 2 (FR-3.4).** Re-check a move when its loss is 10 or more, or within 1.5 points of the 5, 10 or 20 boundary, or when it may be Brilliant, Great or Miss. Skip moves that match the engine's first choice, unless they may be Brilliant or Great. In the saved games this gives 16 to 36 positions before adding those candidates, or about 7 to 17 s.
2. **One opening file instead of a Polyglot book (FR-4.2).** Book labels will usually cover only the first moves of a game, but the data is free to use and adds almost nothing to the package.
3. **Reading moves from the page is deferred (FR-1.2, source 3).** Both other sources worked in every real capture. This one would break whenever chess.com changes its page. Paste PGN stays the last resort.
4. **The "Open review" button shows on any live game page, not only finished ones.** Knowing that a game is over would mean reading the page. The panel already refuses a game in progress.
5. **A reference set that a person can really label.** Nobody can tell Best from Excellent by eye, and 30 full games is about 2,000 decisions. You mark only moves that stand out: Brilliant, Great, Miss, Inaccuracy, Mistake or Blunder. Everything else counts as fine. Gate 2 uses 10 games, and the full 30 are needed before launch. The 80% and 95% targets apply to the marked moves and to the moves we mark.

## Steps

Each step ends with passing tests and a local commit.

1. **Trial feedback and Phase 1 leftovers.** Fix what your trial turned up. Reuse workers between reviews, stop them after a few idle minutes, and check that memory stays flat over five reviews. Split the work behind the occasional stall.
2. **Pass 2.** Select critical positions, search them deeper, largest loss first, and update labels. Labels stay grey until final, with "Refining 12 of 18 moments".
3. **Exchange evaluation and the new labels.** `see.ts`, then Book, Brilliant, Great and Miss, each with the PRD's unit cases. Brilliant stays strict: a false one is worse than a missed one.
4. **Explanations.** All motifs in FR-5.2, each with its own test positions, and the generic sentence as the fallback.
5. **Eval graph, key moments and "Show line".** Keyboard and screen-reader access included.
6. **Saved reviews, modes and settings.** IndexedDB with limits, instant reopening, resume after closing the panel, Fast, Standard and Deep, and a clear button.
7. **"Open review" button on chess.com,** in our own style.
8. **Reference set.** A small local page, never shipped, where you step through a game and press a key on moves that stand out. It hides our labels so they cannot influence you. `pnpm reference` then prints the report, and thresholds are tuned once.
9. **Full measurement,** repeated runs, in the real side panel where possible.

## Risks

| Risk | Response |
| --- | --- |
| Tuning on the same 10 games we are judged on | Tune on 6 and report on the other 4. The result is a first indication, not proof. |
| Great and Brilliant candidates push Pass 2 over 30 s | Cap the number of positions, keeping the largest losses. |
| An explanation names the wrong idea | Say nothing specific unless the engine's line confirms it. |

## Gate 2

- All acceptance criteria pass, with AC-2 as changed in Phase 0.
- Final labels within 30 s (typical run), memory under 400 MB across repeated reviews, cached review within 200 ms.
- The reference report on 10 games: exact, within one step, Brilliant precision and a confusion matrix.

## Needed from you

1. **Now:** what your Phase 1 trial showed. Which labels looked wrong, and did the board turn to your side when you played Black?
2. **At step 8:** mark the moves that stand out in 10 of your games.
