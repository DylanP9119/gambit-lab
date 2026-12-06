# Gambit Lab

A free chess opening trainer that runs in your browser. Drill your repertoire, learn gambits and beginner traps, review your chess.com games, and analyse any position with Stockfish 19.

**Try it:** https://dylanp9119.github.io/gambit-lab/

Works offline, and you can add it to your phone's home screen like an app.

## Features

- **Drill**: the app plays your opponent's moves and you find yours from memory. Wrong moves show the book move, how much the evaluation drops, and why. When a line ends you can keep playing against a bot of about 1500 that follows master games, then plays on its own.
- **Gambo**: a pawn in sunglasses who comments briefly on mistakes, sacrifices and finished lines.
- **Gambits and traps**: over 600 gambits ordered by popularity, plus a "Traps for beginners" folder (Fried Liver, Légal's Mate, Elephant Trap, Stafford and more).
- **Explore tree**: browse openings with move popularity and win rates from the Lichess masters database.
- **My games**: enter a chess.com username to see your win rate for each opening you play, and which ones need work.
- **Snap & Check**: paste a PGN or a screenshot of a finished game for a move-by-move report: book moves, where you left theory, and Brilliant / Great / Best / Mistake / Blunder grades.
- **Free analysis**: set up any position and get three engine lines with a best-move arrow.
- **Repertoires**: build your own lines or import PGN. Everything is stored in your browser; there's no account.

## Running it locally

```sh
npm install
npm run dev
```

Then open http://localhost:5173. `npm test` runs the tests and `npm run build` makes a production build.

The desktop build uses the full multi-threaded Stockfish when the page is cross-origin isolated. Phones get the smaller "lite" build.

## Bot Coach (Firefox and Chrome extension)

`extension/` has an optional Firefox and Chrome extension that tells you whether your moves are still in your repertoire while you play chess.com **bots**. It only works on bot games and never suggests moves. See [extension/README.md](extension/README.md).

## Built with

React, TypeScript, Vite, [chessground](https://github.com/lichess-org/chessground), [chess.js](https://github.com/jhlywa/chess.js), [Stockfish](https://stockfishchess.org/) (WebAssembly), and the [Lichess](https://lichess.org) opening explorer and opening names.
