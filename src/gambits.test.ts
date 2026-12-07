import { test } from 'node:test';
import { Chess } from 'chess.js';
import assert from 'node:assert/strict';
import { GAMBITS } from './data/gambits.ts';
import { buildRepertoire } from './repertoire.ts';

test('every gambit builds, ranked by master games', () => {
  assert.ok(GAMBITS.length > 500, `${GAMBITS.length} gambits`);
  GAMBITS.forEach((g, i) => {
    assert.equal(g.rank, i + 1);
    if (i) assert.ok(g.games! <= GAMBITS[i - 1].games!, `${g.name} out of order`);
    assert.ok(buildRepertoire(g).lines.length > 0, g.name);
  });
  assert.equal(new Set(GAMBITS.map((g) => g.id)).size, GAMBITS.length, 'ids are unique');
});

test('the gambit is played by the right side', () => {
  const side = (name: string) => GAMBITS.find((g) => g.name === name)?.color;
  assert.equal(side("King's Gambit"), 'w');
  assert.equal(side('Italian Game: Evans Gambit'), 'w');
  assert.equal(side('Sicilian Defense: Smith-Morra Gambit'), 'w');
  assert.equal(side("Queen's Gambit Declined: Albin Countergambit"), 'b');
  assert.equal(side('Indian Defense: Budapest Gambit'), 'b');
  assert.equal(side('Benko Gambit'), 'b');
});

test('gambit lines reach the middlegame, and every gambit says what it gives and why', () => {
  for (const g of GAMBITS) {
    assert.ok(g.ideas.length > 0, `${g.name} has no ideas`);
    for (const l of g.lines) {
      const c = new Chess();
      for (const s of l.pgn.split(' ')) c.move(s);
      // Near move 12: the line stops early if the game ends (a repetition), then drops the opponent's last move.
      assert.ok(c.history().length >= 20, `${l.name} stops at ply ${c.history().length}`);
    }
  }
  assert.match(GAMBITS.find((g) => g.id === 'gambit-irish-gambit')!.ideas, /knight for a pawn/);
});
