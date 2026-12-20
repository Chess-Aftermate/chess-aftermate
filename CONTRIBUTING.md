# Taking part in Chess Aftermate

Thank you for helping. Small changes can go straight to a pull request. For anything bigger, open an issue first, so that nobody works in vain.

## Set it up

You need Node.js 22.12 or later, but below 25.

```sh
corepack enable
pnpm install
pnpm dev          # the extension, rebuilt whenever a file changes
```

To load a finished build instead, run `pnpm build` and load `extension/.output/chrome-mv3` as an unpacked extension.

## Where things are

| Folder | What is in it |
| --- | --- |
| `packages/core` | The rules: labels, accuracy, reasons. No browser and no network. |
| `packages/engine` | Running Stockfish and planning its searches |
| `packages/adapters` | Getting a finished game from chess.com |
| `extension` | The extension and its panel |
| `web` | The page for phones. It reuses the parts of the panel. |
| `e2e` | Tests in a real browser |
| `store` | Text and pictures of the Chrome Web Store listing |

The [product requirements](Free%20chess%20game%20review%20extension%20PRD.md) say what each part must do. Their numbers, such as FR-6.11, are used in commits and tests.

## Rules that always apply

1. **Fair play.** Never analyse a game without a final result, and never read a position from a game that is being played. There is no exception, not even for a test.
2. **Privacy.** No new permission, no scripts from elsewhere and no other network address without agreement in an issue first.
3. **Nobody's names.** Saved games in tests hold no real usernames. Never commit a raw chess.com response.
4. **Original work.** Do not copy names, icons, texts or colours from chess.com or from other review tools.
5. **`packages/core` stays pure:** no `window`, `document`, `chrome` or `fetch`.
6. **Old codes keep working.** A QR code holds a whole review, so the page for phones reads every format there ever was.

## Before you open a pull request

```sh
pnpm lint
pnpm typecheck
pnpm test
```

If you changed something that can be seen or clicked, run the browser tests as well. They use saved games and never contact chess.com.

```sh
pnpm exec playwright install chromium webkit    # only once
pnpm build:web
WXT_PHONE_PAGE=https://phone.example/review/ pnpm build
pnpm test:e2e
```

In PowerShell, set the address with `$env:WXT_PHONE_PAGE = 'https://phone.example/review/'` first.

## How a pull request goes

1. Fork the project and make a branch for your change.
2. Keep it to one subject, and add a test when behaviour changes.
3. Open the pull request, and say what changes for the person using it. Add a picture if it can be seen.
4. The checks run. On your first pull request, a maintainer has to start them.
5. A maintainer reads it and merges it, or says what is missing.

Merging to `main` also publishes the page for phones.

## Licence

The project is under [GPL-3.0](LICENSE), and your contribution will be too. It stays yours.
