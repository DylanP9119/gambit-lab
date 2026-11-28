import { openDB } from 'idb';
import { useEffect, useRef, useState } from 'react';
import { STARTERS } from './data/starters.ts';
import { buildRepertoire, type Repertoire } from './repertoire.ts';
import { bumpStreak, review, quality, type Card, type Streak } from './srs.ts';
import type { Template } from './vision.ts';

export interface Stats {
  repId: string;
  right: number;
  wrong: number;
}

export interface Data {
  repertoires: Repertoire[];
  cards: Record<string, Card>;
  stats: Record<string, Stats>;
  streak?: Streak;
  repId: string; // selected repertoire
}

const TRAPS_VERSION = 2; // bump after editing src/data/traps.ts
const GAMBITS_VERSION = 2; // 2: lines carried on along the masters' moves

const db = openDB('gambit-lab', 1, {
  upgrade(d) {
    d.createObjectStore('repertoires', { keyPath: 'id' });
    d.createObjectStore('cards', { keyPath: 'lineId' });
    d.createObjectStore('stats', { keyPath: 'repId' });
    d.createObjectStore('meta');
  },
});

async function load(): Promise<Data> {
  const d = await db;
  // shortcut: starters are copied in once; later edits to starters.ts don't reach existing users.
  if (!(await d.get('meta', 'seeded'))) {
    for (const def of STARTERS) await d.put('repertoires', buildRepertoire(def));
    await d.put('meta', true, 'seeded');
  }
  // The gambit list (src/data/gambits.ts) is (re)written when GAMBITS_VERSION goes up, loaded only for that.
  // shortcut: this overwrites your own edits to a gambit's lines; keep edited lines in your own repertoire.
  if (((await d.get('meta', 'seededGambits')) ?? 0) < GAMBITS_VERSION) {
    const { GAMBITS } = await import('./data/gambits.ts');
    const tx = d.transaction('repertoires', 'readwrite');
    await Promise.all([...GAMBITS.map((def) => tx.store.put(buildRepertoire(def))), tx.done]);
    await d.put('meta', GAMBITS_VERSION, 'seededGambits');
  }
  if (((await d.get('meta', 'seededTraps')) ?? 0) < TRAPS_VERSION) {
    const { TRAPS } = await import('./data/traps.ts');
    const tx = d.transaction('repertoires', 'readwrite');
    await Promise.all([...TRAPS.map((def) => tx.store.put(buildRepertoire(def))), tx.done]);
    await d.put('meta', TRAPS_VERSION, 'seededTraps');
  }
  // Your own repertoires first, then the trap folder, then the gambits, most played first.
  const order = (r: Repertoire) => r.rank ?? (r.folder ? 0.5 : 0);
  const repertoires: Repertoire[] = (await d.getAll('repertoires')).sort((a: Repertoire, b: Repertoire) => order(a) - order(b));
  const cards = Object.fromEntries((await d.getAll('cards')).map((c: Card) => [c.lineId, c]));
  const stats = Object.fromEntries((await d.getAll('stats')).map((s: Stats) => [s.repId, s]));
  const repId: string = (await d.get('meta', 'repId')) ?? repertoires[0]?.id ?? '';
  return { repertoires, cards, stats, streak: await d.get('meta', 'streak'), repId };
}

// App data held in React state and written through to IndexedDB.
export function useData() {
  const [data, setData] = useState<Data | null>(null);
  const ref = useRef<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load()
      .then((d) => setData((ref.current = d)))
      .catch((e) => setError(`Couldn't open local storage: ${e.message}`));
  }, []);

  const write = (next: Data, op: (d: Awaited<typeof db>) => Promise<unknown>) => {
    setData((ref.current = next));
    db.then(op).catch((e) => setError(`Couldn't save: ${e.message}`));
  };

  const actions = {
    selectRep(repId: string) {
      write({ ...ref.current!, repId }, (d) => d.put('meta', repId, 'repId'));
    },
    saveRep(rep: Repertoire) {
      const d0 = ref.current!;
      const exists = d0.repertoires.some((r) => r.id === rep.id);
      const repertoires = exists ? d0.repertoires.map((r) => (r.id === rep.id ? rep : r)) : [...d0.repertoires, rep];
      write({ ...d0, repertoires }, (d) => d.put('repertoires', rep));
    },
    deleteRep(id: string) {
      const d0 = ref.current!;
      const repertoires = d0.repertoires.filter((r) => r.id !== id);
      const repId = d0.repId === id ? (repertoires[0]?.id ?? '') : d0.repId;
      write({ ...d0, repertoires, repId }, async (d) => {
        await d.delete('repertoires', id);
        await d.delete('stats', id);
        await d.put('meta', repId, 'repId');
      });
    },
    // One user move in a drill: right or wrong.
    tally(repId: string, right: boolean) {
      const d0 = ref.current!;
      const s = d0.stats[repId] ?? { repId, right: 0, wrong: 0 };
      const next = { ...s, right: s.right + (right ? 1 : 0), wrong: s.wrong + (right ? 0 : 1) };
      write({ ...d0, stats: { ...d0.stats, [repId]: next } }, (d) => d.put('stats', next));
    },
    // A finished line: schedule it and extend the streak.
    finishLine(lineId: string, mistakes: number) {
      const d0 = ref.current!;
      const now = new Date();
      const card = review(d0.cards[lineId], lineId, quality(mistakes), now.getTime());
      const streak = bumpStreak(d0.streak, now);
      write({ ...d0, cards: { ...d0.cards, [lineId]: card }, streak }, async (d) => {
        await d.put('cards', card);
        await d.put('meta', streak, 'streak');
      });
    },
  };

  return { data, error, actions };
}

export type Actions = ReturnType<typeof useData>['actions'];

// Piece templates learned from squares the user corrected in Snap & Check: their own piece set.
const LEARNED_PER_TYPE = 6;

export async function loadTemplates(): Promise<Template[]> {
  return (await (await db).get('meta', 'pieceTemplates')) ?? [];
}

export async function learnTemplates(add: Template[]): Promise<void> {
  const all = [...(await loadTemplates()), ...add];
  const kept = all.filter((t, i) => all.slice(i + 1).filter((u) => u.type === t.type).length < LEARNED_PER_TYPE);
  await (await db).put('meta', kept, 'pieceTemplates');
}
