import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editorFen, positionError } from './position.ts';

test('editorFen grants castling only where king and rook are home', () => {
  assert.equal(editorFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR', 'w'), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  assert.equal(editorFen('r3k3/8/8/8/8/8/8/4K2R', 'b'), 'r3k3/8/8/8/8/8/8/4K2R b Kq - 0 1');
  assert.equal(editorFen('4k3/8/8/8/8/8/8/R3K1R1', 'w'), '4k3/8/8/8/8/8/8/R3K1R1 w Q - 0 1');
  assert.equal(editorFen('8/8/8/8/8/8/8/K6k', 'w'), '8/8/8/8/8/8/8/K6k w - - 0 1');
});

test('positionError rejects positions the engine must not see', () => {
  assert.equal(positionError('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), null);
  assert.ok(positionError('8/8/8/8/8/8/8/K7 w - - 0 1')); // no black king
  assert.ok(positionError('k7/8/8/8/8/8/8/R6K w - - 0 1')); // black in check, white to move
  assert.equal(positionError('k7/8/8/8/8/8/8/R6K b - - 0 1'), null);
  assert.ok(positionError('not a fen'));
  // Stockfish 19 refuses these and never answers: three knights with all eight pawns, and a misread board.
  assert.match(positionError('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKNNR w - - 0 1') ?? '', /White/);
  assert.ok(positionError('rn1nkbbr/pp3ppp/4p3/2ppPb2/3P4/5N2/PPP1BPPP/RNNRK2R w Kk - 0 1'));
  assert.equal(positionError('4k3/8/8/8/8/8/8/QQQQK3 w - - 0 1'), null); // promoted queens without pawns are fine
});
