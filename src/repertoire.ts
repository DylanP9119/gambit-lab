import { Chess } from 'chess.js';
import { TRAPS_FOLDER } from './data/traps.ts';
import { parsePgn, replay, movetext, noteKey, moveLabel } from './pgn.ts';

export interface Line {
  id: string;
  name: string;
  moves: string[]; // SAN from the start position
}

export interface Repertoire {
  id: string;
  name: string;
  eco: string;
  color: 'w' | 'b';
  ideas: string;
  lines: Line[];
  notes: Record<string, string>; // see noteKey
  rank?: number; // gambit list: 1 = most played
  games?: number; // gambit list: master games that reached the gambit position
  folder?: string; // a built-in set, e.g. the beginner traps
}

export interface RepertoireDef {
  id: string;
  name: string;
  eco: string;
  color: 'w' | 'b';
  ideas: string;
  lines: { name: string; pgn: string }[];
  rank?: number; // gambit list: 1 = most played
  games?: number; // gambit list: master games that reached the gambit position
  folder?: string; // a built-in set, e.g. the beginner traps
}

// Yours: made by you or one of the starters, not one of the built-in lists (gambits, trap folder).
export const isOwn = (r: Repertoire) => !r.rank && !r.folder;

// Each def line is one PGN line (plus optional ? mistake variations).
export function buildRepertoire(def: RepertoireDef): Repertoire {
  const notes: Record<string, string> = {};
  const lines = def.lines.map((l, i) => {
    const parsed = parsePgn(l.pgn);
    if (parsed.lines.length !== 1) throw new Error(`${def.id} line ${i} must hold exactly one line`);
    Object.assign(notes, parsed.notes);
    return { id: `${def.id}-${i}`, name: l.name, moves: parsed.lines[0] };
  });
  const { lines: _, ...rest } = def;
  return { ...rest, lines, notes };
}

// Name for a line nobody named: where it leaves the other lines, e.g. "6…Ng4 7.Bg5 h6".
export function autoName(moves: string[], others: Line[]): string {
  let common = 0;
  for (const o of others) {
    let k = 0;
    while (k < moves.length && o.moves[k] === moves[k]) k++;
    common = Math.max(common, k);
  }
  const from = Math.min(common, Math.max(0, moves.length - 3));
  return movetext(moves.slice(0, from + 3), from) || 'Empty line';
}

export const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

// Position (EPD) -> repertoire moves played from it. Catches transpositions between lines.
export function repertoireMoves(rep: Repertoire): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const line of rep.lines) {
    const { sans, fens } = replay(line.moves);
    sans.forEach((san, i) => {
      const k = epd(fens[i]);
      if (!map.has(k)) map.set(k, new Set());
      map.get(k)!.add(san);
    });
  }
  return map;
}

// Adds a line, extending a line it continues. Refuses duplicates and lines that play a different own move
// in a position the repertoire already answers, so a drill always has exactly one right move.
export function addLine(rep: Repertoire, moves: string[], name?: string): { ok: boolean; message: string; rep: Repertoire } {
  if (!moves.length) return { ok: false, message: 'Play some moves first.', rep };
  const key = (m: string[]) => m.join(' ') + ' ';
  if (rep.lines.some((l) => key(l.moves).startsWith(key(moves)))) return { ok: false, message: 'Already in this repertoire.', rep };
  const own = repertoireMoves(rep);
  const { sans, fens } = replay(moves);
  for (let i = 0; i < sans.length; i++) {
    if (fens[i].split(' ')[1] !== rep.color) continue;
    const known = own.get(epd(fens[i]));
    if (known && !known.has(sans[i])) {
      return {
        ok: false,
        message: `Clashes with this repertoire: at ${moveLabel(i, sans[i])} it plays ${moveLabel(i, [...known][0])}.`,
        rep,
      };
    }
  }
  const prefixes = rep.lines.filter((l) => key(sans).startsWith(key(l.moves)));
  const rest = rep.lines.filter((l) => !prefixes.includes(l));
  if (prefixes.length) {
    // Keep the first prefix's id and name so its review schedule carries over.
    const lines = rep.lines.filter((l) => l === prefixes[0] || rest.includes(l)).map((l) => (l === prefixes[0] ? { ...l, moves: sans } : l));
    return { ok: true, message: `Extended “${prefixes[0].name}”.`, rep: { ...rep, lines } };
  }
  const line = { id: crypto.randomUUID(), name: name ?? autoName(sans, rest), moves: sans };
  return { ok: true, message: `Added “${line.name}”.`, rep: { ...rep, lines: [...rest, line] } };
}

export function noteFor(rep: Repertoire, fenBefore: string, san: string): string | undefined {
  return rep.notes[noteKey(fenBefore, san)];
}

// Openings for `side` (both sides if none) that the game can still follow: some line starts with the moves so far and goes on.
// Your own repertoires first, then the trap folders, then gambits by popularity.
export function stillPossible(reps: Repertoire[], sans: string[], side?: 'w' | 'b'): { rep: Repertoire; line: Line; count: number }[] {
  const order = (r: Repertoire) => r.rank ?? (r.folder ? 0.5 : 0);
  return reps
    .filter((r) => !side || r.color === side)
    .map((rep) => {
      const fits = rep.lines.filter((l) => l.moves.length > sans.length && sans.every((m, i) => l.moves[i] === m));
      return { rep, line: fits[0], count: fits.length };
    })
    .filter((x) => x.count > 0)
    .sort((a, b) => order(a.rep) - order(b.rep));
}

export interface TrapValue {
  wins: string; // "checkmate", "a piece", "4 points", "a winning attack"
  score: number; // for sorting: mate 100, else points won; a trap's attack 1
}
const WIN: Record<number, string> = { 2: 'a piece for a pawn', 3: 'a piece', 5: 'a rook', 9: 'the queen' };
// With rep's side to move after sans: what its lines win if the opponent falls for them within the next `horizon` plies.
// Mate, or 2+ points that the opponent can't take straight back and that are still there at the end of the line. A beginner
// trap that wins no material counts when its line gives up a piece and then checks: the Fried Liver's attack on the king.
// Each line replayed once and read from the moves, not the positions (chess.js is slow: every opening on every move
// took most of a second): after k moves, the material (White minus Black), and whether that move mated or checked.
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const replayed = new WeakMap<Line, { diff: number[]; mate: boolean[]; check: boolean[] }>();
function positions(l: Line) {
  let p = replayed.get(l);
  if (!p) {
    const c = new Chess();
    p = { diff: [0], mate: [false], check: [false] };
    for (const m of l.moves) {
      const mv = c.move(m);
      const check = /[+#]$/.test(mv.san);
      p.diff.push(p.diff.at(-1)! + (mv.captured ? VALUE[mv.captured] : 0) * (mv.color === 'w' ? 1 : -1) + (mv.promotion ? (VALUE[mv.promotion] - 1) * (mv.color === 'w' ? 1 : -1) : 0));
      p.mate.push(mv.san.endsWith('#'));
      p.check.push(check);
    }
    replayed.set(l, p);
  }
  return p;
}

export function trapValue(rep: Repertoire, sans: string[], horizon = 8): TrapValue | null {
  const n = sans.length;
  if (n % 2 !== (rep.color === 'w' ? 0 : 1)) return null;
  const sign = rep.color === 'w' ? 1 : -1;
  let best: TrapValue | null = null;
  for (const l of rep.lines) {
    if (l.moves.length <= n || !sans.every((m, i) => l.moves[i] === m)) continue;
    const p = positions(l);
    // Counted from before the opponent's last move, so taking back what it just took (a trade) is not a win.
    const base = sign * p.diff[Math.max(0, n - 1)];
    const at = (k: number) => (p.mate[k] ? 100 : sign * p.diff[k] - base);
    const end = Math.min(l.moves.length, n + horizon);
    const kept = at(l.moves.length); // still up at the end of the line
    let v: TrapValue | null = null;
    for (let k = n + 1; k <= end && !v; k += 2) {
      // After your move, and after the answer if the line has one: a capture they can take back is no win.
      const up = p.mate[k] ? 100 : Math.min(at(k), k + 1 <= end ? at(k + 1) : at(k), kept);
      if (up >= 2) v = { wins: up === 100 ? 'checkmate' : WIN[up] ?? `${up} points`, score: up };
    }
    // A piece given up with your very next move (so it isn't flagged from move 1), then a check: the Fried Liver's Nxf7 Kxf7 Qf3+.
    const attack = n + 2 <= end && at(n + 2) <= -2 && p.check.slice(n + 3, end + 1).some((ch, i) => ch && i % 2 === 0);
    if (!v && rep.folder === TRAPS_FOLDER && attack) v = { wins: 'a winning attack', score: 1 };
    if (v && (!best || v.score > best.score)) best = v;
  }
  return best;
}

// Replays every line in small idle-time chunks, so the first trapValue on a new opening doesn't freeze the page.
export function warmTraps(reps: Repertoire[]): () => void {
  const lines = reps.flatMap((r) => r.lines);
  let i = 0, timer = 0;
  const step = () => {
    for (const end = Math.min(lines.length, i + 100); i < end; i++) positions(lines[i]);
    if (i < lines.length) timer = window.setTimeout(step, 0);
  };
  timer = window.setTimeout(step, 300);
  return () => clearTimeout(timer);
}
