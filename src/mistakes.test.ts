import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { explainMove, hangs } from './mistakes.ts';

const fenAfter = (moves: string) => {
  const c = new Chess();
  for (const m of moves.split(' ').filter(Boolean)) c.move(m);
  return c.fen();
};

test('hanging piece is reported with the capture', () => {
  assert.deepEqual(explainMove(fenAfter('e4 e5'), 'Ba6'), ['Leaves the bishop on a6 loose: …bxa6 wins material.']);
});

test('a pawn that was already loose is not blamed on this move', () => {
  assert.deepEqual(explainMove(fenAfter('e4 d5'), 'Nf3'), []);
});

test('a fair trade is not called hanging', () => {
  assert.deepEqual(explainMove(fenAfter('e4 e5 Nf3 Nc6 d4 exd4'), 'Nxd4'), []);
});

test('king move loses castling rights', () => {
  assert.deepEqual(explainMove(fenAfter('e4 e5'), 'Ke2'), ['Moves the king, so you can no longer castle.']);
});

test('bishop in front of the unmoved d-pawn', () => {
  assert.deepEqual(explainMove(fenAfter('e4 e5 Nf3 Nc6'), 'Bd3'), ['Blocks your d-pawn on d2.']);
});

test('knight fork on king and rook', () => {
  assert.deepEqual(explainMove('4k3/8/8/3n4/8/8/R7/4K3 w - - 0 1', 'Ke2'), ['Allows …Nc3+, forking your king and rook.']);
});

test('a normal book move says nothing', () => {
  assert.deepEqual(explainMove(fenAfter('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'), 'Be3'), []);
});

test('a move out of check can still be checked for hung pieces', () => {
  // 1.e4 f5 2.Qh5+ g6: Black answers the check, and the queen then takes on g6.
  assert.doesNotThrow(() => hangs('rnbqkbnr/ppppp1pp/8/5p1Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2', 'g6'));
});
