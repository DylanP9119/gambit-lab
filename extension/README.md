# Gambit Lab Bot Coach (Firefox and Chrome extension)

A live opening check for **chess.com bot games only**. After each of your moves it says whether the move was in your
Gambit Lab repertoire, and after a wrong move, which move the book plays. No engine, no best move, no arrows.

- In book: green "Book move ✓" and the repertoire's name.
- Not in book: orange "Not in your opening. The book move is Bc4. Use chess.com's undo and try again."
- Optional hint (tick "Hint before your move"): on your turn, the piece type only, e.g. "Hint: think about a knight
  move". Never a square.
- It turns itself off once the game leaves the opening: when you or the bot leave your lines, when your prepared line
  ends, or after move 15, whichever comes first.
- "N openings still possible" (cyan dropdown): the openings for your side in Gambit Lab (yours, the traps and the
  gambits) that the game can still turn into, e.g. after 1.e4 as Black: Caro-Kann, Scandinavian gambits… Names and line
  counts only, never moves. Pick one and the coach checks your moves against that opening instead of your own
  repertoires; pick the first entry to go back. A new game resets it. The list stops after move 15.
- When the game is over, "Open full review in Gambit Lab" opens the game in Snap & Check, where full Stockfish analysis
  is allowed.

## Fair Play

chess.com's Fair Play Policy bans extensions and tools that analyze positions during play, but explicitly does not apply
to games against chess.com computer bots (checked Dec 2026). That exemption is why the URL gate must never be loosened.
Re-check the policy if it changes.

## Install

The same build works in Firefox and Chrome.

1. `npm run build:ext` (from the `gambit-lab` folder). The extension is built into `extension/dist`.
2. Load it:
   - **Firefox:** go to `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → pick `extension/dist/manifest.json`.
     Firefox removes temporary add-ons when it closes, so repeat this after a restart. If the panel doesn't show on
     chess.com, click the puzzle-piece (Extensions) button in the toolbar and allow Gambit Lab Bot Coach on the site.
     Keeping it installed needs the add-on signed by Mozilla (free, on addons.mozilla.org, as an unlisted add-on).
   - **Chrome:** `chrome://extensions` → turn on Developer mode → Load unpacked → pick `extension/dist`.
3. Open Gambit Lab (https://dylanp9119.github.io/gambit-lab/ or `npm run dev`) once. The extension copies your
   repertoires from it, and again every time you open it after editing them.
4. Play a bot at https://www.chess.com/play/computer. The panel sits at the top of the page.

Gambit Lab hosted somewhere else? Add its address to the `sync.js` entry in `public/manifest.json` and rebuild.

## Rules it follows

- The content script matches only `https://www.chess.com/play/computer*`, and `isBotGame` in `coach.ts` re-checks the URL
  on every page update (chess.com changes pages without reloading). Anywhere else the panel shows
  "Off: not a bot game." and nothing is read.
- No Stockfish in the extension. Book lookup against your repertoire only.
- Never auto-click, never move pieces, never press undo for the user.

## Files

- `coach.ts`: the URL gate and the book check (tested in `coach.test.ts`, run with `npm test`).
- `content.ts`: reads the chess.com page and draws the panel.
- `selectors.ts`: every chess.com page detail in one place. When chess.com changes its markup and the panel says it
  can't read the move list, fix the selectors there.
- `public/sync.js`: runs on Gambit Lab pages only and stores the repertoires the site posts to its own page.
