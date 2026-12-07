// Finishes the gambit lines in src/data/gambits.ts. Masters rarely play the offbeat gambits, so many lines stopped
// right after the sacrifice. This carries every line on with Stockfish (both sides' best move) to move 12, adds the
// opponent's best replies to the gambit as lines of their own, and writes each gambit's ideas: the note in
// src/data/gambit-notes.ts if there is one, then the engine facts (what you give up, Stockfish's verdict at move 12).
// Run: node scripts/extend-gambits.ts <path to stockfish> <cache.json> [shard i/n | gambit id]
// Hours of engine time, so .github/workflows/gambits.yml runs it on GitHub in parallel shards (each does every n-th
// gambit into its own cache), then once more over the merged cache, which only writes the file. The cache makes it resumable.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Chess } from 'chess.js';
import { GAMBITS } from '../src/data/gambits.ts';
import { NOTES } from '../src/data/gambit-notes.ts';
import { material, type Kind } from '../src/material.ts';
import { forWhite, parseInfo, type PvLine } from '../src/uci.ts';

const [bin, cacheFile, arg] = process.argv.slice(2);
const shard = arg?.match(/^(\d+)\/(\d+)$/)?.slice(1).map(Number); // [i, n]: this run's share, cache only
const only = shard ? undefined : arg; // a gambit id: try it, print it, write nothing
if (!bin || !cacheFile) throw new Error('usage: node scripts/extend-gambits.ts <stockfish> <cache.json>');
const PLIES = 24; // to move 12: the middlegame
const EXTEND_DEPTH = 14;
const VERDICT_DEPTH = 18;
const BRANCHES = 3; // the opponent's best replies to the gambit
const BRANCH_CP = 150; // ...within this many centipawns of the best one

// --- Stockfish over UCI
const sf = spawn(bin);
let onLine = (_: string) => {};
createInterface({ input: sf.stdout }).on('line', (l) => onLine(l));
const send = (cmd: string) => sf.stdin.write(`${cmd}\n`);
async function search(fen: string, depth: number, multipv = 1): Promise<PvLine[]> {
  const lines: PvLine[] = [];
  send(`setoption name MultiPV value ${multipv}`);
  const done = new Promise<void>((res) => {
    onLine = (l) => {
      const i = parseInfo(l);
      if (i) lines[i.multipv - 1] = i;
      if (l.startsWith('bestmove')) res();
    };
  });
  send(`position fen ${fen}`);
  send(`go depth ${depth} movetime 3000`);
  await done;
  return lines.filter(Boolean);
}
send('uci');
send(`setoption name Threads value ${availableParallelism()}`);
send('setoption name Hash value 512');
send('isready');
await new Promise<void>((res) => (onLine = (l) => l === 'readyok' && res()));

const play = (sans: string[]) => {
  const c = new Chess();
  for (const s of sans) c.move(s);
  return c;
};
const sanOf = (fen: string, uci: string) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;

// Both sides' best move until move 12, then end on the gambit side's move so the drill finishes with you playing.
async function extend(sans: string[], color: 'w' | 'b'): Promise<string[]> {
  const out = [...sans];
  const c = play(out);
  while (out.length < PLIES && !c.isGameOver()) {
    const best = (await search(c.fen(), EXTEND_DEPTH))[0];
    if (!best?.pv[0]) break;
    out.push(c.move(sanOf(c.fen(), best.pv[0])).san);
  }
  if (out.length > sans.length && play(out).turn() === color) out.pop(); // last move was the opponent's
  return out;
}

// The gambit positions, as build-gambits.ts finds them: the shortest lichess-openings entry of each gambit family.
const base = new Map<string, string[]>();
for (const f of 'abcde') {
  const res = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${f}.tsv`);
  if (!res.ok) throw new Error(`${res.status} for ${f}.tsv`);
  for (const l of (await res.text()).trim().split('\n').slice(1)) {
    const [, name, pgn] = l.split('\t');
    if (!/gambit/i.test(name)) continue;
    const segs = name.split(/: |, /);
    let i = segs.length - 1;
    while (!/gambit/i.test(segs[i])) i--;
    const key = [...segs.slice(0, i), segs[i].replace(/ (Accepted|Declined)$/, '')].join(': ');
    const sans = pgn.replace(/\d+\.\s*/g, '').trim().split(/\s+/);
    if (!base.has(key) || sans.length < base.get(key)!.length) base.set(key, sans);
  }
}

const NAME: Record<Kind, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
const list = (ks: Kind[]) => {
  const n = new Map<Kind, number>();
  for (const k of ks) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].map(([k, c]) => (c === 1 ? `a ${NAME[k]}` : `${c === 2 ? 'two' : c} ${NAME[k]}s`)).join(' and ');
};
// What the gambit side is down once the opponent has answered the gambit (sans[0..ply]): "a knight for a pawn".
function given(sans: string[], ply: number, color: 'w' | 'b'): { text: string; down: number } | null {
  if (sans.length <= ply) return null;
  const m = material(play(sans.slice(0, ply + 1)).fen());
  const down = color === 'w' ? -m.diff : m.diff;
  if (down <= 0) return null;
  const mine = [...m.lost[color]], theirs = [...m.lost[color === 'w' ? 'b' : 'w']];
  for (const k of [...theirs]) if (mine.includes(k)) { mine.splice(mine.indexOf(k), 1); theirs.splice(theirs.indexOf(k), 1); }
  return { text: theirs.length ? `${list(mine)} for ${list(theirs)}` : list(mine), down };
}
const fmt = (cp: number) => (Math.abs(cp) < 5 ? '0.0' : `${cp > 0 ? '+' : '−'}${(Math.abs(cp) / 100).toFixed(1)}`);
function verdict(cp: number): string {
  if (cp >= 30) return 'the gambit side stands better: the pressure is worth more than the material';
  if (cp > -30) return 'about level: the lead in development makes up for the material';
  if (cp > -100) return 'a little worse but playable, best as a surprise weapon';
  return 'objectively unsound: it works only when the opponent doesn’t know the refutation';
}

type Done = { lines: { name: string; pgn: string }[]; facts: string };
const cache: Record<string, Done> = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
let n = 0;
for (const g of GAMBITS) {
  n++;
  if (cache[g.id] || (only && g.id !== only) || (shard && (n - 1) % shard[1] !== shard[0])) continue;
  const start = base.get(g.name)?.length ?? Math.min(...g.lines.map((l) => l.pgn.split(' ').length));
  const lines = [];
  for (const l of g.lines) lines.push({ name: l.name, pgn: (await extend(l.pgn.split(' '), g.color)).join(' ') });

  // The opponent's best replies at the first point after the gambit where it's their move.
  const main = lines[0].pgn.split(' ');
  let at = start;
  if (play(main.slice(0, at)).turn() === g.color) at++;
  const fen = play(main.slice(0, at)).fen();
  const replies = await search(fen, EXTEND_DEPTH, BRANCHES);
  const top = replies[0] ? forWhite(replies[0].score, play(main.slice(0, at)).turn()) : null;
  for (const r of replies) {
    if (!top || !('cp' in r.score) || !('cp' in top)) continue;
    const cp = forWhite(r.score, play(main.slice(0, at)).turn());
    if (!('cp' in cp) || Math.abs(cp.cp - top.cp) > BRANCH_CP) continue;
    const san = sanOf(fen, r.pv[0]);
    const prefix = [...main.slice(0, at), san];
    if (lines.some((l) => (l.pgn + ' ').startsWith(prefix.join(' ') + ' '))) continue;
    const moveNo = `${Math.floor(at / 2) + 1}${at % 2 ? '...' : '.'}${san}`;
    lines.push({ name: `${g.name}: ${moveNo}`, pgn: (await extend(prefix, g.color)).join(' ') });
  }

  // Facts from the line that takes the most material at the opponent's first reply (the gambit accepted), at move 12.
  const prefix0 = main.slice(0, at).join(' ') + ' ';
  let pick = lines[0], loss: ReturnType<typeof given> = null;
  for (const l of lines) {
    // The smaller deficit of the reply and your next move: a trade in progress (Stafford: 4.Nxc6 dxc6) is not a sacrifice.
    const [p, q] = (l.pgn + ' ').startsWith(prefix0) ? [given(l.pgn.split(' '), at, g.color), given(l.pgn.split(' '), at + 1, g.color)] : [null, null];
    const x = p && q && q.down < p.down ? q : p && (q || l.pgn.split(' ').length <= at + 1) ? p : null;
    if (x && (!loss || x.down > loss.down)) [pick, loss] = [l, x];
  }
  const end = play(pick.pgn.split(' '));
  const ev = end.isGameOver() ? null : (await search(end.fen(), VERDICT_DEPTH))[0];
  const s = ev && forWhite(ev.score, end.turn());
  const mine = s && ('mate' in s ? (s.mate > 0 ? 10000 : -10000) : s.cp) * (g.color === 'w' ? 1 : -1);
  const side = g.color === 'w' ? 'White' : 'Black';
  const facts = [
    loss ? `${side} gives up ${loss.text}.` : `${side} offers material that the opponent can decline.`,
    mine != null && loss ? `Stockfish at move 12 of the main accepted line: ${fmt(mine)} for ${side}, ${verdict(mine)}.` : '',
    mine != null && !loss ? `Stockfish at move 12 of the main line: ${fmt(mine)} for ${side}.` : '',
  ].filter(Boolean).join(' ');

  // Drop a line another one already covers: the same moves, or the start of a longer line.
  const key = (s: string) => s + ' ';
  const kept = lines.filter((e, i) => !lines.some((o, j) => j !== i && key(o.pgn).startsWith(key(e.pgn)) && (o.pgn.length > e.pgn.length || j < i)));
  cache[g.id] = { lines: kept, facts };
  if (only) { console.log(JSON.stringify(cache[g.id], null, 1)); process.exit(0); }
  writeFileSync(cacheFile, JSON.stringify(cache));
  if (n % 10 === 0) console.log(`${n}/${GAMBITS.length}`);
}
send('quit');
if (shard) process.exit(0); // the merge run writes the file
const missing = GAMBITS.filter((g) => !cache[g.id]).length;
if (missing) throw new Error(`${missing} gambits not done yet: run the shards first`);

const out = GAMBITS.map((g) => ({ ...g, lines: cache[g.id].lines, ideas: [NOTES[g.id], cache[g.id].facts].filter(Boolean).join(' ') }));
writeFileSync(
  new URL('../src/data/gambits.ts', import.meta.url),
  `// Generated by scripts/build-gambits.ts from lichess-org/chess-openings (CC0), then finished by scripts/extend-gambits.ts.
// Do not edit by hand: notes go in gambit-notes.ts. Every gambit, most played first (games = master games that reached
// the gambit position). Lines follow the masters' most-played moves while 10+ games reached them, then Stockfish 19
// (both sides' best move) to move 12; the opponent's best replies to the gambit are lines of their own.
import type { RepertoireDef } from '../repertoire.ts';

export const GAMBITS: RepertoireDef[] = ${JSON.stringify(out, null, 1)};
`,
);
console.log(`wrote ${out.length} gambits, ${out.reduce((s, r) => s + r.lines.length, 0)} lines`);
