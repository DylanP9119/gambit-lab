import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsWork, openingFamily, openingName, openingStats, toPlayed } from './chesscom.ts';
import { grade } from './game.ts';

test('opening names come from the ECO url, without the moves', () => {
  assert.equal(openingName('https://www.chess.com/openings/Sicilian-Defense-Open-2...Nc6-3.d4'), 'Sicilian Defense Open');
  assert.equal(openingName('https://www.chess.com/openings/Indian-Game-East-Indian-Przepiorka-Variation...5.b3-d6-6.Bb2-e5'), 'Indian Game East Indian Przepiorka Variation');
  assert.equal(openingName('https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.d3'), 'Italian Game Two Knights Defense');
  assert.equal(openingName(undefined), 'Unknown opening');
  assert.equal(openingFamily('Sicilian Defense Open'), 'Sicilian Defense');
  assert.equal(openingFamily('Queens Pawn Opening Accelerated London System'), 'Queens Pawn Opening');
  assert.equal(openingFamily('Caro Kann Defense Advance Variation'), 'Caro Kann Defense');
});

const side = (username: string, result: string) => ({ username, rating: 1500, result });
const game = (white: string, wr: string, black: string, br: string, eco: string) =>
  toPlayed({ url: Math.random() + '', pgn: '1. e4', end_time: 0, time_class: 'blitz', rules: 'chess', eco, white: side(white, wr), black: side(black, br) }, 'Me')!;

test('your side, result and score per opening', () => {
  const sic = 'https://www.chess.com/openings/Sicilian-Defense-Open';
  const gs = [
    game('me', 'win', 'x', 'resigned', sic),
    game('me', 'checkmated', 'x', 'win', sic),
    game('me', 'agreed', 'x', 'agreed', sic),
    game('me', 'timeout', 'x', 'win', sic),
    game('x', 'resigned', 'ME', 'win', sic),
  ];
  assert.deepEqual(gs.map((g) => [g.color, g.result]), [['w', 'win'], ['w', 'loss'], ['w', 'draw'], ['w', 'loss'], ['b', 'win']]);
  const [w, b] = openingStats(gs);
  assert.deepEqual([w.family, w.color, w.games, w.win, w.draw, w.loss, w.score], ['Sicilian Defense', 'w', 4, 1, 1, 2, 38]);
  assert.ok(needsWork(w));
  assert.deepEqual([b.color, b.games, b.score], ['b', 1, 100]);
  assert.ok(!needsWork(b));
  assert.equal(toPlayed({ ...{ url: '', pgn: '1. e4', end_time: 0, time_class: 'blitz', eco: '' }, rules: 'chess960', white: side('me', 'win'), black: side('x', 'resigned') }, 'me'), null);
});

test('move grades', () => {
  const g = (o: Partial<Parameters<typeof grade>[0]>) => grade({ before: { cp: 0 }, after: { cp: 0 }, mover: 'w', best: false, sacrifice: false, ...o });
  assert.equal(g({ after: { cp: -300 } }), 'Blunder');
  assert.equal(g({ best: true }), 'Best');
  assert.equal(g({ best: true, second: { cp: -250 } }), 'Great');
  assert.equal(g({ best: true, sacrifice: true }), 'Brilliant');
  assert.equal(g({ before: { cp: 900 }, after: { cp: 900 }, best: true, sacrifice: true }), 'Best'); // already winning: no brilliancy
  assert.equal(g({ after: { cp: -5 } }), 'Excellent');
  assert.equal(g({ after: { cp: -40 } }), 'Good');
  assert.equal(g({ mover: 'b', before: { cp: 0 }, after: { cp: 40 } }), 'Good');
});
