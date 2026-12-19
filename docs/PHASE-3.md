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
