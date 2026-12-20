# Privacy

Chess Aftermate has no account, no analytics, no advertising and no server of its own.

This policy is for the extension and for the page that its QR codes open. Last changed on 20 December 2026.

## What the extension reads

- **The game you ask it to review:** moves, clocks, result, and the names and ratings of both players.
- **The addresses of open chess.com tabs,** to know which game is in front, and whether you may be playing at the moment. Trying moves is switched off then. It cannot see the addresses of other websites.
- **Player names on the game's page,** only when the first way to load the game fails, to find it in the public lists of these players.

It uses this for one thing: to make the review and show it to you.

## What stays on your computer

- **The analysis.** Stockfish runs in your browser. No position is sent anywhere to be analysed.
- **Your reviews.** The last 500, and the positions analysed for them, are kept in the browser's storage for this extension. "Clear saved reviews" in the settings deletes both, and so does removing the extension.
- **Error details.** They are shown to you with "Copy debug info", without names or game addresses, and go nowhere by themselves.

Your settings, such as the theme, are kept in Chrome's synced storage. If you have turned on sync in Chrome, Google copies them to your other computers. They say nothing about your games.

## What is sent

- **To chess.com:** a request for the game you want to review, the way your browser would ask for it while you are signed in. If the first source has no answer, the extension looks for the game in chess.com's public monthly lists of the two players' games.

That is all the extension sends.

## What you share yourself

A picture, a PGN, a QR code or a link is made on your computer, and only when you ask for it.

**"Continue on phone".** The code and the link hold the whole review: the moves, the evaluations and, unless you turn it off, the names and ratings of both players.

- Anyone who has the code or the link can read the review. It cannot be taken back or changed later.
- The page they open is the same for everyone. Browsers do not send the part of the link with the review, so the server of that page (GitHub Pages) sees that somebody visited, as with any website, but not which game.
- The page talks to no other address, keeps no copy of the review, and forgets your place in it when you close the tab. It remembers your settings on that phone.
- If you send the link through a messenger or mail, that service can read it like the rest of the message. Your phone's browser also keeps the link in its history.

## What never happens

- Nothing is sold, and nothing is given to others, whether for advertising, for credit checks or for any other purpose.
- No person reads your data. There is no server on which anybody could.

The use of information that the extension gets from chess.com follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Questions

Ask in [the project's issues](https://github.com/Chess-Aftermate/chess-aftermate/issues), which are public, or [in private](../SECURITY.md) when it is about a security problem. When this policy changes, the new text stands here, and the project's history shows what was changed.
