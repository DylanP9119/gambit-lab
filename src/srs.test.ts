import { test } from 'node:test';
import assert from 'node:assert/strict';
import { review, quality, pickNext, bumpStreak, currentStreak, dueCount } from './srs.ts';

const DAY = 86_400_000;
const lines = ['a', 'b', 'c'].map((id) => ({ id, name: id, moves: [] }));

test('SM-2 intervals grow 1, 6, then by ease; a failure resets', () => {
  let c = review(undefined, 'a', 5, 0);
  assert.equal(c.interval, 1);
  c = review(c, 'a', 5, 0);
  assert.equal(c.interval, 6);
  c = review(c, 'a', 5, 0);
  assert.equal(c.interval, Math.round(6 * c.ef));
  assert.ok(c.ef > 2.5);
  const failed = review(c, 'a', quality(3), 1000);
  assert.equal(failed.reps, 0);
  assert.equal(failed.due, 1000);
  assert.ok(failed.ef < c.ef);
  assert.ok(review(undefined, 'a', 1, 0).ef >= 1.3);
});

test('quality from mistakes', () => {
  assert.deepEqual([0, 1, 2, 5].map(quality), [5, 3, 1, 1]);
});

test('pickNext: new lines first in order, then overdue, else soonest', () => {
  assert.equal(pickNext(lines, {}, 0)!.line.id, 'a');
  const cards = { a: review(undefined, 'a', 5, 0), b: review(undefined, 'b', 5, 0) };
  assert.equal(pickNext(lines, cards, 0)!.line.id, 'c');
  const all = { ...cards, c: { ...review(undefined, 'c', 5, 0), due: 3 * DAY } };
  const next = pickNext(lines, all, 0)!;
  assert.equal(next.due, false);
  assert.equal(next.line.id, 'a');
  assert.equal(pickNext(lines, all, 2 * DAY)!.due, true);
  assert.equal(pickNext(lines, {}, 0, 'a')!.line.id, 'b'); // skip the line just played
  assert.equal(dueCount(lines, all, 2 * DAY), 2);
});

test('streak counts consecutive days and survives until the day after', () => {
  const d = (n: number) => new Date(2026, 11, n, 20);
  let s = bumpStreak(undefined, d(1));
  s = bumpStreak(s, d(1));
  assert.equal(s.count, 1);
  s = bumpStreak(s, d(2));
  assert.equal(s.count, 2);
  assert.equal(currentStreak(s, d(3)), 2);
  assert.equal(currentStreak(s, d(4)), 0);
  assert.equal(bumpStreak(s, d(5)).count, 1);
  assert.equal(bumpStreak({ last: '2026-11-30', count: 4 }, d(1)).count, 5); // across a month boundary
});
