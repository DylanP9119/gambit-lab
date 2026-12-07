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
