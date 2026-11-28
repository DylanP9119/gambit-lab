import { test } from 'node:test';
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
