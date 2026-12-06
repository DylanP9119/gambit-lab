import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { STARTERS } from './data/starters.ts';
import { GAMBITS } from './data/gambits.ts';
import { buildRepertoire, autoName, repertoireMoves, noteFor, epd, addLine, stillPossible } from './repertoire.ts';

const reps = STARTERS.map(buildRepertoire);

test('starters build: 3 repertoires, lines legal, notes attached', () => {
  assert.equal(reps.length, 3);
  for (const r of reps) {
    assert.ok(r.lines.length >= 3, r.id);
    assert.ok(Object.keys(r.notes).length >= 8, r.id);
  }
  const najdorf = reps[0];
  const c = new Chess();
  for (const m of najdorf.lines[0].moves.slice(0, 10)) c.move(m);
  assert.match(noteFor(najdorf, c.fen(), 'Be3')!, /English Attack/);
  assert.match(noteFor(najdorf, c.fen(), 'Bd3')!, /passive/);
});

test('a repertoire never has two different own moves in one position', () => {
  for (const r of reps) {
    const own = r.color;
    for (const [pos, moves] of repertoireMoves(r)) {
      if (pos.split(' ')[1] === own) assert.equal(moves.size, 1, `${r.id} ${pos}: ${[...moves]}`);
    }
  }
});

test('the Blackburne Shilling note is true: that line ends in mate', () => {
  const c = new Chess();
  for (const m of 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#'.split(' ')) c.move(m);
  assert.ok(c.isCheckmate());
});

test('transposed positions share notes (4.d3 Bc5 line reuses Pianissimo notes)', () => {
  const italian = reps[1];
  const c = new Chess();
  for (const m of 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O O-O Re1 a6'.split(' ')) c.move(m);
  assert.match(noteFor(italian, c.fen(), 'a4')!, /stops …b5/);
  assert.equal(epd(c.fen()).split(' ').length, 4);
});

test('autoName names a line where it leaves the others', () => {
  const lines = reps[0].lines;
  const moves = [...lines[0].moves.slice(0, 11), 'Ng4', 'Bg5', 'h6'];
  assert.equal(autoName(moves, lines.slice(0, 2)), '6…Ng4 7.Bg5 h6');
  assert.equal(autoName(['e4'], []), '1.e4');
});

test('addLine: adds, extends, refuses duplicates and clashing own moves', () => {
  const caro = reps[2];
  const n = caro.lines.length;
  const s = (t: string) => t.split(' ');

  const dup = addLine(caro, s('e4 c6 d4 d5 e5'));
  assert.equal(dup.ok, false);
  assert.match(dup.message, /Already/);

  const clash = addLine(caro, s('e4 c6 d4 d5 e5 c5'));
  assert.equal(clash.ok, false);
  assert.match(clash.message, /at 3…c5 it plays 3…Bf5/);

  const added = addLine(caro, s('e4 c6 d4 d5 e5 Bf5 h4 h5'));
  assert.ok(added.ok);
  assert.equal(added.rep.lines.length, n + 1);
  assert.equal(added.rep.lines.at(-1)!.name, '3…Bf5 4.h4 h5');

  const twoKnights = caro.lines.find((l) => l.name.startsWith('Two Knights'))!;
  const ext = addLine(caro, [...twoKnights.moves, 'd4', 'Nf6']);
  assert.ok(ext.ok);
  assert.equal(ext.rep.lines.length, n);
  const kept = ext.rep.lines.find((l) => l.id === twoKnights.id)!;
  assert.equal(kept.moves.length, twoKnights.moves.length + 2);
  assert.equal(kept.name, twoKnights.name);

  assert.equal(addLine(caro, []).ok, false);
});

test('stillPossible: openings for your side that the moves so far still fit', () => {
  const reps = [...STARTERS.map(buildRepertoire), ...GAMBITS.map(buildRepertoire)];
  const names = (sans: string[], side: 'w' | 'b') => stillPossible(reps, sans, side).map((x) => x.rep.name);
  const afterE4 = names(['e4'], 'b');
  assert.equal(afterE4[0], 'Caro-Kann Defence'); // your own first
  assert.ok(afterE4.some((n) => n.startsWith('Scandinavian')));
  assert.ok(!afterE4.some((n) => n.startsWith('Benko'))); // a 1.d4 gambit
  assert.ok(names(['e4', 'e5', 'd4', 'exd4'], 'w').includes('Danish Gambit'));
  assert.ok(!names(['e4', 'c5'], 'w').includes('Danish Gambit'));
  const x = stillPossible(reps, ['e4', 'c6'], 'b')[0];
  assert.deepEqual(x.line.moves.slice(0, 2), ['e4', 'c6']);
});
