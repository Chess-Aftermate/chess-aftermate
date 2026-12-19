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

# Results (19 December 2026)

Measured in the real side panel (headless Chromium) on the reference laptop: five pasted games in a row, 52 to 80 plies, starting from a new profile. The whole run was repeated three times; ranges cover all runs.

| Budget | Target | Measured |
| --- | --- | --- |
| P1 first paint | 300 ms | 52 to 68 ms in a tab; 2.2 s on the first load after the browser starts |
| P4 Pass 1 | 5 s | 3.6 to 3.7 s for the first review (80 plies), 2.3 to 3.1 s after that |
| P5 final labels | 30 s | 8 to 19 s; 15 to 17 s for 80 plies. Now 18 to 23 s, see below |
| P6 saved review | 200 ms | 50 to 52 ms |
| P7 main-thread tasks | 50 ms | none over 50 ms in the last two runs; stepping 2.4 ms typical, 7.3 ms worst |
| P8 peak memory | 400 MB | **406 to 410 MB, not met** |
| P9 script bundle | 150 KB gzip | 74 KB |

P2 and P3 were not measured again. Deep mode took 61 s for 80 plies, with Pass 1 done after 8 s.

**Memory.** Use no longer grows from one review to the next: it settles at 340 to 360 MB. The peak comes for a few seconds early in the second review, from garbage Chrome has not collected yet. The script's own heap stays under 30 MB. Three engines instead of four would save about 50 MB and make both passes slower.

## Changes after comparing a real game

One finished game was compared with the move counts and graph that chess.com showed its player. The two engines agreed closely: our deepest search was about 2 win-percentage points from that graph on average. Three of our rules were at fault, or too loose:

1. **Accuracy no longer uses the harmonic mean.** It took more than 20 points off a game for a single blunder. Accuracy is now the weighted mean alone.
2. **Brilliant looks at the alternatives.** "Already winning" now means winning without the move. Before, a sacrifice that created the win was ruled out by its own success. In 11 games this gives one Brilliant, the sacrifice that prompted the change.
3. **Pass 2 checks more moves:** any loss of 2 or more, and any move the next search rates at least 3 points lower, even the engine's first choice.

The third change was chosen by searching every position of 11 games (the 10 reference games and the one above) at both strengths, and comparing each rule with a review that double-checks everything:

| Rule | Same label | Weak moves found | Positions checked again | Time |
| --- | --- | --- | --- | --- |
| Before | 80% | 95% | 23 | 16 s, at most 22 s |
| Now | 87% | 100% (130 of 130) | 32 | 22 s, at most 27 s |
| Everything | 100% | 100% | 53 | 34 s, at most 41 s |

In the real side panel, final labels took 18 to 23 s for games of 54 to 80 plies, with no main-thread task over 50 ms. Those runs used the minimum search sizes, because the machine's speed had not been measured yet. Peak memory was 377 MB in one run of three games, which is shorter than the five-game runs above, so it does not settle the memory budget.

The labels of the 10 reference games have still not been compared with a person's marks (AC-11).

## Acceptance criteria

| Criterion | Status |
| --- | --- |
| AC-1 to AC-10 | Pass, in browser tests against saved responses. AC-2 as changed in Phase 0. |
| AC-11 reference set | **Open.** The marking page and report work; no game has been marked yet. |
| AC-12 keyboard only | Pass, in a browser test. |

## Differences from the plan

- The exchange evaluation lives in `board.ts`, not `see.ts`.
- Pasted games get their id from the whole text, not only the moves. Otherwise a saved review of identical moves would show another game's players.
- "Paste a PGN" is now available below a finished review too. Before, it was only on the start and error screens.

## Known limits

- **Great is generous.** By the PRD's rule, taking a piece the opponent has just hung counts as Great when every other move lets the result slip. The reference set will show whether that feels wrong.
- **Generic texts are common.** When no motif is confirmed by the engine's line, the text only names the better move and the line.
- **The button on chess.com** has only been tested on a mocked page.

## Marking the reference games

1. Run `corepack pnpm reference:mark` and open the address it prints.
2. Go through each of the 10 games, mark the moves that stand out, and tick the box under the list when a game is done.
3. Run `corepack pnpm reference` for the report, or `corepack pnpm reference --list` to see every disagreement.

Six games are for tuning the thresholds. The other four are kept apart and give the result that counts. The games were picked by length alone, without looking at our labels.
