import { test } from 'node:test';
import assert from 'node:assert/strict';
import { material } from './material.ts';

test('material: captured pieces per side and the point balance', () => {
  assert.deepEqual(material('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), { lost: { w: [], b: [] }, diff: 0 });
  // White took a knight, Black took a pawn.
  const m = material('r1bqkbnr/pppppppp/8/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3');
  assert.deepEqual(m.lost, { w: ['p'], b: ['n'] });
  assert.equal(m.diff, 2);
  // A promoted second queen: nothing extra shown as lost for queens, but the points count.
  assert.equal(material('4k3/8/8/8/8/8/8/QQ2K3').diff, 18 - 0);
  assert.equal(material('4k3/8/8/8/8/8/8/QQ2K3').lost.w.filter((k) => k === 'q').length, 0);
});
