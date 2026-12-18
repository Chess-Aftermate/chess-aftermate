# Phase 0 spike findings

Status: **Gate 0 is open.** The engine questions are answered. The chess.com questions wait for captures from a real Chrome session.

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

Memory (NFR-P8) has not been measured.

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
| Does the callback endpoint answer, for live and daily games? | Live: yes, in 0.7 s (one older game). Daily: pending capture. |
| Does it answer without a logged-in session? | Pending capture |
| How soon does the public API list a finished game? | Pending capture |
| Do fetches work from the side panel? | Yes, for both sources. The public API took two requests, 1.4 s in total. |
| Response shapes and Zod schemas | Live: done, in `packages/adapters/src/chesscom/schemas.ts`. Daily: pending capture. |
| TCN decoder against real games | Matches chess.com's PGN in all 21 captured games (1,085 plies), above the 20 games FR-1.3 asks for. These include castling, one en passant and four queen promotions. Underpromotions are covered by hand-encoded cases only. |

What the live responses contain:

- The callback has an explicit `isFinished` flag as well as `pgnHeaders.Result`. Both must say the game is over before anything is kept (FR-1.6).
- The callback's `moveList` and the public API's `tcn` are the same string. The callback has no PGN text.
- Callback clocks (`moveTimestamps`) are tenths of a second after each ply, with one extra value at the end for the side to move.
- The callback names both players, so the public API fallback needs the page only when the callback fails.
- The public API also returns chess.com's own accuracy scores. They are not read or stored: the PRD rules out using another site's review output.

If chess.com shows a browser check to the extension as well, the extension reports it and stops. It does not retry or work around it.
