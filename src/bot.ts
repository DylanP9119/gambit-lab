import type { PvLine, Score } from './uci.ts';
import { games, type ExplorerMove } from './masters.ts';

// The practice opponent after a drilled line ends: it carries on with moves from master games while the
// position is still well known, then plays like a club player of about 1500.
// shortcut: "about 1500" is a shallow search plus picking among the top 3 moves, not a calibrated rating;
// use Stockfish's UCI_Elo with a second engine if a precise rating matters.
export const BOT_DEPTH = 8;
const SPREAD_CP = 80; // how much worse a move can be and still be picked often
const MIN_BOOK_GAMES = 20;

const cp = (s: Score) => ('mate' in s ? (s.mate > 0 ? 10000 - s.mate : -10000 - s.mate) : s.cp);

// A book move picked in proportion to how often masters played it, or null once the position is too rare.
export function pickBookMove(moves: ExplorerMove[], rand = Math.random): string | null {
  const total = moves.reduce((a, m) => a + games(m), 0);
  if (total < MIN_BOOK_GAMES) return null;
  let r = rand() * total;
  for (const m of moves) if ((r -= games(m)) < 0) return m.san;
  return moves[0].san;
}

// One of the engine's lines (UCI move): the best most often, weaker ones sometimes, much worse ones rarely.
export function pickEngineMove(lines: PvLine[], rand = Math.random): string {
  const best = cp(lines[0].score);
  const weights = lines.map((l) => Math.exp((cp(l.score) - best) / SPREAD_CP));
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lines.length; i++) if ((r -= weights[i]) < 0) return lines[i].pv[0];
  return lines[0].pv[0];
}
