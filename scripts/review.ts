// Reviews a player's new chess.com games with native Stockfish and adds their accuracy to a JSON file, keyed like the
// site's own store (colour|moves). Run on a schedule by .github/workflows/review.yml; My games reads the result.
// Usage: node scripts/review.ts <chess.com username> <path to stockfish> <reviews.json>
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { fetchGames } from '../src/chesscom.ts';
import { EVAL_DEPTH, parseGame, sideAccuracy } from '../src/game.ts';
import { CAP_MS, MULTI_PV } from '../src/engine.ts';
import { parseInfo, type Score } from '../src/uci.ts';

const [user, bin, file] = process.argv.slice(2);
if (!user || !bin || !file) throw new Error('usage: node scripts/review.ts <username> <stockfish> <reviews.json>');
const saved: Record<string, number> = JSON.parse(readFileSync(file, 'utf8'));

const sf = spawn(bin);
let onLine = (_: string) => {};
createInterface({ input: sf.stdout }).on('line', (l) => onLine(l));
const send = (cmd: string) => sf.stdin.write(`${cmd}\n`);
const until = (want: string) => new Promise<void>((res) => (onLine = (l) => l === want && res()));

// The same search the site runs: depth 12, MultiPV 3, at most CAP_MS.
async function top(fen: string): Promise<Score | undefined> {
  let best: Score | undefined;
  const done = new Promise<void>((res) => {
    onLine = (l) => {
      const info = parseInfo(l);
      if (info?.multipv === 1) best = info.score;
      if (l.startsWith('bestmove')) res();
    };
  });
  send(`position fen ${fen}`);
  send(`go depth ${EVAL_DEPTH} movetime ${CAP_MS}`);
  await done;
  return best;
}

send('uci');
await until('uciok');
send('setoption name Threads value 4');
send('setoption name Hash value 256');
send(`setoption name MultiPV value ${MULTI_PV}`);
send('isready');
await until('readyok');

// Every game My games lists (last 3 months), newest first. At most PER_RUN a run: the backlog clears over a few runs.
const PER_RUN = 40;
const games = await fetchGames(user, 3);
let added = 0;
for (const g of games) {
  let sans: string[];
  try {
    sans = parseGame(g.pgn);
  } catch {
    continue; // a PGN we cannot read: skip it rather than stop the run
  }
  const key = `${g.color}|${sans.join(' ')}`;
  if (key in saved) continue;
  if (added >= PER_RUN) break;
  const scores = new Map<string, Score | undefined>();
  const c = new Chess();
  for (const fen of [c.fen(), ...sans.map((s) => (c.move(s), c.fen()))]) {
    if (!scores.has(fen) && !new Chess(fen).isGameOver()) scores.set(fen, await top(fen));
  }
  const acc = sideAccuracy(sans, g.color, (fen) => scores.get(fen)) ?? 100; // no moves of yours: nothing lost
  saved[key] = Math.round(acc * 10) / 10;
  added++;
  console.log(`${g.url}: ${saved[key]}%`);
}
send('quit');
writeFileSync(file, `${JSON.stringify(saved, null, 1)}\n`);
console.log(`${added} new game${added === 1 ? '' : 's'} reviewed`);
