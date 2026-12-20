# Chess Aftermate, a free chess game review extension: PRD

Dec 18, 2026

## Overview

A free Chrome extension (MV3) gives a full post-game review of a chess.com game. Stockfish runs in the user’s browser, so there is no server cost and no usage limit. It is called **Chess Aftermate**. The name must not contain “Chess.com” or imitate its branding.

### Problem

Chess.com limits full Game Review (move labels, accuracy, explanations) on free accounts. Players want the same insight right after a game, without paying and without copying PGNs into another site.

### Goals

1. One click after a game ends opens a review of that game. No copy-paste in the common case.
2. Every move gets a label: Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder, Forced.
3. Show per-player counts per label, an accuracy score, an eval graph and key moments.
4. Give a plain-language explanation for every non-best move.
5. Show a first useful result in under 5 s and the final review in under 30 s for a 40-move game on a mid-range laptop.
6. Run fully on the user’s device. Core features need no backend and no account.

### Non-goals for v1

- Live analysis during a game. The extension must never show engine output while a game is in progress (fair-play rule, see FR-1.6).
- Exact reproduction of chess.com’s labels or CAPS score. The product approximates them with a published, transparent method.
- The extension in mobile browsers, Safari and Firefox (Firefox is Phase 3). A finished review can be taken to a phone (FR-6.10).
- Daily (correspondence) games. Deferred for now; see FR-1.7.
- User accounts, cloud sync or a paid tier.

### Success metrics

| Metric | Target |
| --- | --- |
| Game resolved without manual PGN paste | 95% of supported URLs |
| Time to first eval graph (40-move game) | 5 s or less (p50) |
| Time to final review (40-move game) | 30 s or less (p50) |
| Label agreement with a hand-labelled reference set | 80% or more exact, 95% or more within one category |
| Crash-free reviews | 99.5% |
| Chrome Web Store rating | 4.5 or higher |

## Users and user stories

The primary user is a free chess.com player rated roughly 600 to 1800 who plays rapid or blitz and wants to learn from each game. A secondary user is a coach or club player reviewing someone else’s public game.

| ID | As a... | I want to... | So that... | Priority |
| --- | --- | --- | --- | --- |
| US-1 | player who just finished a game | click the extension icon and see a review of that game | I learn while the game is fresh | P0 |
| US-2 | player | see how many brilliant, best, inaccuracy, mistake and blunder moves each side made | I know how well I played at a glance | P0 |
| US-3 | player | step through the game on a board with each move’s label and the engine’s best move | I see exactly where I went wrong | P0 |
| US-4 | player | read why a move was bad in plain words | I understand the idea, not just the number | P0 |
| US-5 | player | see an eval graph and jump to the biggest swings | I find the turning points fast | P1 |
| US-6 | player | see an accuracy score for both players | I can track my level over time | P1 |
| US-7 | player | retry my mistakes as puzzles | I fix the habit, not just read about it | P2 |
| US-8 | player on a slow laptop | choose a fast or deep review | the review fits my machine | P1 |
| US-9 | player on an unsupported page | paste a PGN | I can still review any game | P0 |
| US-10 | player | reopen a game I already reviewed and see it instantly | I don’t wait twice | P1 |

## User experience

The review lives in Chrome’s **side panel**, not a popup. A popup closes when the user clicks the page, which would kill a running analysis. The side panel stays open next to the game.

### Entry points

1. **Toolbar icon.** Clicking it opens the side panel for the current tab and starts a review if the tab is a supported game URL.
2. **In-page button.** A content script adds an “Open review” button in the corner of every live game page, even during play: knowing that a game is over would mean reading the page. The panel refuses a game in progress (FR-1.6). It uses the extension’s own style, not chess.com’s.
3. **Paste PGN.** Available in the side panel on any page, including unsupported ones.
4. **Keyboard shortcut.** `Alt+Shift+R` (configurable in `chrome://extensions/shortcuts`) opens the panel.

### Main flow

1. The user finishes a game and clicks the icon.
2. The panel opens within 300 ms and shows the players, result and a skeleton summary.
3. The game is fetched (target 1 s). The board and move list appear.
4. Pass 1 runs. The eval graph and eval bar fill in move by move. Rough labels appear in grey.
5. Pass 2 runs on critical moves. Labels turn solid colour as they become final. A progress bar shows “Refining 12 of 18 moments”.
6. The summary card locks in: counts per label, accuracy per player, key moments.
7. The user clicks a move or a key moment. The board jumps there and the explanation shows.

### Side panel layout

*Changed in Phase 3: it was one long column, so the board and the text about a move were never on screen together.*

The panel has two pages. One bar of controls stays at the bottom of both.

```text
 Report                                  Moves
+------------------------------------+  +------------------------------------+
| [Report|Moves]         phone  ...  |  | [Report|Moves]         phone  ...  |
+------------------------------------+  +------------------------------------+
|  (84.2)       1-0        (71.5)    |  | Black 1418  taken             0:42 |
|  White       10+0         Black    |  | Eval | Board                       |
|   10   Best        14              |  | bar  | drag or click to try a move |
|    3   Mistake      1   (each a    |  | White 1432  taken             1:15 |
|    1   Blunder      0    button)   |  | Eval graph (drag to move through)  |
| To work on: one habit, its moves   |  | Label  move              evaluation|
| Eval graph, the game in a sentence |  |   what it did                      |
| Key moments                        |  |   what was better                  |
| Accuracy by phase, the opening     |  |   [Show line] [Show reply] [Retry] |
| Phone, share, re-analyse           |  | Moves, or only one type of move    |
+------------------------------------+  +------------------------------------+
| [Step through] [Retry 3 mistakes]  |  | flip  |<   <   >   >|  next moment |
+------------------------------------+  +------------------------------------+
```

- Nothing on the Moves page changes place while stepping through a game.
- The header holds the two pages, “Continue on phone” and a “More” menu: another game, share or save, open in a tab, settings. Everything else belongs to the page it is about.
- The panel MUST work from 320 px wide. Its default width is about 360 px.
- When it is less than 720 px high the moves run in one line. Below 600 px the graph shows in the report only.
- From 700 px wide, the board stays on the left and the report or the moves are beside it.

### States

| State | What the user sees |
| --- | --- |
| Not a game page | “Open a finished chess.com game, or paste a PGN” + paste box |
| Game in progress | “Finish the game first. Analysis is disabled during play.” No engine runs. |
| Fetching | The outline of the report |
| Fetch failed | Reason in one line + “Paste PGN” + “Retry” |
| Not listed by any source | “Game not published yet”, because it may be new or still in progress. No engine runs. |
| Analysing | A line along the header, with percent and seconds left in the report; partial results visible |
| Done | Full review; “Re-analyse deeper” at the end of the report |
| Engine failed | “The engine could not finish on this browser” + “Retry” + “Copy debug info” |
| From cache | Review appears instantly, with a small “Saved review” tag at its end |
| Somebody may be playing | The review stays. Trying a move says “Trying moves is off while you may be playing.” (FR-1.6) |

### Controls

- Left and right arrow keys step through moves, up and down jump between key moments, Home and End go to the start and end. Space plays the better line, F turns the board, Escape goes back to the game.
- With Tab on the board, the arrow keys and Enter move a piece instead.
- Board orientation defaults to the side of the logged-in user when it can be detected, otherwise White.
- Toggle: show move arrows, show the engine line, show labels on the board square.

### Visual language

Each label has its own colour and an original icon. Do not copy chess.com’s icons or colours exactly. Each MUST keep a contrast of 3:1 against the panel and against the white sign on it, in light and dark mode. Nothing else in the panel uses strong colours, so that the labels stand out. On the board and in the graph only the labels that ask for attention get their colour: Brilliant, Great, Mistake, Miss and Blunder. The figures are in `docs/PHASE-3.md`.

## Functional requirements

Requirements use MUST for v1 scope and SHOULD for nice-to-have within the same phase. Each ID is referenced by tests and milestones.

### FR-1 Game acquisition

- **FR-1.1** The extension MUST recognise these chess.com URL shapes and extract `{type: 'live' | 'daily', id}`: `/game/live/{id}`, `/game/daily/{id}`, `/analysis/game/live/{id}`, `/analysis/game/daily/{id}`, `/live/game/{id}` (legacy) and `/game/{id}`. Phase 0 MUST confirm the current list and add any missing shape.
- **FR-1.2** A `GameResolver` MUST try sources in this order, stop at the first that returns a valid game, and record which one worked:
  1. **Callback JSON**: `GET https://www.chess.com/callback/{type}/game/{id}`. Undocumented. The response carries PGN headers and a TCN-encoded move list. Validate the shape with a Zod schema before use.
  2. **Public API**: `GET https://api.chess.com/pub/player/{username}/games/{YYYY}/{MM}`. Find the game whose `url` ends in `/{id}`. Also check the previous month when the game is within 24 h of a month boundary. Take the usernames from source 1 or from the page.
  3. **Page scrape** (deferred, see `docs/PHASE-2.md`): a content script reads the move list from the page DOM. Selectors live in one config file so they can be patched without touching logic.
  4. **Manual PGN**: the user pastes a PGN.
- **FR-1.3** Every source MUST return the same `GameRecord` (see Architecture). A `TcnDecoder` MUST convert TCN to UCI moves and is unit-tested against at least 20 known games.
- **FR-1.4** Network calls MUST time out after 5 s and retry once with backoff on 429 or 5xx. Requests run one at a time per host.
- **FR-1.5** The PGN parser MUST accept standard PGN including comments, NAGs, clock tags (`{[%clk 0:09:58]}`) and variations (variations are ignored). Clock times SHOULD be kept and shown per move.
- **FR-1.6 Fair play.** The extension MUST NOT start an engine for a game that has no final result (PGN result `*` or the callback reports it unfinished). It MUST NOT read any position from a live board while a game is in progress. This rule protects users from fair-play bans and keeps the extension within Chrome Web Store policy. *Added in Phase 3:* moves can be tried on the board of a finished game (FR-6.7), so this MUST be off while a play page, or the page of any game other than the one on show, is in front in any window. *Exception for phones, decided by the owner:* a page on a phone (FR-6.10) cannot know what else is open, so moves can always be tried there. It only opens reviews of games with a final result, and MUST NOT offer a way to paste a game or set up a position.
- **FR-1.7** Daily (correspondence) games are deferred. Their URLs MUST still be recognised, and the panel shows “Daily games are not supported yet” with the paste box. No request is made and no engine starts. `/game/{id}` is treated as a live game. When daily support is added, FR-1.6 applies unchanged.

### FR-2 Engine

- **FR-2.1** Bundle Stockfish 17 or newer compiled to WebAssembly, with the small (“lite”) NNUE network. No engine code is downloaded at runtime (MV3 forbids remote code).
- **FR-2.2** Ship only the single-threaded build. Parallelism comes from the worker pool (FR-2.3). *Changed after Phase 0: the threaded build was slower, see `docs/SPIKE.md`.*
- **FR-2.3** Run an `EnginePool` of `clamp(hardwareConcurrency - 1, 1, 4)` workers. Each worker runs one single-threaded engine with `Hash=8`. Total memory MUST stay under 400 MB (measured as RAM in use).
- **FR-2.4** A `UciClient` wraps each worker: handshake (`uci`, `isready`), `setoption`, `position fen <fen>`, `go nodes <n>`, `stop`. It parses `info` lines for `depth`, `seldepth`, `multipv`, `score cp|mate`, `nodes`, `nps` and `pv`, and keeps the last line per `multipv` before `bestmove`.
- **FR-2.5** Searches use a node limit, never a time limit. The same input and engine build MUST give the same output on any machine, which makes results cacheable.
- **FR-2.6** A watchdog MUST stop a search that runs 3 times longer than expected, restart a crashed worker, and requeue its job once.
- **FR-2.7** After the first review, a benchmark searches the start position for 1,000,000 nodes and stores the median nodes per second (nps) of several runs, rounded down to a multiple of 50,000 so budgets and cache keys stay stable. Node budgets scale from it (FR-3.3). The first review does not wait for it, and uses the minimum budget of each pass.
- **FR-2.8** All scores are stored from White’s point of view. Mate scores keep their sign and distance.

### FR-3 Analysis pipeline

- **FR-3.1** Convert the game into positions `P0..Pn` with chess.js, where `P0` is the start position and `Pk` is the position after ply `k`.
- **FR-3.2** Terminal positions (checkmate, stalemate, insufficient material) are scored directly and never sent to the engine.
- **FR-3.3** **Pass 1** analyses every non-terminal position with `MultiPV=2` and `N1 = clamp(nps x 0.15, 50k, 300k)` nodes. Jobs are queued in ply order so the graph fills left to right.
- **FR-3.4** **Pass 2** re-analyses only critical moves with `MultiPV=2` and `N2 = clamp(nps x 0.7, 250k, 1.5M)` nodes. A move is critical when any of these hold after Pass 1:
  - its loss is 2 or more;
  - the search after the move rates it at least 3 points lower than the search before did, even if it was the engine’s first choice;
  - it is a Brilliant, Great or Miss candidate (section 5).

  Pass 2 searches the positions before and after each critical move, so both sides of the comparison use the same depth. Jobs run largest loss first. A second round picks up moves that only became critical in the first, and a review never re-searches more than 40 positions. *Changed twice in Phase 2, see `docs/PHASE-2.md`. Phase 3 dropped the third line and halved the search: the labels are as good in about half the time, see `docs/PHASE-3.md`.*
- **FR-3.5** Labels are recomputed whenever a position’s result improves. A label shown from Pass 1 is marked provisional.
- **FR-3.6** Modes: **Fast** = Pass 1 only, with N1 x 0.5. **Standard** (default) = Pass 1 + Pass 2. **Deep** = N1 x 2 and N2 x 4. The user can switch mode; cached results at a higher budget are reused.
- **FR-3.7** The orchestrator emits typed events (`game`, `positionResult`, `moveLabel`, `progress`, `summary`, `done`) that the UI subscribes to. A new review cancels any running one.

### FR-4 Move classification and accuracy

- **FR-4.1** Classification and accuracy MUST follow section 5 exactly, with thresholds kept in one config object.
- **FR-4.2** The opening book joins two CC0 sources from lichess: the named lines of `chess-openings`, and the moves that players rated 1800 or more really chose in 457,441 games. A played move is in the book when it was seen in at least 10 games and 3% of the games that reached the position, or in 5 games and 10%. A move is Book while every position up to and including the one it reaches is in the book, unless it gives up more than 10 points (section 5). Where a game leaves the book, the review lists up to 3 moves that strong players usually choose there. *Changed in Phase 2: this replaces the Polyglot book. Changed in Phase 3: named lines alone stopped too early, for example before 3... g6 in the Pirc Defense.*
- **FR-4.3** The opening name (ECO code + name) SHOULD come from the same data and show in the header. A position without a name of its own takes the name of the route most games took to reach it.

### FR-5 Explanations

- **FR-5.1** Every move MUST get a short explanation built from rules, not a language model. *Changed in Phase 3: it was only for weak moves, Great and Brilliant.* Texts are worked out when a move is shown and never stored.
- **FR-5.2** A weak move (Inaccuracy or worse, or a Miss) MUST get the first cause that fits, then what it changed (“Black was slightly worse and is now losing.”). It uses chess.js, static exchange evaluation (SEE) and the engine’s main lines (PV) before and after the move:

| Cause | Detection | Example text |
| --- | --- | --- |
| Allows mate | Eval after the move is mate for the opponent | “Allows mate in 3, starting with Qh7+.” |
| Misses mate | Best move is mate for the mover | “There was a forced mate.” |
| Hangs a piece | After the move, a piece of the mover has negative SEE and the PV captures it | “Leaves the knight on f5 undefended.” |
| Allows a fork | The first reply attacks 2 or more of the mover’s pieces worth 3+, and goes on to take | “Allows Nc7+, forking the king and rook.” |
| Allows a pin or skewer | The reply attacks along a line through two of the mover’s pieces, and goes on to take | “Allows Bb5, pinning the knight to the king.” |
| Loses material | The opponent comes out ahead in the PV, counted at its last calm moment | “Allows Rd8, which wins the exchange.” |
| Misses material | The best line wins material and the played one does not | “Misses a chance to win a pawn.” |
| Trades into a worse ending | Material is equal after the trade but the loss is 15 points or more | “The trade leads to a lost ending.” |
| Allows a sacrifice | The reply is a sound sacrifice | “Allows the sacrifice Bxh7+.” |
| Lets a chance go | The Miss rule | “Misses the chance that Black’s last move gave.” |
| Loses castling | The last castling right is gone | “Gives up the right to castle.” |
| Allows a threat | What the reply threatens or attacks | “Allows Nd5, attacking the queen.” |

Other moves say what they do: win or trade something, attack, defend, fork, pin, castle, develop, take the centre, open a file, push a passed pawn. Brilliant names the piece given up and what it brings. Great says what the next best move would have led to. Book names the opening. A reason is given only when the engine’s line confirms it.

- **FR-5.3** A move that was not the best MUST name the better one and, when it is known, the reason: “Better was O-O-O, getting the king to safety.” A “Show line” control plays the PV (up to 8 plies) on the board.
- **FR-5.4** A language-model coach is out of v1 scope. If added later it MUST be opt-in and use the user’s own API key or Chrome’s on-device model.

### FR-6 Review UI

- **FR-6.1** Board: our own. Show the last move in its label’s colour, the better move as a green arrow, the opponent’s reply as a red arrow when the explanation is about it, and the label icon on the destination square. Both players are shown as they sit, with material taken and clock. *Changed in Phase 3: `cm-chessboard` is gone, and so is the arrow for the played move, which the highlight already shows. Accuracy is shown in the report only.*
- **FR-6.2** Eval bar beside the board, animated, showing White’s winning chances, so that it always agrees with the graph. The evaluation is written beside the move, with “M3” style text for mates. *Changed in Phase 3: it showed pawns, clamped at 10.*
- **FR-6.3** Eval graph: win percentage for White per ply as an area chart. Dots on plies with Brilliant, Great, Mistake, Miss or Blunder in the label colour. Clicking jumps to that ply, and under the board it can be dragged through the game. Hover shows the move, its label and eval.
- **FR-6.4** Move list: two columns, label icon and time spent per move, current move highlighted, auto-scroll.
- **FR-6.5** Report, in this order: accuracy per player (one decimal); counts per label per player in a fixed order (Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder, Forced); what to work on (FR-6.11); the graph with the game told in one or two sentences; a key moments list of the 3 to 5 largest losses with a short text each; accuracy by phase and the opening. **Each count is a button:** it goes to the first of those moves on the board, lists only them in place of all moves, and the dock’s “next” button goes from one to the next. The name of a label does the same for both players.
- **FR-6.6** Retry mode: for each Mistake, Miss or Blunder of the side at the bottom, show the position before it and ask for a move. Accept the engine’s best move or any move with loss 2 or less. A hint marks the piece to move. Reveal the answer after 2 tries, with what it keeps and how the line goes on.
- **FR-6.7** Trying moves: any legal move can be played on the board, from any position of the game or of a line. It MUST get a label and a reason by the same rules as the moves of the game, first from a quick search and then from deeper ones. The best reply can be played, and one click leads back to the game. FR-1.6 says when this is off.
- **FR-6.8** Sharing: the review as a picture (1200 by 630, with or without names) and as a PGN with evaluations, labels and comments. Both can be copied or saved. They are made on this computer and nothing is uploaded.
- **FR-6.9** A review can be opened in a tab of its own. The most recent reviews can be opened again without the game’s page, and without a request. Where there are none yet, a sample game is offered.
- **FR-6.10** Continue on phone: once a review has finished, a button shows it as a QR code. Scanning it opens a page that shows the same report, moves, labels and reasons, at the move that was on show and from the same side. Moves can be tried and mistakes retried there (FR-6.6, FR-6.7); the engine is fetched only then. The code holds the whole review, packed into digits by `packReview`, after the `#` of the link: browsers never send that part. It can leave out names and ratings. The link can be copied too. A game that is too long gives up the end of the engine’s lines and the clocks first, and then offers only the link. Codes that were given out MUST keep working: the page reads every format there ever was.
- **FR-6.11** To work on: every finished review names **one** improvement for the player at the bottom, and for the other player after a click. It MUST be a habit the player can use in the next game, followed by what happened in this one: the costliest move with its reason, and how many others had the same problem. Weak moves are grouped by the reason FR-5 gives for them, and the group that cost the most winning chances is chosen. Moves played in a hurry or in time trouble are the theme when at least half of the loss came from them. The moves named are links to the board. Without weak moves it says so, and names the move with the most room for improvement or the end of the book. It only uses what the review already knows: no extra search.

### FR-7 Storage and caching

- **FR-7.1** IndexedDB (via the `idb` library) holds two stores. `reviews`: key `{site}:{gameId}:{configHash}`, value the full `GameReview`, with the engine’s lines for every position but without any text; keep the most recent 500. `positions`: key `{engineBuild}:{fen}:{nodes}:{multipv}`, value the `EngineResult`; keep the most recent 50,000 entries (LRU).
- **FR-7.2** Before queuing a job, the pipeline checks `positions` for a result with the same or a higher node count.
- **FR-7.3** Settings live in `chrome.storage.sync`. A “Clear saved reviews” button empties both stores.

### FR-8 Settings

Mode (Fast, Standard, Deep) · show move arrows · show label on the board · show engine line · theme (as the browser, light, dark) · board colours · pieces · default orientation (auto, White, Black) · max engine workers · clear cache. All settings take effect without reload. The same page lists the keys, the version and the licences.

### FR-9 Privacy and telemetry

- **FR-9.1** v1 sends no analytics and no game data to any server other than chess.com for fetching the game. The extension never contacts the page of FR-6.10: only a phone that scans a code opens it, and its server sees a visit, not the game. That page MUST NOT contact any other address, which its content security policy enforces. Its address is `PHONE_PAGE` in `extension/lib/phone.ts` (GitHub Pages: `https://chess-aftermate.github.io/chess-aftermate/`).
- **FR-9.2** Errors are logged locally and shown in a “Copy debug info” panel the user can paste into a bug report.

## Move classification and accuracy spec

Moves are judged by how much winning chance they give up, measured in win-percentage points (0 to 100), not by centipawns. This stops a drop from +8 to +5 being called a mistake. All numbers below are starting values in one `CLASSIFY_CONFIG` object and get tuned against the reference set (section 9).

### Definitions

For ply `k`, the mover is side `s`. `B = P(k-1)` is the position before the move and `A = P(k)` the position after it.

Win percentage for White from a centipawn score (the curve lichess publishes):

```latex
W(cp) = 50 + 50 \cdot \left( \frac{2}{1 + e^{-0.00368208 \cdot cp}} - 1 \right)
```

Mate scores map to 100 (White mates) or 0 (Black mates). `Wm(P)` is the same value from the mover’s side: `W` for White, `100 - W` for Black.

- `bestWin = Wm(B)` from the top engine line of `B`.
- `playedWin`: if the played move is one of `B`’s MultiPV lines, use that line’s score. Otherwise use the top line of `A`, seen from the mover’s side. If the played move is `B`’s top move, `playedWin = bestWin`.
- `loss = max(0, bestWin - playedWin)`.
- `secondWin` = `Wm` of `B`’s second line, when it exists.
- `bucket(w)` = Losing if w < 35, Drawish if 35 to 65, Winning if w > 65.
- Material uses P=1, N=3, B=3, R=5, Q=9.

### Labels (first matching rule wins)

| Order | Label | Rule |
| --- | --- | --- |
| 1 | Forced | Only one legal move in `B`. |
| 2 | Book | Move is in the opening book and the game has not left it earlier (FR-4.2), and `loss <= 10`. A popular trap that loses more is judged like any other move. |
| 3 | Brilliant | All Brilliant conditions below hold. |
| 4 | Great | All Great conditions below hold. |
| 5 | Best | Played move equals `B`’s top move, or `loss` rounds to 0.0. |
| 6 | Miss | All Miss conditions below hold. |
| 7 | Excellent | `loss` 2 or less. |
| 8 | Good | `loss` more than 2, up to 5. |
| 9 | Inaccuracy | `loss` more than 5, up to 10. |
| 10 | Mistake | `loss` more than 10, up to 20. |
| 11 | Blunder | `loss` more than 20. |

### Brilliant conditions

1. `loss` is 2 or less (the move is best or nearly best).
2. The move gives up material. At least one holds:
   - after the move, a piece of the mover worth 3 or more has a static exchange evaluation (SEE) of -2 or worse for the mover, and the move was not forced to leave it there;
   - along `A`’s main line (first 6 plies, or up to the first quiet position), the mover’s material falls by 2 or more against the material in `B`.
3. It is not a simple recapture or an even trade: the move does not capture a piece of equal or higher value on a square where the opponent just captured.
4. The mover was not already completely winning without this move: `Wm` of `B`’s best other line is below 90 (`bestWin` if there is none). A sacrifice that creates the win still counts.
5. The mover is not losing after the move: `playedWin` 45 or more.
6. The engine result for `B` and `A` comes from Pass 2 (never award Brilliant on a Pass 1 result alone).

### Great conditions

1. The played move is `B`’s top move.
2. `B` has a second line and `bestWin - secondWin` is 15 or more.
3. `bucket(bestWin)` differs from `bucket(secondWin)`: the move changes the likely result.
4. It is not a simple recapture (as in Brilliant condition 3).
5. It does not win more than 2 points of material at once by capturing. Taking a piece left hanging is Best: anyone would find it. *Added in Phase 3: about half of all Great moves were such captures.*
6. Based on a Pass 2 result.

### Miss conditions

1. The opponent’s previous move had `loss` 10 or more.
2. That mistake created a real chance: `bestWin` minus the mover’s `Wm` before the opponent’s move is 10 or more.
3. This move’s `loss` is 5 or more (the chance was let go).
4. `playedWin` is 40 or more, so the mover did not also throw the game away (otherwise thresholds 9 to 11 apply).

### Accuracy

Per-move accuracy, with `d = max(0, bestWin - playedWin)` (lichess’s published fit, plus 1 point for uncertainty, clamped to 0 to 100):

```latex
acc_k = \min\left(100,\ \max\left(0,\ 103.1668 \cdot e^{-0.04354 \cdot d} - 3.1669 + 1\right)\right)
```

Game accuracy per player:

1. Build the win-percentage series for White over all plies.
2. Window size `w = clamp(floor(plies / 10), 2, 8)`. For each move, weight = standard deviation of the series inside its window, clamped to 0.5 to 12. Volatile moments count more.
3. `accuracy` = weighted mean of the player’s move accuracies, shown to one decimal. *Changed in Phase 2: lichess averages this with the harmonic mean, which let a single blunder take more than 20 points off a good game.*

Forced moves are excluded. Book moves count as 100. Label the score “Accuracy” only, never “CAPS”.

The same mean over the moves of one phase gives the accuracy for the opening, the middlegame and the endgame. The middlegame begins when at most 10 pieces (knights, bishops, rooks, queens) are left or at most 2 knights and bishops stand where they started. The endgame begins at 6 pieces.

### Reference implementation outline

```ts
export function classifyMove(ctx: MoveContext, cfg = CLASSIFY_CONFIG): MoveLabel {
  const { legalMoves, isBook, best, played, before, after, prev } = ctx;
  if (legalMoves === 1) return 'forced';
  const bestWin = winFor(ctx.mover, before.lines[0].score);
  const playedWin = playedWinFor(ctx);            // section 5 rules
  const loss = Math.max(0, bestWin - playedWin);
  if (isBook && loss <= cfg.book) return 'book';   // 10
  if (ctx.deep && isBrilliant(ctx, bestWin, playedWin, loss, cfg)) return 'brilliant';
  if (ctx.deep && isGreat(ctx, bestWin, cfg)) return 'great';
  if (played === best || round1(loss) === 0) return 'best';
  if (isMiss(ctx, bestWin, playedWin, loss, cfg)) return 'miss';
  if (loss <= cfg.excellent) return 'excellent';   // 2
  if (loss <= cfg.good) return 'good';             // 5
  if (loss <= cfg.inaccuracy) return 'inaccuracy'; // 10
  if (loss <= cfg.mistake) return 'mistake';       // 20
  return 'blunder';
}
```

The classifier is a pure function of engine results and board state. It must not import any browser API, so it runs in Node tests.

## System architecture

All analysis runs inside the side panel page, which owns the engine workers. The background service worker only opens the panel and routes messages, because MV3 can stop it at any time and it cannot start Web Workers.

*Diagram: All analysis runs in the side panel; the service worker only routes (extension architecture · 4 outside parts, 6 side panel parts)*

The adapter turns a URL into a `GameRecord`, the orchestrator sends engine jobs to the pool and judges results with the core library, and the UI only listens to events.

### Components

| Component | Runs in | Responsibility |
| --- | --- | --- |
| Background service worker | `background.ts` | Opens the side panel on icon click or shortcut; relays “open review” from the content script; sets `sidePanel` per tab. No state. |
| Content script | chess.com pages | Adds the “Open review” button on live game pages, decided by the address alone; lists the player names linked on the page for source 2. Never reads the board. |
| Side panel app | `sidepanel.html` | UI, orchestrator, engine pool, cache. The whole product lives here. |
| `SiteAdapter` | side panel | Matches URLs and runs the resolver chain for one site. `ChessComAdapter` in v1; `LichessAdapter` later. |
| `AnalysisOrchestrator` | side panel | Builds positions, schedules Pass 1 and Pass 2, merges results, calls classifier, emits events. |
| `EnginePool` + `UciClient` | side panel + Web Workers | Runs Stockfish WASM workers, queues jobs, enforces node limits and the watchdog. |
| `core` library | anywhere (pure TS) | Win%, classification, accuracy, explainer, SEE, PGN and TCN helpers. No browser APIs. |
| `Store` | side panel | IndexedDB stores `reviews` and `positions`; settings in `chrome.storage.sync`. |

### Request flow

1. User clicks the icon. The service worker calls `chrome.sidePanel.open({ tabId })` inside the click handler (a user gesture is required).
2. The panel asks for the active tab’s URL with `chrome.tabs.query({ active: true, currentWindow: true })` (needs `activeTab` or the host permission).
3. The adapter matches the URL, then checks the `reviews` cache. A hit renders at once.
4. On a miss, the resolver chain returns a `GameRecord`. If the result is `*`, stop (FR-1.6).
5. The orchestrator builds positions and queues Pass 1 jobs. Each job first checks the `positions` cache.
6. Each finished job emits `positionResult`. The orchestrator relabels the affected moves and emits `moveLabel` and `progress`.
7. After Pass 1, critical positions are queued for Pass 2. After Pass 2, the orchestrator emits `summary` and `done`, and saves the `GameReview`.
8. When the tab navigates to another game, the panel listens to `chrome.tabs.onUpdated`, cancels the running review and offers to review the new game.

### Data models

```ts
type Side = 'w' | 'b';

interface GameRecord {
  site: 'chess.com' | 'lichess' | 'pgn';
  gameId: string;               // site id, or a hash of the PGN
  url?: string;
  white: { name: string; rating?: number };
  black: { name: string; rating?: number };
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  timeControl?: string;         // e.g. '600' or '180+2'
  startFen?: string;            // for Chess960 or set-up positions
  movesUci: string[];
  clocks?: number[];            // seconds left after each ply
  pgn: string;
  source: 'callback' | 'pubapi' | 'dom' | 'manual';
}

type Score = { cp: number } | { mate: number };   // White's point of view

interface EngineLine { multipv: number; score: Score; depth: number; pv: string[] /* UCI */ }

interface EngineResult {
  fen: string; nodes: number; engineBuild: string;
  lines: EngineLine[];          // sorted by multipv
}

type MoveLabel = 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book'
  | 'inaccuracy' | 'mistake' | 'miss' | 'blunder' | 'forced';

interface MoveReview {
  ply: number; side: Side; san: string; uci: string;
  bestUci: string; bestSan: string;
  winBefore: number; winAfter: number; loss: number; drift: number; accuracy: number;
  label: MoveLabel; candidate: MoveLabel | null; deep: boolean;
}

interface GameReview {
  game: GameRecord;
  moves: MoveReview[];
  scores: Score[];              // every position, P0 to Pn
  lines: EngineLine[][];        // the engine's best lines from every position
  book: {
    bookPlies: number;
    openings: ({ eco: string; name: string } | null)[];   // by ply
    leftBook: { ply: number; usual: string[] } | null;    // and what is usually played there
  };
  summary: {
    accuracy: Record<Side, number | null>;
    phases: Record<'opening' | 'middlegame' | 'endgame', Record<Side, number | null>>;
    counts: Record<Side, Record<MoveLabel, number>>;
    keyMoments: number[];       // plies, largest loss first
  };
}

type OrchestratorEvent =
  | { type: 'game'; game: GameRecord; positions: GamePosition[]; book: GameReview['book'] }
  | { type: 'positionResult'; ply: number; score: Score; lines: EngineLine[] }
  | { type: 'moveLabel'; move: MoveReview }
  | { type: 'progress'; done: number; total: number; etaMs: number; pass: 1 | 2 }
  | { type: 'summary'; summary: GameReview['summary'] }
  | { type: 'done'; review: GameReview };
```

`configHash` is a hash of the extension version, the engine build, the budget formulas for the mode and `CLASSIFY_CONFIG`. The measured speed is left out, so a saved review stays valid after the speed test. Any change produces a new cache key.

### Extension points

- New site: implement `SiteAdapter { matches(url), resolve(url, ctx): Promise<GameRecord> }` and register it.
- New engine or a cloud engine: implement the `Engine` interface `analyse(fen, { nodes, multipv }): Promise<EngineResult>`.
- New label or threshold: change `CLASSIFY_CONFIG` and add reference games; the cache invalidates through `configHash`.

## Tech stack, project structure and manifest

The stack is TypeScript end to end, built with WXT, with a small UI library so the side panel loads in under 300 ms.

### Stack

| Concern | Choice | License | Why |
| --- | --- | --- | --- |
| Language | TypeScript, `strict: true` | n/a | Shared types across core, engine and UI |
| Extension framework | WXT (Vite based) | MIT | MV3 manifest generation, hot reload, Chrome and Firefox builds |
| Package manager | pnpm workspaces | MIT | Monorepo with a pure `core` package |
| UI | Preact + `@preact/signals` | MIT | Small bundle, fast first paint |
| Styling | Plain CSS with custom properties | n/a | Light and dark themes, no build step |
| Chess rules | `chess.js` | BSD-2 | Move generation, SAN, FEN, PGN |
| Board | Our own, about 350 lines | n/a | Dragging, tried moves, labels and arrows in one place, and no library to load |
| Pieces | Three sets from Lichess: Staunton (MIT), Flat (GPL-3.0+), Classic (GPL-2.0+) | see `THIRD_PARTY_LICENSES.md` | All allowed in a GPL-3.0 release |
| Engine | Stockfish 17+ WASM lite builds (for example the `stockfish` npm package) | GPL-3.0 | Strongest free engine |
| Storage | `idb` | ISC | Promise wrapper for IndexedDB |
| QR codes | `qrcode-generator` | MIT | No dependencies, 7 KB, loaded only when a code is shown |
| Validation | `zod` | MIT | Check undocumented API responses |
| Eval graph | Hand-rolled SVG | n/a | Under 200 lines, full control |
| Unit tests | Vitest | MIT | Fast, runs `core` in Node |
| End-to-end tests | Playwright with the unpacked extension | Apache-2.0 | Loads the real extension in Chromium |

Because Stockfish is GPL-3.0, the whole extension is released under GPL-3.0 with public source.

### Repository layout

```text
chess-aftermate/
  package.json              pnpm workspace root
  packages/
    core/                   pure TS, no DOM, no chrome.*
      src/winprob.ts        W(cp), Wm, buckets
      src/classify.ts       classifyMove, CLASSIFY_CONFIG
      src/accuracy.ts       per-move and game accuracy
      src/see.ts            static exchange evaluation
      src/explain.ts        reasons for every move (ideas.ts finds the motifs)
      src/story.ts          the game in one or two sentences
      src/lesson.ts         the one thing to work on (clock.ts: time per move)
      src/pgn.ts            PGN to GameRecord
      src/tcn.ts            chess.com TCN decoder
      src/pack.ts           a whole review as digits, for a link or QR code
      test/                 unit tests + reference games (fixtures/*.json)
    engine/
      src/uci.ts            UciClient, info-line parser
      src/pool.ts           EnginePool, scheduler, watchdog
      src/bench.ts          first-run benchmark
      src/worker.ts         Web Worker entry that loads Stockfish
    adapters/
      src/types.ts          SiteAdapter, GameResolver
      src/chesscom/         url.ts, callback.ts, pubapi.ts, dom.ts, selectors.ts
      src/lichess/          (Phase 3)
  extension/                WXT app
    wxt.config.ts
    entrypoints/
      background.ts
      chesscom.content.ts
      sidepanel/            index.html, main.tsx, components/, state/
    public/
      engine/               stockfish*.js, *.wasm, *.nnue
      data/openings.json    opening names
      data/openings.bin     every position of the opening book
      pieces/               three open piece sets
      icon/                 app icon, from logo/
  web/                      the page for phones (Vite); reuses the panel’s parts
  store/                    text and pictures of the Chrome Web Store listing
  logo/                     the logo as SVG and PNG, and the script that draws it
  e2e/                      Playwright specs + saved API responses
  docs/                     ARCHITECTURE.md, CLASSIFICATION.md, PRIVACY.md
```

### Target manifest

WXT generates this from `wxt.config.ts`. The built `manifest.json` MUST match it in substance.

```json
{
  "manifest_version": 3,
  "name": "Chess Aftermate",
  "version": "0.1.0",
  "description": "Free, full reviews of your finished chess.com games. Stockfish runs on your computer: no account, no limits, nothing uploaded.",
  "minimum_chrome_version": "123",
  "action": { "default_title": "Review this game" },
  "side_panel": { "default_path": "sidepanel.html" },
  "background": { "service_worker": "background.js", "type": "module" },
  "permissions": ["sidePanel", "storage"],
  "host_permissions": ["https://www.chess.com/*", "https://api.chess.com/*"],
  "content_scripts": [{
    "matches": ["https://www.chess.com/*"],
    "js": ["content-scripts/chesscom.js"],
    "run_at": "document_idle"
  }],
  "commands": {
    "_execute_action": { "suggested_key": { "default": "Alt+Shift+R" } }
  },
  "content_security_policy": {
    "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'"
  },
  "web_accessible_resources": []
}
```

Notes for the implementer:

- `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` in the background script is the simplest way to open the panel from the icon.
- No COOP or COEP keys: the single-threaded engine does not need `SharedArrayBuffer`.
- Keep the package under 30 MB. The single-threaded lite engine is about 1.9 MB, network included.

## Non-functional requirements

The budgets below are measured on a reference laptop (4 cores, 8 threads, 8 GB RAM, Chrome stable) for a 40-move (80-ply) game in Standard mode.

### Performance

| ID | Measure | Budget |
| --- | --- | --- |
| NFR-P1 | Side panel first paint after click | 300 ms or less |
| NFR-P2 | Game fetched and board shown | 1.5 s or less (p50), 4 s (p95) |
| NFR-P3 | Engine workers ready (WASM + NNUE loaded) | 1.5 s or less, started only after the game has a confirmed final result (FR-1.6, AC-3) |
| NFR-P4 | Pass 1 complete (full eval graph) | 5 s or less (p50) |
| NFR-P5 | Pass 2 complete (final labels) | 30 s or less (p50), 60 s (p95) |
| NFR-P6 | Cached review shown | 200 ms or less |
| NFR-P7 | UI stays responsive during analysis | No main-thread task over 50 ms; move stepping under 16 ms |
| NFR-P8 | Peak memory | 400 MB or less |
| NFR-P9 | Side panel JS bundle (excluding engine) | 150 KB gzip or less |

Phase 0 MUST measure engine speed in nodes per second and confirm NFR-P4 and NFR-P5 are reachable. If not, adjust the N1 and N2 formulas and record the change here.

### Reliability

- NFR-R1: A failed source in the resolver chain never blocks the next one.
- NFR-R2: A crashed engine worker restarts without losing the review.
- NFR-R3: Closing and reopening the panel mid-review resumes from cached positions.
- NFR-R4: A chess.com markup or API change degrades to the next source with a clear message, never a blank panel.

### Privacy and security

- NFR-S1: No remote code. All JS and WASM ship in the package.
- NFR-S2: Only the permissions in the target manifest. Any new permission needs a written reason in this PRD.
- NFR-S3: No personal data leaves the device, except in a code, link, picture or PGN that the user makes to share it. `docs/PRIVACY.md` and a store privacy statement say so.
- NFR-S4: Content scripts never inject HTML from network responses; all text is set with `textContent`.

### Accessibility

- NFR-A1: Every control works by keyboard, moving a piece included; visible focus rings.
- NFR-A2: Labels are shown with an icon and a text name, never colour alone.
- NFR-A3: Contrast meets WCAG 2.2 AA in light and dark themes.
- NFR-A4: The move list is a list with `aria-current` on the selected move; the board has a text alternative (“White to move, after 23. Nf5”).

### Compatibility

- NFR-C1: Chrome 123 or newer (March 2024; it was 116 before Phase 3) and Chromium browsers (Edge, Brave, Arc) on Windows, macOS and Linux.
- NFR-C2: Works with chess.com in any interface language; parsing never depends on visible English text.
- NFR-C3: Standard chess only in v1. Chess960 and other variants show “Variant not supported yet”.
- NFR-C4: The page for phones needs Safari on iOS 17.5, Chrome 123 or Firefox 125, or newer. Older browsers get a message.

### Maintainability

- NFR-M1: `core` has 90% or higher line coverage.
- NFR-M2: DOM selectors and endpoint URLs live in one config file per site.
- NFR-M3: Every threshold and budget is a named constant, never a literal in logic.

## Testing and acceptance criteria

The pure `core` package carries most of the risk and most of the tests. Network and DOM code is tested against saved responses, so CI never calls chess.com.

### Test layers

| Layer | Tool | What it covers | Runs |
| --- | --- | --- | --- |
| Unit | Vitest (Node) | `winprob`, `classify`, `accuracy`, `see`, `tcn`, `pgn`, explainer motifs, UCI info-line parser | Every commit |
| Engine integration | Vitest + Stockfish WASM in Node | Fixed positions at fixed nodes give the expected best move and score sign | Every commit |
| Adapter contract | Vitest + saved JSON/HTML fixtures | Each resolver source parses its saved response into the expected `GameRecord` | Every commit |
| Reference set | Script in `core/test/reference` | Label agreement and accuracy error against hand-labelled games | Every PR touching `core` or engine budgets |
| End to end | Playwright + unpacked extension | Open a mocked chess.com game page, click the icon, see a full review | Every PR |
| Live smoke | Manual checklist | Real chess.com live games, logged in and logged out | Before each release |

### Reference set

- 10 games for Gate 2, and at least 30 before launch: 15 bullet or blitz, 15 rapid, ratings from 600 to 2200, including at least 5 games with a sacrifice and 5 decided by a blunder.
- For each game, store the moves and the labels of the moves that stand out: Brilliant, Great, Miss, Inaccuracy, Mistake and Blunder. Every other move counts as fine. They live in `tools/reference`, with a local page for marking them. Labels come from a human reviewer, who may use the labels they saw in their own reviews as a guide. Do not scrape another site’s review output.
- The report prints exact agreement, agreement within one category, Brilliant precision and a confusion matrix. The shares count only moves that the reviewer or the extension marked. Thresholds are tuned on one part of the set and reported on the rest.
- Targets: 80% exact, 95% within one category, Brilliant precision 70% or higher (a false Brilliant is worse than a missed one).

### Required unit cases (non-exhaustive)

- `W(0) = 50`; `W(+300)` is about 75; mate for White gives 100, for Black 0.
- A move from +800 to +500 for the mover is not a Mistake or Blunder (it loses 8.7 points, an Inaccuracy).
- A move from +50 to -300 is a Blunder.
- The only legal move is Forced even if it loses.
- A queen sacrifice that is the engine’s best move, from an equal position, is Brilliant.
- A recapture that is the only good move is Best, not Great or Brilliant.
- After the opponent hangs a rook, a quiet move that ignores it is a Miss.
- TCN decoding of castling, en passant and all four promotion pieces.
- A PGN with result `*` is refused for analysis.

### Acceptance criteria

| ID | Given | When | Then |
| --- | --- | --- | --- |
| AC-1 | A finished live game page on chess.com | The user clicks the icon | The panel opens, the game loads with no paste, and the final review appears within the NFR-P5 budget |
| AC-2 | A daily game page | The user clicks the icon | The panel shows “Daily games are not supported yet” and the paste box; no engine starts |
| AC-3 | A game in progress | The user clicks the icon | The panel shows the “Finish the game first” state and no engine worker starts |
| AC-4 | The callback source returns an error | A review starts | The public API source is used and the review completes; the debug panel shows `source: pubapi` |
| AC-5 | All automatic sources fail | A review starts | The fetch-failed state shows with “Paste PGN” and the pasted PGN reviews correctly |
| AC-6 | A review is complete | The user reopens the same game | The cached review shows within NFR-P6 |
| AC-7 | A review is running | The user opens a different game in the tab | The old review stops and the panel offers the new one |
| AC-8 | A completed review | The user presses the right arrow | The board advances one ply; label, arrows and explanation update (in Phase 1 the explanation is the generic fallback) |
| AC-9 | Any move labelled Inaccuracy or worse | It is selected | A one or two sentence explanation names the best move and “Show line” plays it |
| AC-10 | A browser without cross-origin isolation | A review starts | The single-threaded engine runs and the review completes |
| AC-11 | The reference set | `pnpm reference` runs | Targets in “Reference set” are met |
| AC-12 | A keyboard-only user | They tab through the panel | Every control is reachable and visibly focused, and a piece can be moved |
| AC-13 | A completed review | The user plays another legal move on the board | It gets a label, a reason and the best reply, and one click leads back to the game |
| AC-14 | A play page or another game’s page is in front in any window | The user tries to move a piece | Nothing moves, no search starts, and the panel says why |
| AC-15 | A game with mistakes | The user retries them | Each is asked, judged and, when not solved, answered; the result is counted |
| AC-16 | A completed review | The user scans its code with a phone | The phone shows the same report, labels and reasons, at the same move, and no request carries the game |
| AC-17 | A review on a phone | The user tries a move or retries a mistake | It is judged as in the panel; the engine was not fetched before |
| AC-18 | A completed review | The user clicks the number of Mistakes of a player | The board shows the first of them, only those moves are listed, and the next button leads through them |
| AC-19 | A completed review | The report shows | It names one thing to work on for the player at the bottom, and the moves it names open on the board |

## Milestones and implementation plan

There are four phases, each ending at a gate. Do not start a phase until the previous gate passes. Effort figures are rough estimates for one engineer or agent.

### Phase 0: Spike (about 3 days)

Goal: prove the three risky assumptions before building on them.

- [x] Scaffold the pnpm monorepo and WXT extension; the side panel opens from the icon.
- [x] Call the callback endpoint and the public API for real finished live games; save responses as fixtures; write down the exact response shapes.
- [x] Write the TCN decoder and check it against the PGNs from the public API.
- [x] Load Stockfish WASM in a worker from the side panel; log nps from `go nodes 1000000`.
- [x] Confirm chess.com fetches work from the side panel.
- [x] Write `docs/SPIKE.md` with findings and any changes to FR-1, FR-2 or the NFR budgets.

**Gate 0:** game data is reachable from at least two sources, the engine runs in the panel, and measured nps makes NFR-P4 reachable.

### Phase 1: MVP review (about 2 weeks)

Goal: a usable review with labels from Pass 1.

- [x] `core`: `winprob`, `pgn`, `tcn`, Best to Blunder thresholds, Forced, accuracy; unit tests.
- [x] `engine`: `UciClient`, `EnginePool`, benchmark, watchdog.
- [x] `adapters`: chess.com URL parser and resolver chain (callback, public API, manual PGN).
- [x] Orchestrator with Pass 1 and the event stream.
- [x] UI: header, board, eval bar, move list with labels, summary card, all states from section 3.
- [x] Fair-play guard (FR-1.6) with a test.
- [x] Playwright test for AC-1, AC-3, AC-5 and AC-8 against fixtures.

**Gate 1:** AC-1, AC-3, AC-5, AC-8 and AC-10 pass; NFR-P1 to P4 met on the reference laptop.

### Phase 2: Full review (about 2 weeks)

Goal: the full chess.com-style experience.

- [x] Pass 2 with critical-position selection and provisional labels.
- [x] Brilliant, Great, Miss and Book rules; opening book and names.
- [x] SEE and the explainer with all motifs in FR-5.2.
- [x] Eval graph, key moments, “Show line”.
- [x] IndexedDB caching for reviews and positions; Fast, Standard and Deep modes; settings page.
- [x] The in-page “Open review” button (the DOM-scrape source is deferred).
- [ ] Reference set (10 games for Gate 2) and the reference report. The tools are ready; the games are not marked yet.

**Gate 2:** all acceptance criteria AC-1 to AC-12 pass; reference targets met; NFR budgets met.

### Phase 3: Launch and expand (about 2 weeks)

- [ ] Chrome Web Store listing. Text, pictures, privacy answers and source link are in `store/`; still to do: the owner's developer account and the submission.
- [x] Deeper opening book, a reason for every move, and half the waiting time.
- [x] New panel with a board of our own, in light and dark.
- [x] Retry-your-mistakes mode (FR-6.6), trying moves (FR-6.7), sharing (FR-6.8), own tab and recent reviews (FR-6.9).
- [x] Going on with a review on a phone (FR-6.10).
- [x] One thing to work on from every game (FR-6.11), counts that lead to the moves (FR-6.5), a calmer look with signs of our own.
- [ ] Lichess adapter.
- [ ] Firefox build through WXT (sidebar instead of side panel).
- [ ] Optional: opt-in language-model coach with the user’s own key; optional shared review cache on a serverless backend.

**Gate 3:** published on the Chrome Web Store; no P0 bugs open for 7 days.

## Risks, legal and open questions

The largest risk is depending on chess.com’s undocumented endpoint; the resolver chain and manual paste make that a slowdown, not an outage.

### Risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Callback endpoint changes or is blocked | Medium | High | Zod validation, fall back to public API, DOM, paste; selectors and URLs in config for quick patches |
| Public API lags behind just-finished games | Medium | Medium | Callback first; show “Game not published yet, retry in a minute” with auto-retry |
| Chess.com changes page markup | High | Low | DOM scrape is the third source only; contract tests on saved HTML |
| Extension seen as a cheating aid | Low | High | Hard guard against analysing unfinished games (FR-1.6); say so in the store listing |
| Slow devices miss budgets | Medium | Medium | Benchmark-scaled node budgets; Fast mode; progressive results |
| Labels feel wrong to users | Medium | High | Reference set, tunable config, conservative Brilliant rule, “Why this label?” tooltip showing the numbers |
| Store rejection | Low | High | Minimal permissions, no remote code, clear privacy statement, original branding |

### Legal and licensing

- **GPL-3.0.** Stockfish is GPL-3.0, so the extension is GPL-3.0. Publish the full source and link it from the store page and the About screen. Keep all third-party licenses in `THIRD_PARTY_LICENSES.md`.
- **Trademarks.** Do not use “Chess.com” in the extension name or icon, and do not copy its icons, colours or label art. Describing compatibility in the description (“works with games on chess.com”) is acceptable.
- **Terms of use.** The public API is offered for public use. The callback endpoint and DOM reading are not documented; use them only for the single game the user asks about, at human speed, with no bulk fetching. Review chess.com’s terms before launch.
- **Opening data.** Use openly licensed data (the lichess `chess-openings` set is CC0).

### Open questions

- [x] Does the callback endpoint answer without a logged-in session? Yes (Phase 0).
- [x] How fast does the public API list a just-finished game? Within 7 s in the one case measured (Phase 0).
- [x] Should the review show an “estimated game rating”? No, left out for now (tested December 2026 on 2,716 evaluated Lichess games). For rapid, an estimate from one game misses by about 270 rating points on average, against 306 for always guessing the average. Ten games bring that to about 210 (calculated, not measured). Blitz and bullet are worse.
- [x] Final product name: Chess Aftermate. Its logo is in `logo/`, and the product uses its four colours.

## Appendix: instructions for the implementing agent

Work phase by phase, keep `core` pure, and stop at each gate to report results before continuing.

### Working rules

1. Read this whole PRD first. When the PRD and reality disagree (an endpoint shape, a library API), trust what you measure, update `docs/SPIKE.md`, and flag the change in your report.
2. Start with Phase 0. Do not write UI beyond an empty side panel until Gate 0 passes.
3. Keep `packages/core` free of `window`, `document`, `chrome.*` and `fetch`. A lint rule (`no-restricted-globals`) enforces it.
4. Put every threshold, budget, URL and selector in a named config. No magic numbers in logic.
5. Write tests with each feature: unit tests for `core`, fixture tests for adapters, and a Playwright test per acceptance criterion as it becomes reachable.
6. Commit in small steps with messages that name the FR or AC they implement, for example `feat(core): classify Miss (FR-4.1, section 5)`.
7. CI never calls chess.com. Save real responses once as fixtures and test against them.
8. Never add a permission, a remote script or a network destination that this PRD does not list. If you think one is needed, stop and ask.
9. Never analyse a game without a final result, and never read a position from a live board (FR-1.6). This rule has no exceptions, including for testing.
10. Use original names, icons and colours. Do not copy chess.com assets, text or styling.

### Definition of done for any task

- Code compiles with `strict` TypeScript and passes lint.
- Tests for the change exist and pass; `core` coverage stays at 90% or higher.
- The extension builds with `pnpm build` and loads unpacked in Chrome without console errors.
- The FR or AC it implements is named in the commit or PR.

### Report at each gate

- Which tasks are done, which are not, and why.
- Measured numbers against the NFR budgets (first paint, Pass 1 time, Pass 2 time, peak memory, nps).
- For Gate 2, the reference report: exact agreement, within-one agreement, Brilliant precision, confusion matrix.
- Any change you made to this PRD’s assumptions.

### Commands the repository should provide

```text
pnpm install          install all workspace packages
pnpm dev              WXT dev build with hot reload (load extension/.output/chrome-mv3)
pnpm build            production build + zip for the store
pnpm build:web        the page for phones, into web/dist
pnpm preview:web      serves that page on this computer
pnpm test             Vitest across all packages
pnpm test:e2e         Playwright with the unpacked extension
pnpm reference        reference-set report for classification
pnpm lint             ESLint + type check
```
