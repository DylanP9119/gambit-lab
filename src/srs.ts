import type { Line } from './repertoire.ts';

export interface Card {
  lineId: string;
  ef: number; // SM-2 ease factor
  interval: number; // days
  reps: number;
  due: number; // ms timestamp
}

export interface Streak {
  last: string; // YYYY-MM-DD of the last day with a finished line
  count: number;
}

const DAY = 86_400_000;

// A drilled line's SM-2 quality from the number of wrong moves.
export const quality = (mistakes: number) => (mistakes === 0 ? 5 : mistakes === 1 ? 3 : 1);

// SM-2. A failed line (q < 3) is due again right away, so it comes back in the same session.
export function review(card: Card | undefined, lineId: string, q: number, now: number): Card {
  let { ef = 2.5, interval = 0, reps = 0 } = card ?? {};
  ef = Math.max(1.3, ef + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (q < 3) {
    reps = 0;
    interval = 0;
  } else {
    reps += 1;
    interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(interval * ef);
  }
  return { lineId, ef, interval, reps, due: now + interval * DAY };
}

// Next line to drill: new and overdue lines first (new ones in repertoire order), else the soonest due.
export function pickNext(lines: Line[], cards: Record<string, Card>, now: number, skip?: string) {
  const pool = lines.length > 1 ? lines.filter((l) => l.id !== skip) : lines;
  const sorted = [...pool].sort((a, b) => (cards[a.id]?.due ?? 0) - (cards[b.id]?.due ?? 0));
  const line = sorted[0];
  return line ? { line, due: (cards[line.id]?.due ?? 0) <= now } : null;
}

export const dueCount = (lines: Line[], cards: Record<string, Card>, now: number) =>
  lines.filter((l) => (cards[l.id]?.due ?? 0) <= now).length;

export function dayString(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const yesterday = (today: Date) => dayString(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));

export function bumpStreak(s: Streak | undefined, today: Date): Streak {
  const t = dayString(today);
  if (s?.last === t) return s;
  return { last: t, count: s?.last === yesterday(today) ? s.count + 1 : 1 };
}

export function currentStreak(s: Streak | undefined, today: Date): number {
  return s && (s.last === dayString(today) || s.last === yesterday(today)) ? s.count : 0;
}
