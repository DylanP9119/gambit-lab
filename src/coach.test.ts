import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coachTips } from './coach.ts';
import { openingStats, type PlayedGame } from './chesscom.ts';
import { buildRepertoire } from './repertoire.ts';

const game = (i: number, over: Partial<PlayedGame>): PlayedGame => ({
  url: `g${i}`, pgn: '', end: i, timeClass: 'blitz', color: 'w', result: 'win', how: 'win', opponent: 'x', opponentRating: 500,
  opening: 'Scotch Game', family: 'Scotch Game', ...over,
});
const rep = buildRepertoire({ id: 'scotch', name: 'Scotch Game', eco: '', color: 'w', ideas: '', lines: [{ name: 'Scotch', pgn: 'e4 e5 Nf3 Nc6 d4' }] });

test('coach: time losses, the weakest opening, a repeated missed chance, the accuracy trend', () => {
  const games = [
    ...[0, 1, 2].map((i) => game(i, { result: 'loss', how: 'timeout' })),
    game(3, { result: 'loss', how: 'resigned' }),
    ...[4, 5, 6, 7].map((i) => game(i, { opening: 'Italian Game', family: 'Italian Game' })),
  ];
  const acc = new Map(games.map((g, i) => [g.url, i < 4 ? 70 : 80]));
  const tips = coachTips({
    games,
    stats: openingStats(games),
    accuracy: (g) => acc.get(g.url),
    missed: (g) => (g.family === 'Scotch Game' ? [{ rep, line: rep.lines[0], ply: 4, san: 'd4' }] : []),
    study: () => rep,
  });
  assert.deepEqual(tips.map((t) => t.id), ['time', 'opening', 'missed', 'accuracy']);
  assert.match(tips[0].text, /^3 of your 4 losses were on time/);
  assert.match(tips[1].text, /Scotch Game as White, 0% over 4 games/);
  assert.equal(tips[1].rep?.id, 'scotch');
  assert.match(tips[3].text, /down 10\.0 from/);
});

test('coach: nothing to say about a handful of good games', () => {
  const games = [0, 1].map((i) => game(i, {}));
  assert.deepEqual(coachTips({ games, stats: openingStats(games), accuracy: () => undefined, missed: () => [], study: () => undefined }), []);
});
