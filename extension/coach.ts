import { Chess } from 'chess.js';
import { REPORT_PLIES, closestRep } from '../src/game.ts';
import { material } from '../src/material.ts';
import { movetext } from '../src/pgn.ts';
import { epd, repertoireMoves, stillPossible, type Repertoire } from '../src/repertoire.ts';

// The hard gate: chess.com computer games only. Everything else (live, daily, online, analysis) gets nothing.
export function isBotGame(href: string): boolean {
  const u = new URL(href);
  return u.origin === 'https://www.chess.com' && /^\/play\/computer(\/|$)/.test(u.pathname);
}

export type Color = 'w' | 'b';
export interface Book {
  user: Color;
  reps: Repertoire[];
  moves: Map<string, Set<string>>; // EPD -> repertoire moves from there, all of the user's repertoires for this colour
}

// Your own repertoires for this colour, or only the one opening you picked in the panel (any opening, gambits too).
export function makeBook(reps: Repertoire[], user: Color, focus = ''): Book {
  // Older copies have no own flag: those held only your own repertoires.
  const mine = reps.filter((r) => r.color === user && (focus ? r.id === focus : (r as { own?: boolean }).own !== false));
  const moves = new Map<string, Set<string>>();
  for (const r of mine) for (const [k, s] of repertoireMoves(r)) moves.set(k, new Set([...(moves.get(k) ?? []), ...s]));
  return { user, reps: mine, moves };
}

export interface Verdict {
  tone: 'ok' | 'warn' | 'off';
  text: string;
  hint?: string; // piece type only, never a square
}

const PIECE: Record<string, string> = { N: 'a knight move', B: 'a bishop move', R: 'a rook move', Q: 'a queen move', K: 'a king move', O: 'castling' };

// Piece types of the book moves, never the squares: "a knight move or a pawn move".
const pieces = (moves: Set<string>) => [...new Set([...moves].map((m) => PIECE[m[0]] ?? 'a pawn move'))].join(' or ');

// Judges the moves so far. After a wrong move it names the book move (bot games only, so that's allowed: see README).
// Before your move it gives only the piece type, as an optional hint. Throws on an illegal move (a misread move list).
export function judge(book: Book, sans: string[]): Verdict {
  const side = book.user === 'w' ? 'White' : 'Black';
  if (!book.reps.length) return { tone: 'off', text: `No ${side} repertoire yet. Open Gambit Lab once so the coach can load your lines.` };
  const c = new Chess();
  const yours = (ply: number) => ply % 2 === (book.user === 'w' ? 0 : 1);
  for (let i = 0; i < sans.length; i++) {
    if (i >= REPORT_PLIES) return { tone: 'off', text: 'Off: past move 15, the opening is over.' };
    const known = book.moves.get(epd(c.fen()));
    const san = c.move(sans[i]).san;
    if (known?.has(san)) continue;
    if (!known) return { tone: 'off', text: 'Off: your prepared line ends here.' };
    if (!yours(i)) return { tone: 'off', text: 'Off: the bot left your lines.' };
    const right = [...known].join(' or ');
    if (i < sans.length - 1) return { tone: 'off', text: `Off: you left your lines at move ${Math.floor(i / 2) + 1} (book: ${right}).` };
    return { tone: 'warn', text: `Not in your opening. The book move is ${right}. Use chess.com's undo and try again.` };
  }
  const next = book.moves.get(epd(c.fen()));
  const hint = next && yours(sans.length) ? `Hint: think about ${pieces(next)}.` : undefined;
  if (!sans.length) return { tone: 'ok', text: book.user === 'w' ? 'Coach on. Your move.' : "Coach on. Waiting for the bot's first move.", hint };
  // Repertoire name only: line names can spell out later moves.
  const name = closestRep(book.reps, sans)!.name;
  const text = yours(sans.length - 1) ? `Book move ✓ · ${name}` : `The bot stayed in book · ${name}`;
  return next ? { tone: 'ok', text, hint } : { tone: 'ok', text: `${text}. That's the end of your prepared line.` };
}

export interface Possible {
  id: string;
  name: string;
  lines: number;
}
// Names only, never moves: which of the openings for your side the game can still turn into (until move 15).
export function possibleOpenings(reps: Repertoire[], sans: string[], user: Color): Possible[] {
  if (sans.length >= REPORT_PLIES) return [];
  return stillPossible(reps, sans, user).map((x) => ({ id: x.rep.id, name: x.rep.name, lines: x.count }));
}

export interface Trap {
  name: string;
  wins: string; // "checkmate", "a knight", "4 points"
}
const WIN: Record<number, string> = { 2: 'a piece for a pawn', 3: 'a piece', 5: 'a rook', 9: 'the queen' };
// On your move: an opening for your side (a trap, a gambit, your own line) that the game still follows and that, if the
// bot falls for it, mates or wins a piece (2+ points, still up at the end of the line) within your next 4 moves. Its name only, never the move.
export function trapChance(reps: Repertoire[], sans: string[], user: Color, horizon = 8): Trap | null {
  if (sans.length >= REPORT_PLIES || sans.length % 2 !== (user === 'w' ? 0 : 1)) return null;
  const now = new Chess();
  for (const s of sans) now.move(s);
  const mine = (fen: string) => material(fen).diff * (user === 'w' ? 1 : -1);
  // Counted from before the bot's last move, so taking back what it just took (a trade) is not a win.
  const prev = new Chess();
  for (const s of sans.slice(0, -1)) prev.move(s);
  const base = mine(prev.fen());
  let best: { trap: Trap; score: number } | null = null;
  for (const { rep } of stillPossible(reps, sans, user)) {
    for (const l of rep.lines) {
      if (l.moves.length <= sans.length || !sans.every((m, i) => l.moves[i] === m)) continue;
      const c = new Chess(now.fen());
      const gain = [0]; // after each move of the line from here
      for (const m of l.moves.slice(sans.length, sans.length + horizon)) gain.push((c.move(m), c.isCheckmate() ? 100 : mine(c.fen()) - base));
      // ...and still up at the end of the line: a piece the bot wins back a few moves later is no win either.
      for (const m of l.moves.slice(sans.length + horizon)) c.move(m);
      const kept = c.isCheckmate() ? 100 : mine(c.fen()) - base;
      for (let i = 1; i < gain.length; i += 2) {
        // After your move, and after the bot's answer if the line has one: a capture it can take back is no win.
        const up = gain[i] === 100 ? 100 : Math.min(gain[i], gain[i + 1] ?? gain[i], kept);
        const score = up >= 2 ? up : 0;
        if (score && (!best || score > best.score)) best = { trap: { name: rep.name, wins: up === 100 ? 'checkmate' : WIN[up] ?? `${up} points` }, score };
        if (score) break;
      }
    }
  }
  return best?.trap ?? null;
}

// One move from chess.com's move list, read in page order. With figurine notation on, the piece is an icon carrying
// data-figurine ("N"), before the square ("f3") or after it on a promotion ("e8=" then "Q"). The text around it has spaces.
interface PlyNode {
  nodeType: number;
  textContent: string | null;
  childNodes: ArrayLike<PlyNode>;
  getAttribute?(name: string): string | null;
}
export function plySan(node: PlyNode): string {
  let s = '';
  const walk = (n: PlyNode) => {
    for (const c of Array.from(n.childNodes)) {
      const fig = c.nodeType === 1 ? c.getAttribute?.('data-figurine') : null;
      if (fig) s += fig;
      else if (c.nodeType === 3) s += (c.textContent ?? '').trim();
      else walk(c);
    }
  };
  walk(node);
  return s.split(/s+/)[0];
}

export const reviewUrl = (labUrl: string, sans: string[], result: string) =>
  `${labUrl}#snap?pgn=${encodeURIComponent(`${movetext(sans)} ${result}`.trim())}`;
