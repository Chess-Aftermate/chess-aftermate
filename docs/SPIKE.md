# Phase 0 spike findings

Status: **Gate 0 passed** on 18 December 2026, with at most 4 engine workers (see Memory). Daily games are deferred and were not tested.

## Engine

Measured 18 December 2026 with Stockfish 19.0.2 lite in Playwright's Chromium 161 (headless), with nothing else running.
Machine: Intel(R) Core(TM) i5-1035G4 CPU @ 1.10GHz, 4 cores, 8 threads, 8 GB RAM, the same class as the PRD reference laptop. The game is 80 plies (81 positions), on 6 workers.

| Build | Solo nps | Nps per worker, all 6 busy | Workers ready | Pass 1 (3 runs) | Pass 2, 12 positions |
| --- | --- | --- | --- | --- | --- |
| Single-threaded, with COEP | 420k | 271k | 0.4 s | 2.6, 2.5, 2.5 s | 4.7 s |
| Single-threaded, without COEP | 334k | 202k | 0.4 s | 3.0, 3.3, 2.9 s | 5.8 s |
| Threaded build, `Threads=1` | 423k | 200k | 0.9 s | 7.0, 9.4, 7.6 s | 6.2 s |

- **NFR-P3 and NFR-P4 are reachable.** Start-up plus the first, cold Pass 1 takes 3.0 to 3.4 s, against a 5 s budget.
- **NFR-P5 looks reachable, but this is an estimate.** Scaling the sample to 18 critical moves (36 positions) gives 14 to 18 s, against 30 s.
- **Confirmed in the real side panel** (Chrome 159, same laptop): 376k solo nps, workers ready in 0.6 s, Pass 1 in 2.3, 2.2 and 2.2 s, and the Pass 2 sample in 3.5 s.
- The two single-threaded rows run the same engine file. Their difference is run-to-run variation, not an effect of COEP.
- An earlier run on a busier machine gave 184k solo nps, less than half the figures above. The stored benchmark therefore needs several runs, and should use their median.
- Node budgets land near the 50k floor of N1, so slower machines cannot scale down further in Standard mode.
- Searches give identical output whatever the worker ran before, because each one starts with `ucinewgame`.

### Memory (NFR-P8)

Peak memory of the panel's process during the engine test, in headless Chromium:

| Workers | Peak RAM in use | Memory reserved | Pass 1 (3 runs) | Pass 2, 12 positions |
| --- | --- | --- | --- | --- |
| 4 | 349 MB | 628 MB | 3.0, 3.0, 3.4 s | 5.5 s |
| 5 | 407 MB | 761 MB | 3.3, 3.2, 3.2 s | 6.1 s |
| 6 | 446 to 461 MB | 880 to 893 MB | 3.2, 3.2, 3.6 s | 4.5 s |

**FR-2.3 contradicted itself:** it allowed 6 workers and required less than 400 MB. The limit is now 4 workers. The first table above was measured with 6. On this 4-core machine, extra workers mostly share the same cores, so Pass 1 is no slower. The estimate for a full Pass 2 becomes about 16 s, still within 30 s. This reads the budget as RAM in use; reserved memory is over 400 MB at every size tested. The review UI will add to these figures.

### First paint (NFR-P1)

36 to 52 ms for the diagnostics page opened in a tab, against 300 ms. The very first load after starting the browser took 2.2 to 2.3 s. Measure again in Phase 1 with the real UI, in the real side panel.

## PRD changes

Agreed on 18 December 2026 and applied to the PRD.

1. **Ship only the single-threaded build (FR-2.2, manifest).** FR-2.3 already uses one thread per worker, so the threaded build adds nothing, and it misses NFR-P4. Dropping it also removed the COOP and COEP manifest keys.
2. **Start workers only after a final result is confirmed (NFR-P3).** Starting them alongside the fetch conflicts with FR-1.6 and AC-3. It costs about 0.4 s.
3. **Reword one required unit case.** +800 to +500 loses 8.7 win-percentage points, which section 5 labels Inaccuracy, but the test expected Excellent or Good. It now says "not a Mistake or Blunder". The thresholds are unchanged.
4. **Round the benchmark speed (FR-2.7).** Rounding down to 50k nps keeps node budgets, and so cache keys, stable between benchmarks.

## chess.com access

| Question | Answer |
| --- | --- |
| Can scripts outside a browser use the public API? | One plain request got a 403 with a Cloudflare browser check. CI and tooling must use saved fixtures. |
| Does the callback endpoint answer for live games? | Yes, in all 3 captures, in 0.7 to 0.8 s. |
| Does it answer without a logged-in session? | Yes. So does the public API. |
| How soon does the public API list a finished game? | It was already listed 7 s after the end, in the one case measured. Keep the retry message: other games may be slower. |
| Do fetches work from the side panel? | Yes, for both sources. The public API took two requests, 0.1 to 1.4 s in total. |
| Response shapes and Zod schemas | Done for live games, in `packages/adapters/src/chesscom/schemas.ts`, and checked against all 3 captures, including a 2023 game. |
| TCN decoder against real games | Matches chess.com's PGN in all 43 distinct captured games, above the 20 games FR-1.3 asks for. These include castling, en passant and queen promotions. Underpromotions are covered by hand-encoded cases only. |

What the live responses contain:

- The callback has an explicit `isFinished` flag as well as `pgnHeaders.Result`. Both must say the game is over before anything is kept (FR-1.6).
- The callback's `moveList` and the public API's `tcn` are the same string. The callback has no PGN text.
- Callback clocks (`moveTimestamps`) are tenths of a second after each ply, with one extra value at the end for the side to move.
- The callback names both players, so the public API fallback needs the page only when the callback fails.
- The public API also returns chess.com's own accuracy scores. They are not read or stored: the PRD rules out using another site's review output.

For Phase 1: the capture tool only searches a player's two newest months. The real resolver should use the date from the callback, or it will miss older games of active players.

If chess.com shows a browser check to the extension as well, the extension reports it and stops. It does not retry or work around it.
