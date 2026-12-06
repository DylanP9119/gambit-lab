import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gamboSays } from './gambo.ts';

test('Gambo has a line for every event and never repeats the last one', () => {
  for (const ev of ['start', 'book', 'sac', 'miss', 'perfect', 'trap', 'done', 'free', 'win', 'lose', 'draw'] as const) {
    const first = gamboSays(ev, undefined, () => 0);
    assert.ok(first.length > 0);
    for (let i = 0; i < 20; i++) assert.notEqual(gamboSays(ev, first, () => i / 20), first);
  }
});
