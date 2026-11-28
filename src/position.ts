import { Chess, validateFen } from 'chess.js';

// Full FEN from an edited board. Castling rights are granted wherever king and rook still sit at home.
// shortcut: no en-passant square and move 1; add fields to the editor if that ever matters.
export function editorFen(board: string, turn: 'w' | 'b'): string {
  const rows = board.split('/');
  const at = (sq: string) => {
    let f = 0;
    for (const ch of rows[8 - Number(sq[1])]) {
      if (/\d/.test(ch)) f += Number(ch);
      else if (f++ === sq.charCodeAt(0) - 97) return ch;
    }
    return '';
  };
  let castling = '';
  if (at('e1') === 'K') castling += (at('h1') === 'R' ? 'K' : '') + (at('a1') === 'R' ? 'Q' : '');
  if (at('e8') === 'k') castling += (at('h8') === 'r' ? 'k' : '') + (at('a8') === 'r' ? 'q' : '');
  return `${board} ${turn} ${castling || '-'} - 0 1`;
}

// Why the engine must not see this FEN, or null if it's fine. Stockfish can crash on illegal positions.
export function positionError(fen: string): string | null {
  const v = validateFen(fen);
  if (!v.ok) return v.error ?? 'Invalid FEN';
  const f = fen.split(' ');
  // Stockfish 19 refuses material no game can reach, then stops answering. Extra pieces must come from promoted pawns.
  for (const [side, up] of [['White', true], ['Black', false]] as const) {
    const n = (p: string) => [...f[0]].filter((ch) => ch === (up ? p.toUpperCase() : p)).length;
    const promoted = Math.max(0, n('q') - 1) + Math.max(0, n('r') - 2) + Math.max(0, n('b') - 2) + Math.max(0, n('n') - 2);
    if (promoted > 8 - n('p')) return `Too many pieces for ${side}: extra pieces need missing pawns`;
  }
  const other = [f[0], f[1] === 'w' ? 'b' : 'w', f[2], '-', '0', '1'].join(' ');
  if (new Chess(other).inCheck()) return 'The side not to move is in check';
  return null;
}
