# Chrome Web Store listing

Everything the store's dashboard asks for, in the order of its tabs. Text in a grey box is meant to be copied as it is. What is said here has to match the extension, [the privacy policy](../docs/PRIVACY.md) and the manifest.

## Package

`pnpm zip` builds the file to upload. It lands in `extension/.output/` and ends in `-chrome.zip`. Every upload needs a higher `version` in `extension/package.json` than the last one. Build it without `WXT_PHONE_PAGE`, so that codes lead to the public page.

The name and the summary come from the manifest and cannot be changed in the dashboard:

- **Name:** Chess Aftermate
- **Summary:** Free, full reviews of your finished chess.com games. Stockfish runs on your computer: no account, no limits, nothing uploaded.

## Store listing

**Description**

```text
Chess Aftermate goes through your finished chess.com games and tells you what happened, move by move. It is free, has no limits and needs no account.

Open a finished game and click the icon. Stockfish, one of the strongest chess engines, runs on your own computer, and the first labels show within seconds.

WHAT YOU GET
• A label and a reason for every move, from Brilliant to Blunder
• Accuracy for both players and for each phase of the game
• One thing to work on, with the moves that show it
• Retry your mistakes, with a hint when you are stuck
• Try any other move on the board and see what it is worth
• Scan a code and go on with it on your phone
• Save a picture or an annotated PGN, with or without names
• Paste the PGN of a finished game from any other site
• Light and dark, with four boards and three sets of pieces

PRIVATE
Your games are analysed in your browser. Nothing is uploaded for that, and there are no ads, no tracking and no server of ours.

FAIR PLAY
It only opens games that are over. The engine does not start for a game that is still being played.

OPEN SOURCE
Free software under the GPL-3.0 licence. Read the code, report a problem or help: https://github.com/Chess-Aftermate/chess-aftermate

GOOD TO KNOW
Standard chess only for now. Daily games are not opened by themselves, but you can paste the PGN of a finished one.

An independent project. It is not connected with or endorsed by chess.com.
```

| Field | Answer |
| --- | --- |
| Category | Games |
| Language | English |
| Store icon | `logo/png/icon-128.png` |
| Screenshots, in this order | `store/images/screenshot-1-report.png`, `-2-moves`, `-3-lesson`, `-4-retry`, `-5-phone` |
| Small promo tile | `store/images/promo-small.png` |
| Marquee promo tile | `store/images/promo-marquee.png` |
| Video | leave empty |
| Homepage URL | `https://github.com/Chess-Aftermate/chess-aftermate` |
| Support URL | `https://github.com/Chess-Aftermate/chess-aftermate/issues` |
| Mature content | No |

## Privacy

**Single purpose**

```text
Reviews a finished chess game. The extension loads the game that the user opened on chess.com or pasted, analyses it with a chess engine that is part of the extension, and shows the result in the side panel.
```

**Why `sidePanel`**

```text
The review is shown in Chrome's side panel. It stays open beside the game, so the user sees both, and a running analysis does not stop when they click the page.
```

**Why `storage`**

```text
Keeps the user's settings, such as theme, board colours and review mode, and the measured speed of the engine on this computer, which decides how long a review may take.
```

**Why the host permissions** (`https://www.chess.com/*` and `https://api.chess.com/*`)

```text
The extension reviews games from chess.com and works on no other site. It needs www.chess.com to see which finished game is open, to show an "Open review" button on game pages and to load that game. It needs api.chess.com, the site's public interface, as a second source for the same game. It also sees whether a chess.com game may be in progress, so that it can switch off trying moves during play. It starts no analysis for a game without a final result.
```

**Remote code:** No, I am not using remote code. The engine is a WebAssembly file inside the package, and nothing that can run is downloaded.

**Data usage.** The store also counts what never leaves the computer. Tick these two and no others:

- **Personally identifiable information:** the usernames of the two players, which can be somebody's name.
- **Website content:** the moves, clocks, ratings and result of the game.

All three statements below them are true, so tick them all: the data is not sold or given to others, it is not used for anything but the single purpose, and it is not used to judge creditworthiness.

**Privacy policy URL:** `https://github.com/Chess-Aftermate/chess-aftermate/blob/main/docs/PRIVACY.md`

## Distribution

Free, public, all regions. There is nothing to buy.

## Test instructions

```text
No account is needed. Open the extension's side panel, click "Morphy's Opera Game, 1858", and wait about ten seconds for the full review. Any finished live game on chess.com works in the same way when the icon is clicked on its page.
```

## Drawing the pictures again

The screenshots show the real extension and a real review, with invented names. After a change that can be seen, run `pnpm build` and then `node store/images.mjs <font>`, where the font is Manrope as a variable `.woff2` file, for example from the npm package `@fontsource-variable/manrope`. The last picture opens the public page for phones.
