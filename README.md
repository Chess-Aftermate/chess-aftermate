<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo/svg/logo-horizontal-on-dark.svg">
    <img src="logo/svg/logo-horizontal.svg" alt="Chess Aftermate" height="72">
  </picture>
</p>

<p align="center">Free, full reviews of your finished chess.com games, made on your own computer.</p>

<p align="center"><img src="docs/images/panel.png" alt="The report of a game, and a mistake on the board with the better move" width="720"></p>

Chess Aftermate is a Chrome extension. It opens beside a finished game, runs [Stockfish](https://stockfishchess.org/) in your browser and tells you what happened. There is no account, no limit and no server.

## What it does

- **Labels every move,** from Brilliant to Blunder, and says why in a sentence.
- **Names one thing to work on** from every game, with the moves that show it.
- **Lets you try again:** retry your mistakes, or play any other move and see what it is worth.
- **Goes with you:** scan a code and go on with the review on your phone.
- **Shares** a picture or an annotated PGN, with or without names.
- **Keeps your games private.** Nothing is uploaded. [What is sent, and what is not](docs/PRIVACY.md).

It only reviews games that are over. It never reads a game that is still being played.

## Install it from the source

It is not in the Chrome Web Store yet. You need [Node.js](https://nodejs.org/) 22.12 or later, but below 25, and Chrome 123 or later.

```sh
corepack enable
pnpm install
pnpm build
```

Then open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick the folder `extension/.output/chrome-mv3`.

## Take part

Bug reports, ideas and code are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) says how to begin. Please report security problems [in private](SECURITY.md).

## Licence

[GPL-3.0](LICENSE). The engine, the chess pieces and the opening data are the work of others: [credits and licences](THIRD_PARTY_LICENSES.md).

Chess Aftermate is an independent project. It is not connected with or endorsed by chess.com.
