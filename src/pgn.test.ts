import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { parsePgn, moveLabel, movetext, noteKey } from './pgn.ts';

const lines = (pgn: string) => parsePgn(pgn).lines;

test('main line with comments, NAGs and headers', () => {
  const pgn = '[Event "x"]\n[Site "y"]\n\n1. e4 {best by test} c5 $1 2. Nf3! d6 ; eol comment\n3. d4 *';
  assert.deepEqual(lines(pgn), [['e4', 'c5', 'Nf3', 'd6', 'd4']]);
});

test('variations branch from before the move they replace, nested too', () => {
  const pgn = '1.e4 e5 (1...c5 2.Nf3 (2.c3 d5) d6) 2.Nf3 Nc6 3.Bc4 (3.Bb5 a6) 3...Bc5 *';
  assert.deepEqual(lines(pgn), [
    ['e4', 'c5', 'c3', 'd5'],
    ['e4', 'c5', 'Nf3', 'd6'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'],
  ]);
});

test('multiple games, 0-0 castling, prefixes and duplicates dropped, SAN normalized', () => {
  const pgn = '1.e4 e5 2.Nf3 Nc6 1-0\n\n1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.0-0 0-1\n1.e4 e5 2.Nf3 Nbc6 *';
  assert.deepEqual(lines(pgn), [['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O']]);
});

test('comments become notes keyed by position; ? variations are notes, not lines', () => {
  const { lines: ls, notes } = parsePgn('1.e4 {centre} e5 2.Nf3 Nc6 3.Bc4 Nd4 4.Nxd4 {take it} (4.Nxe5? {greedy} Qg5) (4.c3!? d5) exd4 *');
  assert.deepEqual(ls, [
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'c3', 'd5'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxd4', 'exd4'],
  ]);
  const start = new Chess().fen();
  assert.equal(notes[noteKey(start, 'e4')], 'centre');
  const before4 = new Chess();
  for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4']) before4.move(m);
  assert.equal(notes[noteKey(before4.fen(), 'Nxd4')], 'take it');
  assert.equal(notes[noteKey(before4.fen(), 'Nxe5')], 'greedy');
});

test('illegal moves and bad brackets throw', () => {
  assert.throws(() => parsePgn('1.e4 e5 2.Ke3'), /Illegal move "Ke3" at 2\.Ke3/);
  assert.throws(() => parsePgn('1.e4 (1.d4'), /Unbalanced/);
  assert.throws(() => parsePgn('1.e4 )'), /Unbalanced/);
});

test('labels', () => {
  assert.equal(moveLabel(10, 'Be3'), '6.Be3');
  assert.equal(moveLabel(11, 'e5'), '6…e5');
  assert.equal(movetext(['e4', 'c5', 'Nf3']), '1.e4 c5 2.Nf3');
  assert.equal(movetext(['e4', 'c5', 'Nf3', 'd6'], 1), '1…c5 2.Nf3 d6');
});
