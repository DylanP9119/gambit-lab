// Checks every trap line with Stockfish: at the end of the line, the trap side must be mating or clearly winning
// (+1.0 or more). Run on GitHub by .github/workflows/traps.yml whenever src/data/traps.ts changes.
// Run: node scripts/check-traps.ts <path to stockfish>
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { Chess } from 'chess.js';
import { TRAPS } from '../src/data/traps.ts';
import { buildRepertoire } from '../src/repertoire.ts';
import { forWhite, parseInfo, type PvLine } from '../src/uci.ts';

const MIN_CP = 100; // the Fried Liver wins no material: its attack is worth about +1
const sf = spawn(process.argv[2]);
let onLine = (_: string) => {};
createInterface({ input: sf.stdout }).on('line', (l) => onLine(l));
const send = (cmd: string) => sf.stdin.write(`${cmd}\n`);
async function search(fen: string): Promise<PvLine | undefined> {
  let last: PvLine | undefined;
  const done = new Promise<void>((res) => (onLine = (l) => { const i = parseInfo(l); if (i) last = i; if (l.startsWith('bestmove')) res(); }));
  send(`position fen ${fen}`);
  send('go depth 20 movetime 5000');
  await done;
  return last;
}
send('uci');
send('isready');
await new Promise<void>((res) => (onLine = (l) => l === 'readyok' && res()));

let bad = 0;
for (const def of TRAPS) {
  for (const line of buildRepertoire(def).lines) {
    const c = new Chess();
    for (const m of line.moves) c.move(m);
    let verdict: string, ok: boolean;
    if (c.isCheckmate()) [verdict, ok] = ['mate', true];
    else {
      const s = forWhite((await search(c.fen()))!.score, c.turn());
      const sign = def.color === 'w' ? 1 : -1;
      if ('mate' in s) [verdict, ok] = [`mate in ${Math.abs(s.mate)} for ${s.mate * sign > 0 ? 'the trap side' : 'the other side'}`, s.mate * sign > 0];
      else [verdict, ok] = [`${((s.cp * sign) / 100).toFixed(1)}`, s.cp * sign >= MIN_CP];
    }
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'BAD '} ${def.name}: ${line.name} -> ${verdict}`);
  }
}
send('quit');
if (bad) { console.error(`${bad} trap line(s) don't win`); process.exit(1); }
