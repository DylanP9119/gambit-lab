// Captured pieces and the material balance, read from a FEN's piece placement (like chess.com's score by each player).
export type Kind = 'p' | 'n' | 'b' | 'r' | 'q';
const VALUE: Record<Kind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const START: Record<Kind, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const KINDS: Kind[] = ['p', 'n', 'b', 'r', 'q'];

export interface Material {
  lost: { w: Kind[]; b: Kind[] }; // pieces each side no longer has, pawns first
  diff: number; // White's points minus Black's (promotions count)
}

export function material(fen: string): Material {
  const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const ch of fen.split(' ')[0]) {
    const k = ch.toLowerCase() as Kind;
    if (k in VALUE) have[ch === k ? 'b' : 'w'][k]++;
  }
  const lost = (side: 'w' | 'b') => KINDS.flatMap((k) => Array<Kind>(Math.max(0, START[k] - have[side][k])).fill(k));
  const points = (side: 'w' | 'b') => KINDS.reduce((s, k) => s + VALUE[k] * have[side][k], 0);
  return { lost: { w: lost('w'), b: lost('b') }, diff: points('w') - points('b') };
}
