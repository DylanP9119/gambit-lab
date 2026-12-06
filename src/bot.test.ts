import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickBookMove, pickEngineMove } from './bot.ts';

const mv = (san: string, n: number) => ({ uci: '', san, white: n, draws: 0, black: 0 });
const line = (move: string, cp: number) => ({ multipv: 1, depth: 8, score: { cp }, pv: [move] });

test('book moves follow how often masters played them, and stop when the position is rare', () => {
  const moves = [mv('e5', 75), mv('c5', 25)];
  assert.equal(pickBookMove(moves, () => 0.5), 'e5');
  assert.equal(pickBookMove(moves, () => 0.8), 'c5');
  assert.equal(pickBookMove([mv('a6', 5)], () => 0), null);
});

test('engine moves: usually the best, sometimes a close second, almost never a blunder', () => {
  const lines = [line('e2e4', 30), line('d2d4', 20), line('g2g4', -400)];
  const counts: Record<string, number> = {};
  for (let i = 0; i < 1000; i++) {
    const m = pickEngineMove(lines, () => i / 1000);
    counts[m] = (counts[m] ?? 0) + 1;
  }
  assert.ok(counts.e2e4 > counts.d2d4 && counts.d2d4 > 300);
  assert.ok((counts.g2g4 ?? 0) < 10);
});
