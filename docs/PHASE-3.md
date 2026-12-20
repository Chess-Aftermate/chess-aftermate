# Phase 3: better labels, a new panel, more to do with a game

Started on 19 December 2026 after the question "why is 3... g6 an excellent move, and not a book move?", with the goal of beating the three leading review extensions on looks, functions and speed.

## 1. Opening book

The named lines of `chess-openings` stop where a name is reached, so ordinary moves fell out of the book early. The book now also holds what players rated 1800 or more really played in 457,441 games from the Lichess database (CC0).

| | Before | After |
| --- | --- | --- |
| Positions | 7,983 | 42,486 |
| Half-moves a game stays in the book, average of 11 games | 3.6 | 6.5 |
| 3... g6 in the Pirc Defense | Excellent | Book: 56% of 493 strong games |
| 4. h3 in the same game | Excellent | still not book: 2.4%, 7 games |

Main lines such as the Najdorf and the Ruy Lopez stay in the book to about move 11 to 13. Where a game leaves the book, the review names the usual moves.

## 2. Labels and explanations

- **Great is rarer.** About half of all Great moves simply took a piece that was left hanging. They are Best now.
- **Every move has a reason,** not only the weak ones. Weak moves say what went wrong, what that changed, and why the better move was better.
- **Accuracy by phase:** opening, middlegame and endgame.

## 3. Half the waiting time

Compared with a reference of 2.5 million nodes and three lines for every position of four games (197 positions, 58 weak moves):

| Second pass | Same label | Within one step | Weak moves found | Average error in points | Nodes per game |
| --- | --- | --- | --- | --- | --- |
| Before: 675k nodes, 3 lines | 72% | 96% | 52 of 58 | 0.92 | 23.2M |
| **Now: 300k nodes, 2 lines** | 73 to 79% | 95 to 96% | 53 to 54 of 58 | 0.99 to 1.12 | **12.2M** |
| 450k nodes, 2 lines | 76% | 96% | 52 of 58 | 1.06 | 16.6M |
| No second pass | 66% | 96% | 50 of 58 | 1.54 | 3.3M |

The ranges come from two runs with different hash sizes. They show how much chance there is in numbers from four games.

Tried and dropped, because the labels did not get better for the same work:

- searching backwards through the game and keeping the engine's memory;
- a third search where the value had moved between the first two;
- growing steps that stop when a label looks safe;
- narrower or wider rules for which moves get a second look.

In the real side panel, three games in a row, 52 to 80 plies:

| | Phase 2 | Now |
| --- | --- | --- |
| All labels shown | 2.1 to 4.3 s | 2.2 to 4.5 s |
| Final labels | 17.6 to 23.0 s | **10.0 to 12.5 s** |
| Peak memory | 377 to 410 MB | 400 to 411 MB |

## 4. A new panel

The old panel was one long column: summary, board, graph, text, moves. The board and the text about a move were rarely on screen together, and the board moved whenever something above it changed.

- **Two pages, one bar of controls.** Report says what happened. Moves is for going through it. The controls stay at the same place.
- **Nothing moves while stepping.** Every part of the Moves page has a fixed place, and the text about a move always takes the same height.
- **It fits from 320 px wide to a full window.** Short panels put the moves in one line and then leave out the graph. From 700 px wide, the board stays beside the report or the moves.
- **The game in one or two sentences** at the top of the report, with the decisive move as a link.
- **Light and dark**, four board colours, three sets of pieces.

### Colours

The colours are those of the logo: ink `#1D1522` on ivory `#FFF4E6`, or the other way round in the dark theme. Red is kept for what leads on, which is the main button, links, progress and the mark in the graph, because Blunder is red as well. The main button is a step darker than the logo's red, `#C93620`, so that its words can be read. Links use the logo's dark red `#A82A17`, and a light one in the dark theme. Contrast, where WCAG 2.2 AA asks for 4.5 for text and 3 for signs:

| | Light | Dark |
| --- | --- | --- |
| Text on the page, on a card, on a button | 16.3, 17.6, 15.0 | 16.3, 14.6, 11.8 |
| Quiet text on the same | 5.7, 6.1, 5.2 | 8.0, 7.1, 5.8 |
| Links on the same | 6.4, 6.9, 5.9 | 8.3, 7.4, 6.0 |
| Text on the main button | 4.8 | 4.8 |

The labels are softer than in the first version of this panel and further apart: Good and Forced used to be almost the same grey, and Best and Excellent almost the same green.

| Label | Colour | Light page, card | Dark page, card | White sign on it |
| --- | --- | --- | --- | --- |
| Brilliant | `#149483` | 3.5, 3.7 | 4.7, 4.2 | 3.8 |
| Great | `#5f83d4` | 3.4, 3.7 | 4.8, 4.3 | 3.7 |
| Best | `#3f8449` | 4.2, 4.5 | 3.9, 3.5 | 4.6 |
| Excellent | `#739266` | 3.2, 3.5 | 5.1, 4.5 | 3.5 |
| Good | `#507793` | 4.4, 4.7 | 3.7, 3.3 | 4.8 |
| Book | `#8d6955` | 4.5, 4.9 | 3.6, 3.2 | 4.9 |
| Inaccuracy | `#998528` | 3.4, 3.6 | 4.9, 4.3 | 3.7 |
| Mistake | `#be7c1c` | 3.2, 3.4 | 5.1, 4.6 | 3.4 |
| Miss | `#9c4ea1` | 4.8, 5.2 | 3.4, 3.0 | 5.2 |
| Blunder | `#c43d45` | 4.7, 5.1 | 3.5, 3.1 | 5.1 |
| Forced | `#7c7f86` | 3.7, 4.0 | 4.4, 3.9 | 4.0 |

The five colours that mark moves in the graph stay apart for everybody: the smallest difference is 15.3 in OKLab x 100 with full colour vision, where 15 is the target, and 8.3 for red-green colour blindness, where 8 is. With the rarer blue-yellow kind, the teal of Brilliant and the blue of Great come close. Every label also has its own sign and its name in text.

### The second look

After trying it, the owner found the panel cluttered and its icons cheap. What changed:

- **Fewer things at once.** The header had five buttons and has two, with the rest in a "More" menu. Accuracy is shown once, not three times. What can be done with a finished review stands at the end of the report as a list.
- **The types of move come right after the accuracy, and lead to the board.** A click on "3 mistakes" opens the first of them, lists only those three, and the dock goes from one to the next (FR-6.5).
- **New signs and icons,** all drawn for this project on one grid with the same line and round ends. Signs are rounded squares with a soft light from above, in the panel, on the board and in the shared picture.
- **Buttons are round and filled,** not outlined, and react at once when pressed.

## 5. A board of our own

`cm-chessboard` showed a position. Trying moves needs more: dragging, legal squares, choosing a piece for a pawn, the label on the square, and a way to do it all from the keyboard. Our own board does that in about 350 lines. Pieces are moved by the browser's compositor, so a step costs no layout. The pieces are three open sets from Lichess; `THIRD_PARTY_LICENSES.md` names their authors.

## 6. More to do with a game

- **Try your own move** (FR-6.7). Drag or click a piece in any position. The move gets a label and a reason by the same rules as the moves of the game.
- **Retry your mistakes** (FR-6.6). Each one is asked, with a hint, judged, and answered after two tries.
- **Share** (FR-6.8): a picture, with or without names, and a PGN with evaluations, labels and comments.
- **A tab of its own, and recent reviews** (FR-6.9).
- **All of it from the keyboard**, moving a piece included.

**Fair play.** Trying moves is the first function that could help during a game, so it is off while a play page, or the page of any game other than the one on show, is in front in any window (FR-1.6).

## 7. Speed

In the real side panel, two runs of two games in a row (80 and 52 plies) on a quiet machine:

| | Budget | Now |
| --- | --- | --- |
| First paint, in a tab | 300 ms | 56 to 76 ms |
| All labels shown | 5 s | 1.8 to 3.4 s |
| Final labels | 30 s | 9.2 to 9.7 s |
| Stepping to the next move | 16 ms | 5.5 ms, at most 11.6 |
| Longest task on the main thread | 50 ms | none over 50 |
| Peak memory | 400 MB | 377 to 378 MB |
| Scripts of the panel, compressed | 150 KB | 82 KB |
| Package | 30 MB | 2.7 MB |

- The 2.2 s for a first load noted in Phases 1 and 2 belongs to the headless test browser. A plain page without any script takes as long there.
- With every engine result, the report used to write the text of all key moments again, and three moves were checked for a sacrifice from scratch. Both now remember what cannot have changed. With the processor slowed four times, tasks over 50 ms went from 43 to 12, and the review from 19.4 to 12.8 s.
- On a busy machine, before that change, the same games took up to 5.8 s to all labels and 14.5 s to the final ones.

## 8. On to the phone

"Continue on phone" in a finished report shows a QR code (FR-6.10). It opens a page with the same report, moves and reasons, where moves can be tried and mistakes retried.

**No server holds anything.** The review is in the code itself, after the `#` of the link, which browsers keep to themselves. `packages/core/src/pack.ts` stores the moves and what the engine found, each as a choice out of as many as there are. Labels, reasons and accuracy are worked out again by the same rules and come out the same: the tests compare every field and sentence of three real reviews, and a browser test reads a code from a screenshot and compares every move with the panel.

| Game | Plies | As saved | In the code | Code version |
| --- | --- | --- | --- | --- |
| 10 minutes | 62 | 30 KB | 707 bytes | 19 |
| 3 minutes | 67 | 33 KB | 764 bytes | 20 |
| Without clocks | 80 | 39 KB | 661 bytes | 18 |

A long game first loses the last two plies of the engine's lines (no text of the three games changed), then the clocks, then two more plies. The most that is used is version 25.

**Speed.** The code shows 0.1 to 0.2 s after the click. The page is 350 KB, of which the report needs about 80, and the engine (1.2 MB compressed) comes only when somebody tries a move.

| | Report on screen |
| --- | --- |
| Slow 4G, processor slowed four times | 1.9 to 2.1 s |
| Good 4G, processor slowed twice | 0.8 to 0.9 s |
| Wi-Fi, this computer | 0.3 s |

**Fair play.** A phone cannot tell whether a game is being played elsewhere, so trying moves is always on there. That is an exception to FR-1.6, decided by the owner. The page only opens reviews of finished games, and has no box for a PGN or a position.

The owner has opened it on a phone over the home network, and it worked. **Still to check:** whether the code of a very long game scans comfortably. The limit of version 25 is an estimate until then.

## 9. One thing to work on

Every finished report names one habit that would have helped the player at the bottom most, and what happened in this game: "Look for the reply first. Before each move, look at every check, capture and threat it allows. 24. Kf1 allows Nxd2+, which wins a pawn. 25. Qe1 and 4 other moves had the same problem." (FR-6.11)

`packages/core/src/lesson.ts` groups the weak moves by the reason the review already gives for them and takes the group that cost the most. There are eleven such themes, from loose pieces to trades. If most was lost on moves played within seconds, or in time trouble, that is the lesson instead. A game without weak moves gets its costliest good move or the end of the opening book.

It needs no extra search. The rules were tuned on 25 other games, both sides. **Nobody has checked yet whether a strong player would name the same thing.**

## 10. Left out on purpose

Functions that other review extensions have and this one does not: puzzles and opening courses, a profile of somebody's playing style, other languages, and sounds. The first two need a server or a large collection, and the review itself came first.

## 11. Still open

- The reference set for Gate 2: 10 games to be marked by hand.
- Lichess needs a new host permission, which is a decision for the owner.
- The store listing: screenshots, privacy statement, and a public address for the source.
- The public address of the page for phones. `.github/workflows/pages.yml` publishes it with every push to `main`, once the project is on GitHub. Until the address is set in `extension/lib/phone.ts`, the button is hidden.
