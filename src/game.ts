import { Chess, type Square } from 'chess.js';
import { parsePgn, replay } from './pgn.ts';
import { epd, repertoireMoves, type Line, type Repertoire } from './repertoire.ts';
import { formatScore, forWhite, pvToSan, uciToMove, whitePercent, type PvLine, type Score } from './uci.ts';
import { TRAPS_FOLDER } from './data/traps.ts';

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
export const savedAccuracy =(sans: string[], color: 'w' | 'b'): number | undefined => readAcc()[`${color}|${sans.join(' ')}`];
export function saveAccuracy(sans: string[], color: 'w' | 'b', acc: number) {
  localStorage.setItem(ACC_KEY, JSON.stringify({ ...readAcc(), [`${color}|${sans.join(' ')}`]: Math.round(acc * 10) / 10 }));
}

// What counts as a missed chance: the beginner traps and the 40 most played gambits.
export const chanceReps = (reps: Repertoire[]) => reps.filter((r) => r.folder === TRAPS_FOLDER || (r.rank ?? Infinity) <= 40);

export interface Missed {
  rep: Repertoire;
  line: Line;
  ply: number; // where the line and the game split, on your move
  san: string; // the line's move there
}
// Openings among `reps` (traps, gambits) the game allowed and you passed up: the game followed one of their lines up to
// your move, and you played something else. Deepest match first (the opponent's moves made it possible), one per
// opening, at most `max`. From move 2 on: at move 1 every gambit is "possible".
export function missedChances(reps: Repertoire[], sans: string[], color: 'w' | 'b', max = 2): Missed[] {
  const mine = (ply: number) => ply % 2 === (color === 'w' ? 0 : 1);
  const best: Missed[] = [];
  for (const rep of reps) {
    if (rep.color !== color) continue;
    let top: Missed | null = null;
    for (const line of rep.lines) {
      let k = 0;
      while (k < line.moves.length && k < sans.length && line.moves[k] === sans[k]) k++;
      if (k >= 2 && k < line.moves.length && k < sans.length && mine(k) && (!top || k > top.ply)) top = { rep, line, ply: k, san: line.moves[k] };
    }
    // A longer line of the same opening that you did follow: no miss at this point.
    if (top && !rep.lines.some((l) => l.moves.length > top!.ply && l.moves[top!.ply] === sans[top!.ply] && sans.slice(0, top!.ply).every((m, i) => l.moves[i] === m))) best.push(top);
  }
  return best.sort((a, b) => b.ply - a.ply || (a.rep.rank ?? 0) - (b.rep.rank ?? 0)).slice(0, max);
}

// The opening to drill for a chess.com opening family you score badly in ("Caro Kann Defense", "Kings Pawn Opening"):
// one of yours or a built-in set by name, else the one whose lines your games in that family follow furthest. Gambits
// only by the moves, and only when they follow your games clearly further: there are hundreds, one always fits a bit.
const normName = (s: string) => s.toLowerCase().replace(/defence/g, 'defense').replace(/[^a-z]/g, '');
export function studyRep(reps: Repertoire[], family: string, color: 'w' | 'b', games: string[][]): Repertoire | undefined {
  const mine = reps.filter((r) => r.color === color);
  const plain = mine.filter((r) => !r.rank);
  const f = normName(family);
  const named = plain.find((r) => normName(r.name).startsWith(f));
  if (named) return named;
  const depth = (r: Repertoire) =>
    games.reduce((sum, sans) => {
      const l = closestLine(r, sans);
      let k = 0;
      while (l && k < sans.length && l.moves[k] === sans[k]) k++;
      return sum + k;
    }, 0);
  const best = (rs: Repertoire[]) => rs.map((r) => ({ r, d: depth(r) })).sort((a, b) => b.d - a.d || (a.r.rank ?? 0) - (b.r.rank ?? 0))[0];
  const p = best(plain), g = best(mine.filter((r) => r.rank));
  const pick = !g || (p && p.d * 1.4 >= g.d) ? p : g;
  return pick && pick.d >= 2 * games.length ? pick.r : undefined; // at least a move each on average
}

// The counter to the opponent's opening that you missed: your first move in the first 15 that Stockfish rates an
// inaccuracy or worse, with its best line there. null: you met the opening well. Saved by the GitHub review.
export interface Slip {
  ply: number;
  played: string;
  verdict: Verdict;
  best: string; // "6…c5 7.Nf3 Nc6"
  bestEval: string; // White's view, "+0.35"
  playedEval: string;
}
export function firstSlip(sans: string[], side: 'w' | 'b', top: (fen: string) => PvLine | undefined): Slip | null {
  const g = new Chess();
  for (const [ply, san] of sans.slice(0, REPORT_PLIES).entries()) {
    const fen = g.fen();
    const mover = g.turn();
    const before = top(fen);
    const mv = g.move(san);
    if (mover !== side || !before?.pv.length) continue;
    const bestMv = uciToMove(before.pv[0]);
    if (mv.from === bestMv.from && mv.to === bestMv.to) continue;
    const c = new Chess(g.fen());
    const after = c.isCheckmate() ? { cp: c.turn() === 'w' ? -100000 : 100000 } : c.isGameOver() ? { cp: 0 } : top(g.fen()) && forWhite(top(g.fen())!.score, c.turn());
    if (!after) continue;
    const b = forWhite(before.score, mover);
    const v = verdict(b, after, mover);
    if (v) return { ply, played: san, verdict: v, best: pvToSan(fen, before.pv, 3), bestEval: formatScore(b), playedEval: formatScore(after) };
  }
  return null;
}
