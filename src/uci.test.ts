import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseInfo, pvToSan, formatScore, forWhite, whitePercent } from './uci.ts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('parseInfo reads multipv, depth, score and pv', () => {
  const l = parseInfo('info depth 22 seldepth 30 multipv 2 score cp -34 nodes 9 nps 1 hashfull 3 time 5 pv e7e5 g1f3 b8c6');
  assert.deepEqual(l, { multipv: 2, depth: 22, score: { cp: -34 }, pv: ['e7e5', 'g1f3', 'b8c6'] });
  assert.deepEqual(parseInfo('info depth 9 multipv 1 score mate 3 pv d1h5')?.score, { mate: 3 });
});

test('parseInfo skips bound scores and non-pv lines', () => {
  assert.equal(parseInfo('info depth 20 multipv 1 score cp 50 lowerbound nodes 1 pv e2e4'), null);
  assert.equal(parseInfo('info depth 20 currmove e2e4 currmovenumber 1'), null);
  assert.equal(parseInfo('info string NNUE evaluation using nn.nnue'), null);
  assert.equal(parseInfo('bestmove e2e4 ponder e7e5'), null);
});

test('pvToSan numbers moves from either side', () => {
  assert.equal(pvToSan(START, ['e2e4', 'e7e5', 'g1f3']), '1.e4 e5 2.Nf3');
  const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  assert.equal(pvToSan(afterE4, ['c7c5', 'g1f3']), '1…c5 2.Nf3');
  assert.equal(pvToSan(START, ['e2e5']), ''); // illegal move stops the line
});

test('scores flip to white and format', () => {
  assert.deepEqual(forWhite({ cp: 35 }, 'b'), { cp: -35 });
  assert.equal(formatScore({ cp: 34 }), '+0.34');
  assert.equal(formatScore({ cp: -35 }), '−0.35');
  assert.equal(formatScore({ mate: -2 }), '#−2');
  assert.equal(whitePercent({ cp: 0 }), 50);
  assert.ok(whitePercent({ cp: 300 }) > 70);
});
