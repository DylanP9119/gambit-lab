import { Chess, type Square } from 'chess.js';
import { parsePgn, replay } from './pgn.ts';
import { epd, repertoireMoves, type Line, type Repertoire } from './repertoire.ts';
import { forWhite, whitePercent, type Score } from './uci.ts';

export const REPORT_PLIES = 30; // the Bot Coach stops after 15 moves
export const MIN_MASTER_GAMES = 10; // a move masters played fewer times is a one-off, not theory

// Main line of a pasted game: a PGN (headers, comments, clocks, variations) or a bare move list.
export function parseGame(text: string): string[] {
  let t = text.replace(/\{[^}]*\}/g, ' ');
  for (let prev = ''; prev !== t; ) [prev, t] = [t, t.replace(/\([^()]*\)/g, ' ')]; // innermost variations first
  return parsePgn(t).lines[0] ?? [];
}

// ---- Finding a screenshot's position in the repertoires ----

const expand = (placement: string) => placement.split('/').map((r) => r.replace(/\d/g, (d) => '.'.repeat(+d))).join('');
const placementOf = (fen: string) => expand(fen.split(' ')[0]);
const diff = (a: string, b: string) => [...a].filter((ch, i) => ch !== b[i]).length;

// Moves (SAN) that take this position to the target board in at most `depth` plies.
function reach(fen: string, target: string, depth: number): string[] | null {
  const c = new Chess(fen);
  const cur = placementOf(fen);
  const white = c.turn() === 'w';
  for (let i = 0; i < 64; i++) {
    // Only a piece standing where the target differs has to move; one already in place stays put.
    if (cur[i] === target[i] || cur[i] === '.' || (cur[i] < 'a') !== white) continue;
    const square = ('abcdefgh'[i % 8] + (8 - Math.floor(i / 8))) as Square;
    for (const m of c.moves({ square, verbose: true })) {
      const d = diff(placementOf(m.after), target);
      // A move changes at most 4 squares (castling), so n more plies can fix at most 4n.
      const rest = d === 0 ? [] : d <= 4 * (depth - 1) ? reach(m.after, target, depth - 1) : null;
      if (rest) return [m.san, ...rest];
    }
  }
  return null;
}

export interface Located {
  rep: Repertoire;
  moves: string[];
  extra: number; // plies played past the repertoire's line
}

const MAX_EXTRA = 3; // plies searched past a line position; each one more multiplies the work by ~30

// A board (FEN placement field) on one of the repertoire lines, or up to 3 plies past one. Shortest detour wins.
export function locate(reps: Repertoire[], placement: string): Located | null {
  const target = expand(placement);
  const seen = new Set<string>();
  const starts: (Located & { fen: string; d: number })[] = [];
  for (const rep of reps) {
    for (const line of rep.lines) {
      const c = new Chess();
      for (let i = 0; i <= line.moves.length; i++) {
        if (i) c.move(line.moves[i - 1]);
        const fen = c.fen();
        if (seen.has(fen)) continue;
        seen.add(fen);
        const d = diff(placementOf(fen), target);
        if (d === 0) return { rep, moves: line.moves.slice(0, i), extra: 0 };
        starts.push({ rep, moves: line.moves.slice(0, i), extra: 0, fen, d });
      }
    }
  }
  let best: Located | null = null;
  for (const s of starts.sort((x, y) => x.d - y.d)) {
    const depth = best ? best.extra - 1 : MAX_EXTRA;
    if (s.d > 4 * depth) break; // sorted, so the rest are further away
    const tail = reach(s.fen, target, depth);
    if (tail) best = { rep: s.rep, moves: [...s.moves, ...tail], extra: tail.length };
  }
  return best;
}

// ---- The report ----

export type Verdict = 'Inaccuracy' | 'Mistake' | 'Blunder';

export interface Row {
  ply: number;
  san: string;
  uci: string;
  fenBefore: string;
  mine: boolean; // played by the repertoire's side
  repMoves: string[] | null; // what the repertoire plays here; null when it doesn't cover this position
  masters?: number; // masters games with this move; undefined until looked up (or past the masters book)
}

export const inRep = (r: Row) => !!r.repMoves?.includes(r.san);
export const isBook = (r: Row) => inRep(r) || (r.masters ?? 0) >= MIN_MASTER_GAMES;

export function rows(rep: Repertoire | undefined, sans: string[]): Row[] {
  const own = rep ? repertoireMoves(rep) : new Map<string, Set<string>>();
  const c = new Chess();
  return sans.map((san, ply) => {
    const fenBefore = c.fen();
    const m = c.move(san);
    const known = own.get(epd(fenBefore));
    return {
      ply,
      san: m.san,
      uci: m.from + m.to + (m.promotion ?? ''),
      fenBefore,
      mine: !!rep && m.color === rep.color,
      repMoves: known ? [...known] : null,
    };
  });
}

export type ExitKind = 'left-rep' | 'left-book' | 'they-left-book';

// Where the game left theory: your move off your repertoire, or the first move that is in neither book.
// The opponent playing a masters move your repertoire doesn't cover is not an exit.
export function exitOf(rs: Row[]): { row: Row; kind: ExitKind } | null {
  for (const r of rs) {
    if (r.mine && r.repMoves && !inRep(r)) return { row: r, kind: 'left-rep' };
    if (!isBook(r)) return { row: r, kind: r.mine ? 'left-book' : 'they-left-book' };
  }
  return null;
}

// Win-chance drop for the side that moved, lichess thresholds. Scores are from White's point of view.
export function verdict(before: Score, after: Score, mover: 'w' | 'b'): Verdict | null {
  const wp = (s: Score) => (mover === 'w' ? whitePercent(s) : 100 - whitePercent(s));
  const drop = wp(before) - wp(after);
  return drop >= 20 ? 'Blunder' : drop >= 10 ? 'Mistake' : drop >= 5 ? 'Inaccuracy' : null;
}

export type Grade = 'Brilliant' | 'Great' | 'Best' | 'Excellent' | 'Good' | Verdict;

// A label for a move that isn't book, from Stockfish's evals (White's view) around it.
// Brilliant: a sound sacrifice in a position that wasn't already won. Great: the only good move (the 2nd-best is
// much worse). Thresholds are ours, in the spirit of chess.com's; they won't always agree with it.
export function grade(g: { before: Score; after: Score; second?: Score; mover: 'w' | 'b'; best: boolean; sacrifice: boolean }): Grade {
  const v = verdict(g.before, g.after, g.mover);
  if (v) return v;
  const wp = (s: Score) => (g.mover === 'w' ? whitePercent(s) : 100 - whitePercent(s));
  const drop = wp(g.before) - wp(g.after);
  if (g.sacrifice && drop < 2 && wp(g.before) < 95 && wp(g.after) >= 40) return 'Brilliant';
  if (g.best && g.second && wp(g.before) - wp(g.second) >= 15) return 'Great';
  if (g.best) return 'Best';
  return drop < 2 ? 'Excellent' : 'Good';
}

// The repertoire line that shares the longest start with the game.
export function closestLine(rep: Repertoire, sans: string[]): Line | undefined {
  let best: Line | undefined;
  let bestLen = -1;
  for (const l of rep.lines) {
    let k = 0;
    while (k < sans.length && l.moves[k] === sans[k]) k++;
    if (k > bestLen) [best, bestLen] = [l, k];
  }
  return best;
}

// The repertoire the game follows furthest (any line, either colour).
export function closestRep(reps: Repertoire[], sans: string[]): Repertoire | undefined {
  let best: Repertoire | undefined;
  let bestLen = -1;
  for (const rep of reps) {
    const l = closestLine(rep, sans);
    let k = 0;
    while (l && k < sans.length && l.moves[k] === sans[k]) k++;
    if (k > bestLen) [best, bestLen] = [rep, k];
  }
  return best;
}

// Accuracy of one move from the win-chance drop. k = lichess's 0.04354 by default; game accuracy uses the steeper CC_K.
export function moveAccuracy(before: Score, after: Score, mover: 'w' | 'b', k = 0.04354): number {
  const wp = (s: Score) => (mover === 'w' ? whitePercent(s) : 100 - whitePercent(s));
  const drop = Math.max(0, wp(before) - wp(after));
  return Math.min(100, Math.max(0, 103.1668 * Math.exp(-k * drop) - 3.1669));
}

// Game accuracy close to chess.com's (CAPS2 is not public): a steep per-move curve and a power mean (p = 0.25) that
// weighs bad moves more than a plain average. Fitted to 184 chess.com-reviewed games, ratings 100-3200, Dec 2026:
// 5.3 points off chess.com's number on average (a plain lichess-style average was 12.9 off, nearly all too high).
const CC_K = 0.075;
const CC_P = 0.25;
export const accuracy = (moves: number[]) =>
  moves.length ? (moves.reduce((a, x) => a + Math.max(x, 1) ** CC_P, 0) / moves.length) ** (1 / CC_P) : undefined;

// Rating of a typical player with this accuracy, from the same games: chess.com accuracy ~ 2.86 + 10.4 ln(rating).
// Rough (one game is a small sample); clamped to 100-3200, rounded to 50.
export const gameRating = (acc: number) =>
  Math.round(Math.min(3200, Math.max(100, Math.exp((acc - 2.863) / 10.397))) / 50) * 50;

export const EVAL_DEPTH = 12; // game review: about 0.2 s a position

// One side's accuracy over a game, from the engine's top score at each position (side to move's view, as UCI gives it).
// Moves with a position not scored yet are left out.
export function sideAccuracy(sans: string[], side: 'w' | 'b', top: (fen: string) => Score | undefined): number | undefined {
  const evalOf = (fen: string): Score | undefined => {
    const c = new Chess(fen);
    if (c.isCheckmate()) return { cp: c.turn() === 'w' ? -100000 : 100000 };
    if (c.isGameOver()) return { cp: 0 };
    const s = top(fen);
    return s && forWhite(s, c.turn());
  };
  const g = new Chess();
  const out: number[] = [];
  for (const san of sans) {
    const mover = g.turn();
    const before = evalOf(g.fen());
    g.move(san);
    const after = evalOf(g.fen());
    if (mover === side && before && after) out.push(moveAccuracy(before, after, mover, CC_K));
  }
  return accuracy(out);
}

// Your accuracy in reviewed games, kept in this browser so My games can show it. Key: your colour + the moves.
const ACC_KEY = 'gambit-lab-accuracy-2'; // -2: chess.com-fitted formula (Dec 2026); older numbers were too high
const readAcc = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(ACC_KEY) ?? '{}');
  } catch {
    return {};
  }
};
// Adds accuracies reviewed elsewhere (the scheduled GitHub review); what this browser already has wins.
export function mergeAccuracy(rec: unknown) {
  if (!rec || typeof rec !== 'object') return;
  const ok = Object.entries(rec).filter(([, v]) => typeof v === 'number' && v >= 0 && v <= 100);
  localStorage.setItem(ACC_KEY, JSON.stringify({ ...Object.fromEntries(ok), ...readAcc() }));
}
// Games auto-reviewed (here and by the scheduled GitHub review) start from this day; older ones you review by hand.
export const AUTO_REVIEW_SINCE = Date.parse('2026-12-06T00:00:00Z');
export const savedAccuracy =(sans: string[], color: 'w' | 'b'): number | undefined => readAcc()[`${color}|${sans.join(' ')}`];
export function saveAccuracy(sans: string[], color: 'w' | 'b', acc: number) {
  localStorage.setItem(ACC_KEY, JSON.stringify({ ...readAcc(), [`${color}|${sans.join(' ')}`]: Math.round(acc * 10) / 10 }));
}
