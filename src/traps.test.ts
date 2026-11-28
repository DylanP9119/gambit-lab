import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { TRAPS } from './data/traps.ts';
import { buildRepertoire } from './repertoire.ts';

test('every trap line is legal, ends on your move, and the mates are mate', () => {
  for (const def of TRAPS) {
    for (const line of buildRepertoire(def).lines) {
      const c = new Chess();
      for (const san of line.moves) c.move(san);
      assert.notEqual(c.turn(), def.color, `${def.name}: ${line.name} should end on your move`);
      if (line.moves.at(-1)!.endsWith('#')) assert.ok(c.isCheckmate(), `${def.name}: ${line.name} is not mate`);
    }
  }
  assert.equal(new Set(TRAPS.map((t) => t.id)).size, TRAPS.length, 'ids are unique');
});
