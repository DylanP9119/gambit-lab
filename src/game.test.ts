import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { STARTERS } from './data/starters.ts';
import { buildRepertoire, type Repertoire } from './repertoire.ts';
import { parseGame, locate, rows, exitOf, verdict, closestLine, closestRep, moveAccuracy, accuracy, sideAccuracy, gameRating, missedChances, studyRep, firstSlip, type Row } from './game.ts';
import type { Score } from './uci.ts';

const reps = STARTERS.map(buildRepertoire);
const italian = reps.find((r) => r.id === 'italian-w')!;
const board = (moves: string[]) => {
  const c = new Chess();
  for (const m of moves) c.move(m);
  return c.fen().split(' ')[0];
};
const split = (s: string) => s.split(' ');

test('parseGame keeps the main line of a chess.com style PGN, or a bare move list', () => {
  const pgn = '[Event "Play vs Bot"]\n[Result "1-0"]\n\n1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:57]} 2. Nf3 (2. f4 exf4 (2... d5)) 2... Nc6 $2 3. Bc4 1-0';
  assert.deepEqual(parseGame(pgn), split('e4 e5 Nf3 Nc6 Bc4'));
  assert.deepEqual(parseGame('1. e4 e5 2. Nf3 Nc6'), split('e4 e5 Nf3 Nc6'));
  assert.throws(() => parseGame('1. e4 e5 2. Ke3'), /Illegal move "Ke3"/);
});

test('locate: on a line, a few plies past one, or nowhere', () => {
  const on = locate(reps, board(split('e4 e5 Nf3 Nc6 Bc4 Bc5 c3')));
  assert.equal(on?.rep.id, 'italian-w');
  assert.deepEqual([on?.extra, on?.moves.length], [0, 7]);

  // The design's example: 5.d4 exd4 6.Nxd4 is three plies past 4…Nf6 of the Giuoco Pianissimo line.
  const t = Date.now();
  const past = locate(reps, board(split('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 Nxd4')));
  assert.ok(Date.now() - t < 500, `locate took ${Date.now() - t} ms`);
  assert.equal(past?.rep.id, 'italian-w');
  assert.deepEqual(past?.moves, split('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 Nxd4'));
  assert.equal(past?.extra, 3);

  assert.equal(locate(reps, board(split('d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7'))), null);
});

test('exitOf: your move off the repertoire beats masters book', () => {
  const rs = rows(italian, split('e4 e5 Nf3 Nc6 Bb5 a6'));
  rs.forEach((r) => (r.masters = 5000));
  assert.deepEqual([exitOf(rs)?.row.san, exitOf(rs)?.kind], ['Bb5', 'left-rep']);
  assert.deepEqual(rs[4].repMoves, ['Bc4']);
});

test('exitOf: opponent masters move outside the repertoire is fine, an unknown move is not', () => {
  const rs: Row[] = rows(italian, split('e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3'));
  assert.deepEqual(rs[3].repMoves, ['Nc6']); // the Italian lines expect 2…Nc6; 2…d6 is the opponent's choice
  [5000, 5000, 5000, 900, 800, 700].forEach((g, i) => (rs[i].masters = g));
  assert.equal(rs[3].mine, false);
  // 4.dxe5 has masters undefined: past the masters book, so it is where White left theory.
  assert.deepEqual([exitOf(rs)?.row.san, exitOf(rs)?.kind], ['dxe5', 'left-book']);
  rs[6].masters = 300;
  assert.deepEqual([exitOf(rs)?.row.san, exitOf(rs)?.kind], ['Bxf3', 'they-left-book']);
  rs[7].masters = 200;
  assert.equal(exitOf(rs), null);
});

test('verdict uses the win-chance drop of the side that moved', () => {
  assert.equal(verdict({ cp: 50 }, { cp: -100 }, 'w'), 'Mistake');
  assert.equal(verdict({ cp: -50 }, { cp: 100 }, 'b'), 'Mistake');
  assert.equal(verdict({ cp: 30 }, { cp: 10 }, 'w'), null);
  assert.equal(verdict({ cp: 0 }, { mate: 3 }, 'b'), 'Blunder');
  assert.equal(verdict({ cp: 0 }, { cp: -60 }, 'w'), 'Inaccuracy');
});

test('closestLine and closestRep follow the longest shared start', () => {
  const game = split('e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 Nc3');
  assert.equal(closestLine(italian, game)?.id, 'italian-w-2');
  assert.equal(closestRep(reps, game)?.id, 'italian-w');
  assert.equal(closestRep(reps, split('e4 c6 d4 d5 e5'))?.id, 'caro-b');
});

test('accuracy: 100 for a move that keeps the eval, low for a blunder, averaged per side', () => {
  assert.equal(Math.round(moveAccuracy({ cp: 30 }, { cp: 30 }, 'w')), 100);
  assert.ok(moveAccuracy({ cp: 30 }, { cp: -500 }, 'w') < 20);
  assert.ok(moveAccuracy({ cp: 30 }, { cp: -500 }, 'b') > 99); // the eval went Black's way
  assert.ok(Math.abs(accuracy([100, 100])! - 100) < 1e-9);
  assert.ok(accuracy([100, 50])! < 75); // the bad move weighs more than in a plain average
  assert.equal(accuracy([]), undefined);
});

test('sideAccuracy: a move that throws the eval away costs accuracy, mate counts as won', () => {
  const sans = ['f3', 'e5', 'g4', 'Qh4#'];
  assert.ok(sideAccuracy(sans, 'b', () => ({ cp: 0 }))! > 99);
  // After g4 Black (to move) is +10: White's g4 dropped from level to lost.
  const afterG4 = (fen: string) => (fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2') ? { cp: 1000 } : { cp: 0 });
  assert.ok(sideAccuracy(sans, 'w', afterG4)! < 60);
});

test('gameRating: more accurate means higher, within 100-3200', () => {
  assert.equal(gameRating(10), 100);
  assert.equal(gameRating(99), 3200);
  assert.ok(gameRating(68.6) < gameRating(75.8));
});

test('missedChances: the game allowed a gambit or trap of yours and you played something else', () => {
  const rep = (id: string, color: 'w' | 'b', pgn: string): Repertoire => buildRepertoire({ id, name: id, eco: '', color, ideas: '', lines: [{ name: id, pgn }] });
  const evans = rep('evans', 'w', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3');
  const kings = rep('kings', 'w', 'e4 e5 f4 exf4');
  const game = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6'];
  const m = missedChances([kings, evans], game, 'w');
  assert.deepEqual(m.map((x) => [x.rep.id, x.ply, x.san]), [['evans', 6, 'b4'], ['kings', 2, 'f4']]);
  assert.deepEqual(missedChances([evans], game, 'b'), []); // not your side
  assert.deepEqual(missedChances([evans], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'], 'w'), []); // you played it
});

test('studyRep: by name (spelling aside), else the opening your games follow furthest', () => {
  const rep = (id: string, name: string, color: 'w' | 'b', pgn: string, rank?: number): Repertoire => ({ ...buildRepertoire({ id, name, eco: '', color, ideas: '', lines: [{ name, pgn }] }), rank });
  const caro = rep('caro', 'Caro-Kann Defence', 'b', 'e4 c6 d4 d5');
  const italian = rep('italian', 'Italian Game', 'w', 'e4 e5 Nf3 Nc6 Bc4 Bc5');
  const evans = rep('evans', 'Italian Game: Evans Gambit', 'w', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 16);
  const reps = [caro, italian, evans];
  assert.equal(studyRep(reps, 'Caro Kann Defense', 'b', [])?.id, 'caro');
  assert.equal(studyRep(reps, 'Italian Game', 'w', [])?.id, 'italian'); // yours before the gambit of the same name
  assert.equal(studyRep(reps, 'Italian Game', 'w', [['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4']])?.id, 'italian'); // the gambit is barely deeper
  assert.equal(studyRep(reps, 'Kings Pawn Opening', 'w', [['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']])?.id, 'italian');
  assert.equal(studyRep(reps, 'Kings Pawn Opening', 'w', [['d4', 'd5']]), undefined);
});

test('firstSlip: your first opening move Stockfish rates a mistake, with its best line', () => {
  // A fake engine: every position 0.00 with best move e2e4/e7e5, except after 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6??, mate.
  const sans = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'];
  const fens: string[] = [];
  const c = new Chess();
  for (const s of sans) (fens.push(c.fen()), c.move(s));
  const top = (fen: string) => ({ multipv: 1, depth: 12, score: (fen === fens[6] ? { mate: 1 } : { cp: 0 }) as Score, pv: [fen === fens[5] ? 'g7g6' : fen.split(' ')[1] === 'w' ? 'g1f3' : 'g8f6'] });
  const s = firstSlip(sans, 'b', top)!;
  assert.equal(s.ply, 5);
  assert.equal(s.played, 'Nf6');
  assert.equal(s.verdict, 'Blunder');
  assert.match(s.best, /^3…g6/);
  assert.equal(firstSlip(sans.slice(0, 4), 'b', top), null);
});
