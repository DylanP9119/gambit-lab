import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const show = (m: Move) => (m.color === 'b' ? `…${m.san}` : m.san);

// Captures the side to move can make that win material on a simple count (no exchanges beyond one recapture).
function winningCaptures(c: Chess): { move: Move; gain: number }[] {
  const victimSide = other(c.turn());
  return c
    .moves({ verbose: true })
    .filter((m) => m.captured)
    .map((m) => {
      const defended = c.attackers(m.to, victimSide).length > 0;
      return { move: m, gain: VALUE[m.captured!] - (defended ? VALUE[m.piece] : 0) };
    })
    .filter((x) => x.gain > 0);
}

// The best material grab this move hands the opponent that they didn't have before (a hung piece or a sacrifice).
export function hangs(fenBefore: string, san: string): { move: Move; gain: number } | undefined {
  const after = new Chess(fenBefore);
  const move = after.move(san);
  const flipped = new Chess(fenBefore);
  let before = new Set<Square>();
  try {
    if (flipped.setTurn(other(move.color))) before = new Set(winningCaptures(flipped).map((x) => x.move.to));
  } catch {
    // The mover was in check, so chess.js won't pass the turn: count every grab after the move as new.
  }
  return winningCaptures(after)
    .filter((x) => !before.has(x.move.to) || x.move.to === move.to)
    .filter((x) => !(x.move.to === move.to && move.captured && x.gain <= VALUE[move.captured]))
    .sort((a, b) => b.gain - a.gain || VALUE[a.move.piece] - VALUE[b.move.piece])[0];
}

// Plain facts about a move, from simple heuristics. Opening theory never comes from here.
// shortcut: one-move lookahead (no pins, no recapture chains); upgrade to engine PVs if this misleads.
export function explainMove(fenBefore: string, san: string): string[] {
  const after = new Chess(fenBefore);
  const move = after.move(san);
  const me = move.color;
  const facts: string[] = [];

  // Hangs a piece: a winning capture that didn't exist before the move.
  const hang = hangs(fenBefore, san);
  if (hang) facts.push(`Leaves the ${NAME[hang.move.captured!]} on ${hang.move.to} loose: ${show(hang.move)} wins material.`);

  // Gives up castling rights.
  const rb = new Chess(fenBefore).getCastlingRights(me);
  const ra = after.getCastlingRights(me);
  const castled = move.flags.includes('k') || move.flags.includes('q');
  if (!castled && (rb.k || rb.q) && (ra.k !== rb.k || ra.q !== rb.q)) {
    facts.push(
      move.piece === 'k'
        ? 'Moves the king, so you can no longer castle.'
        : `Moves the rook, giving up castling on the ${rb.k && !ra.k ? 'king' : 'queen'}side.`,
    );
  }

  // Blocks an unmoved d- or e-pawn.
  const homeRank = me === 'w' ? '2' : '7';
  const frontRank = me === 'w' ? '3' : '6';
  const file = move.to[0];
  if (move.piece !== 'p' && (file === 'd' || file === 'e') && move.to[1] === frontRank) {
    const p = after.get(`${file}${homeRank}` as Square);
    if (p?.type === 'p' && p.color === me) facts.push(`Blocks your ${file}-pawn on ${file}${homeRank}.`);
  }

  // Allows a knight or pawn fork.
  for (const m of after.moves({ verbose: true })) {
    if (m.piece !== 'n' && m.piece !== 'p') continue;
    const next = new Chess(after.fen());
    next.move(m.san);
    const targets = next
      .board()
      .flat()
      .filter((sq) => sq && sq.color === me && VALUE[sq.type] >= 3)
      .filter((sq) => next.attackers(sq!.square, other(me)).includes(m.to as Square))
      .filter((sq) => sq!.type === 'k' || VALUE[sq!.type] > VALUE[m.piece] || next.attackers(sq!.square, me).length === 0);
    if (targets.length >= 2) {
      const names = targets.map((t) => NAME[t!.type]).sort((a, b) => (a === 'king' ? -1 : b === 'king' ? 1 : 0));
      facts.push(`Allows ${show(m)}, forking your ${names.slice(0, 2).join(' and ')}.`);
      break;
    }
  }

  return facts;
}
