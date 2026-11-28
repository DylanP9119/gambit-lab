import { Chess } from 'chess.js';

export interface ParsedPgn {
  lines: string[][]; // legal SAN from the start position; prefixes of longer lines dropped
  notes: Record<string, string>; // noteKey(fen before, san) -> {comment} text
}

// Reads every game and variation in a PGN. Conventions:
// - a {comment} after a move becomes that move's note (keyed by position, so transpositions share it)
// - a variation whose first move is marked ? or ?? is a mistake explanation, not a line to drill
// Throws with the move label on illegal moves or unbalanced brackets.
export function parsePgn(text: string): ParsedPgn {
  const clean = text
    .replace(/;([^\n]*)/g, '{$1}')
    .replace(/^\s*\[[^\]]*\]\s*$/gm, ' ')
    .replace(/\$\d+/g, ' ');
  const raw: string[][] = [];
  const comments: { moves: string[]; text: string }[] = [];
  const stack: { cur: string[]; bad: boolean; fresh: boolean }[] = [];
  let cur: string[] = [];
  let bad = false; // inside a mistake variation
  let fresh = false; // variation opened, no move yet

  for (const tok of clean.match(/\{[^}]*\}|\(|\)|[^\s(){}]+/g) ?? []) {
    if (tok[0] === '{') {
      const t = tok.slice(1, -1).trim();
      if (t && cur.length && !fresh) comments.push({ moves: [...cur], text: t });
    } else if (tok === '(') {
      stack.push({ cur, bad, fresh });
      cur = cur.slice(0, -1); // a variation replaces the move just played
      fresh = true;
    } else if (tok === ')') {
      if (!stack.length) throw new Error('Unbalanced ")" in PGN');
      if (!bad) raw.push(cur);
      ({ cur, bad, fresh } = stack.pop()!);
    } else if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)) {
      if (cur.length && !bad) raw.push(cur);
      cur = [];
    } else {
      const san = tok
        .replace(/^\d+(\.|…)+/, '')
        .replace(/^0-0(-0)?/, (m) => m.replace(/0/g, 'O'));
      if (!san.replace(/[!?]+$/, '')) continue;
      if (fresh) bad ||= /[^!?]\?{1,2}$/.test(san);
      fresh = false;
      cur.push(san.replace(/[!?]+$/, ''));
    }
  }
  if (stack.length) throw new Error('Unbalanced "(" in PGN');
  if (cur.length && !bad) raw.push(cur);

  const lines = raw.map((l) => replay(l).sans);
  const key = (l: string[]) => l.join(' ') + ' ';
  const notes: Record<string, string> = {};
  for (const c of comments) {
    const { sans, fens } = replay(c.moves);
    const k = noteKey(fens.at(-1)!, sans.at(-1)!);
    notes[k] = notes[k] ? `${notes[k]} ${c.text}` : c.text;
  }
  return {
    lines: lines.filter((l, i) => {
      const k = key(l);
      return !lines.some((o, j) => (j < i && key(o) === k) || (o.length > l.length && key(o).startsWith(k)));
    }),
    notes,
  };
}

// Normalized SAN plus the FEN before each move.
export function replay(moves: string[]): { sans: string[]; fens: string[] } {
  const chess = new Chess();
  const fens: string[] = [];
  const sans = moves.map((san, i) => {
    fens.push(chess.fen());
    try {
      return chess.move(san).san;
    } catch {
      throw new Error(`Illegal move "${san}" at ${moveLabel(i, san)} after ${moves.slice(0, i).join(' ') || 'the start'}`);
    }
  });
  return { sans, fens };
}

export function noteKey(fenBefore: string, san: string): string {
  return `${fenBefore.split(' ').slice(0, 4).join(' ')}|${san}`;
}

// "6.Be3" / "6…e5" for the move at ply index i (lines start from the initial position).
export function moveLabel(ply: number, san: string): string {
  return `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '…'}${san}`;
}

// "1.e4 c5 2.Nf3", or from a later ply: "6…e5 7.Nb3".
export function movetext(sans: string[], from = 0): string {
  return sans
    .slice(from)
    .map((s, k) => {
      const i = from + k;
      return i % 2 === 0 ? `${i / 2 + 1}.${s}` : k === 0 ? moveLabel(i, s) : s;
    })
    .join(' ');
}
