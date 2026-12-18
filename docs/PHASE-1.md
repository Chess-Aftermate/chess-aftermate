# Phase 1 plan: MVP review

Goal: click the icon on a finished live game and get a usable review, with labels from Pass 1. Ends at Gate 1.

## In scope

- Fetch the game automatically, or from a pasted PGN.
- Labels: Forced, Best, Excellent, Good, Inaccuracy, Mistake, Blunder. Accuracy per player.
- Panel: header, summary card, eval bar, board with arrows, move list, every state that applies.
- One plain sentence per weaker move: "Better was Qd2. The engine line: Qd2 Nf6 O-O."

Phase 2 keeps Brilliant, Great, Miss, Book, Pass 2, the full explanations, the eval graph, caching, settings, page reading and the in-page button. Daily games stay deferred.

## Changes to the PRD

Approving this plan approves these.

1. **The first review does not wait for the speed test (FR-2.7).** Three runs of 1,000,000 nodes take about 8 s, which alone breaks the 5 s budget. The first review uses the minimum budget of 50,000 nodes per position, and the speed test runs after it. On the reference laptop the budget is 50,000 to 60,000 anyway.
2. **A floor of 1 in the harmonic mean (section 5, Accuracy).** One move with accuracy 0 would otherwise divide by zero.
3. **AC-8 covers the basic sentence in Phase 1.** The full explanations it mentions are Phase 2 work.
4. **AC-10 is met by every run,** because only the single-threaded engine ships.
5. **"Not published yet" replaces a guess.** If the callback fails and the public API does not list the game, it may still be in progress. The panel says so, offers Retry and Paste PGN, and starts no engine.

## Steps

Each step ends with passing tests and a local commit.

1. **`packages/core`: judging moves.** `winprob.ts`, `classify.ts` with `CLASSIFY_CONFIG`, `accuracy.ts`, `pgn.ts` (clocks, headers, refuses `*`), and shared types. Covers the PRD's required unit cases that apply to Phase 1. Line coverage of 90% or more is enforced.
2. **`packages/adapters`: one `GameRecord` from any source.** `GameResolver` tries callback, then public API, then asks for a PGN, and records which one worked. The month comes from the callback's date, so older games are found too. Variants get "Variant not supported yet".
3. **`packages/engine`: reliable searches.** Watchdog at 3 times the expected time, restart of a crashed worker, and one requeue of its job.
4. **`packages/engine`: orchestrator.** Pass 1 in move order, labels updated as results arrive, typed events, and cancel. It is the only code that can start the engine, and it refuses any game without a final result. Tested in Node with a fake engine.
5. **`extension`: the panel.** Preact and signals, as in the PRD layout. Arrow keys, Home and End step through moves. Light and dark themes, keyboard access and text labels from the start. Opening another game cancels the running review.
6. **Remove the Phase 0 tools.** The diagnostics page, the Capture button and its build go. They stay in git history if daily support needs them.
7. **Browser tests and measurements.** AC-1, AC-3, AC-5 and AC-8 against the saved games, plus the fallback to the public API. Then first paint, time to board, Pass 1 time, memory and bundle size.

## Choices already made

- **Pieces:** the board library's default set, staunty, is CC BY-NC-SA. Its non-commercial clause conflicts with a GPL release, so the panel uses the bundled "standard" set (CC BY-SA 3.0), with credit in `THIRD_PARTY_LICENSES.md`.
- **Label icons and colours:** original, simple shapes with text names. Never colour alone.
- **Permissions:** no new ones.

## Risks

| Risk | Response |
| --- | --- |
| Memory: 4 workers peak near 350 MB, and the panel adds to it | Measure in step 7. If it goes over 400 MB, try 3 workers before anything else. |
| First load after Chrome starts took 2.3 s with the test page | Measure in the real side panel. Show a static skeleton in the HTML before any script runs. |
| Labels from Pass 1 alone will sometimes be wrong near a boundary | Expected. They are marked provisional until Pass 2 exists. |

## Gate 1 results

Built and tested on 18 December 2026. AC-1, AC-3, AC-5, AC-8 and AC-10 pass in the browser tests, with chess.com mocked. So do AC-4, AC-7, the new AC-2, and the basic text of AC-9. A review of real games in real Chrome is still to come.

Measured in headless Chromium on the reference laptop, with 25 to 35% background load. The game is 80 plies, pasted as a PGN.

| Budget | Target | Measured |
| --- | --- | --- |
| NFR-P1 first paint | 300 ms | 52 to 72 ms for the panel page in a tab. **2.2 s on the first load after the browser starts.** |
| NFR-P2 board shown | 1.5 s | 0.2 s, plus 0.7 to 0.8 s for the fetch as measured in Phase 0 |
| NFR-P3 workers ready | 1.5 s | First result 0.9 to 1.4 s after the click, start-up included |
| NFR-P4 Pass 1 complete | 5 s (p50) | 3.7, 4.0, 4.8 and **7.4 s** from the click |
| NFR-P7 responsiveness | No task over 50 ms, steps under 16 ms | Steps 3 to 5 ms typically, 18 ms at worst. **One task of 58 to 75 ms in two of the four runs.** |
| NFR-P8 memory | 400 MB | **390 MB**, with almost nothing to spare |
| NFR-P9 bundle | 150 KB gzip | 64 KB |

The 7.4 s run came while the machine was running at less than half its usual speed, and did not repeat.

For Phase 2:

- **Memory needs room before Pass 2 is added.** Try a smaller engine hash first (16 MB per worker now), then 3 workers.
- Find the long task. Positions and labels are computed on the main thread.
- First paint in the real side panel can only be checked by hand: headless Chromium gives the panel no size.

Needed to close the gate: review 3 or 4 of your own games, including one you played as Black, and say which labels look wrong. The saved games all have White at the bottom, so they cannot show whether the board turns to your side.
