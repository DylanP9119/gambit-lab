import { Chess } from 'chess.js';

export type Score = { cp: number } | { mate: number };
export interface PvLine {
  multipv: number;
  depth: number;
  score: Score; // from the side to move's point of view, as UCI reports it
  pv: string[]; // UCI moves
}

// Parses a UCI "info ... pv ..." line. Skips bound scores, currmove spam and "info string".
export function parseInfo(line: string): PvLine | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  const t = line.split(' ');
  if (t.includes('lowerbound') || t.includes('upperbound')) return null;
  const s = t.indexOf('score');
  if (s < 0) return null;
  const v = Number(t[s + 2]);
  return {
    multipv: Number(t[t.indexOf('multipv') + 1]) || 1,
    depth: Number(t[t.indexOf('depth') + 1]),
    score: t[s + 1] === 'mate' ? { mate: v } : { cp: v },
    pv: t.slice(t.indexOf('pv') + 1),
  };
}

export function forWhite(score: Score, turn: 'w' | 'b'): Score {
  if (turn === 'w') return score;
  return 'mate' in score ? { mate: -score.mate } : { cp: -score.cp };
}

export function formatScore(score: Score): string {
  if ('mate' in score) return score.mate < 0 ? `#−${-score.mate}` : `#${score.mate}`;
  const p = (score.cp / 100).toFixed(2);
  return score.cp > 0 ? `+${p}` : score.cp < 0 ? `−${p.slice(1)}` : '0.00';
}

// White's share of the eval bar, 0..100 (lichess win-chance curve).
export function whitePercent(score: Score): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.cp)) - 1);
}

export function uciToMove(uci: string) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] };
}

// "6.Be3 e5 7.Nb3" style text for an engine line.
export function pvToSan(fen: string, pv: string[], max = 8): string {
  const chess = new Chess(fen);
  let n = chess.moveNumber();
  const out: string[] = [];
  for (const uci of pv.slice(0, max)) {
    const white = chess.turn() === 'w';
    let san: string;
    try {
      san = chess.move(uciToMove(uci)).san;
    } catch {
      break;
    }
    out.push(white ? `${n}.${san}` : out.length === 0 ? `${n}…${san}` : san);
    if (!white) n++;
  }
  return out.join(' ');
}
