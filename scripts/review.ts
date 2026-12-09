// Reviews a player's new chess.com games with native Stockfish and adds their accuracy to a JSON file, keyed like the
// site's own store (colour|moves). Run on a schedule by .github/workflows/review.yml; My games reads the result.
// Also saves each game's first opening slip (game.ts firstSlip) to a second file, for My games' Counter button.
// Usage: node scripts/review.ts <chess.com username, or lichess:username> <path to stockfish> <reviews.json> <counters.json>
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { games as fetchSiteGames } from '../src/chesscom.ts';
import { EVAL_DEPTH, REPORT_PLIES, firstSlip, parseGame, sideAccuracy, type Slip } from '../src/game.ts';
import { CAP_MS, MULTI_PV } from '../src/engine.ts';
import { parseInfo, type PvLine } from '../src/uci.ts';

const [user, bin, file, counterFile] = process.argv.slice(2);
if (!user || !bin || !file || !counterFile) throw new Error('usage: node scripts/review.ts <username> <stockfish> <reviews.json> <counters.json>');
const saved: Record<string, number> = JSON.parse(readFileSync(file, 'utf8'));
const counters: Record<string, Slip | null> = JSON.parse(readFileSync(counterFile, 'utf8'));

const sf = spawn(bin);
let onLine = (_: string) => {};
createInterface({ input: sf.stdout }).on('line', (l) => onLine(l));
const send = (cmd: string) => sf.stdin.write(`${cmd}\n`);
const until = (want: string) => new Promise<void>((res) => (onLine = (l) => l === want && res()));

// The same search the site runs: depth 12, MultiPV 3, at most CAP_MS.
async function top(fen: string): Promise<PvLine | undefined> {
  let best: PvLine | undefined;
  const done = new Promise<void>((res) => {
    onLine = (l) => {
      const info = parseInfo(l);
      if (info?.multipv === 1) best = info;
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
const [site, name] = user.startsWith('lichess:') ? (['lichess', user.slice(8)] as const) : (['chesscom', user] as const);
const games = await fetchSiteGames(site, name, 3);
let added = 0;
for (const g of games) {
  let sans: string[];
  try {
    sans = parseGame(g.pgn);
  } catch {
    continue; // a PGN we cannot read: skip it rather than stop the run
  }
  const key = `${g.color}|${sans.join(' ')}`;
  if (key in saved && key in counters) continue;
  if (added >= PER_RUN) break;
  const scores = new Map<string, PvLine | undefined>();
  const c = new Chess();
  // Games reviewed before the Counter button only need their opening.
  for (const fen of [c.fen(), ...sans.slice(0, key in saved ? REPORT_PLIES : undefined).map((s) => (c.move(s), c.fen()))]) {
    if (!scores.has(fen) && !new Chess(fen).isGameOver()) scores.set(fen, await top(fen));
  }
  counters[key] = firstSlip(sans, g.color, (fen) => scores.get(fen));
  const acc = sideAccuracy(sans, g.color, (fen) => scores.get(fen)?.score) ?? 100; // no moves of yours: nothing lost
  if (!(key in saved)) saved[key] = Math.round(acc * 10) / 10;
  added++;
  console.log(`${g.url}: ${saved[key]}%`);
}
send('quit');
writeFileSync(file, `${JSON.stringify(saved, null, 1)}\n`);
writeFileSync(counterFile, `${JSON.stringify(counters, null, 1)}\n`);
console.log(`${added} new game${added === 1 ? '' : 's'} reviewed`);
