// Finds beginner traps in an opening with Stockfish: walks the good lines (Stockfish's top moves for both sides) and, at
// each of the opponent's turns, tries the greedy moves beginners like (captures and checks). One that throws away
// 2.5+ pawns against the best move is a trap: printed with Stockfish's punishment, ready to check and annotate by hand.
// Run on GitHub by .github/workflows/find-traps.yml.
// Usage: node scripts/find-traps.ts <stockfish> <w|b: the trap side> <root moves> [opponent turns deep, default 3]
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { Chess } from 'chess.js';
import { forWhite, parseInfo, type PvLine, type Score } from '../src/uci.ts';

const [bin, side, root, deepArg] = process.argv.slice(2);
const DEEP = Number(deepArg ?? 3);
const DEPTH = 14;
const TRAP_CP = 250; // thrown away vs the best move
const KEEP_CP = 60; // good moves: within this of the best one

const sf = spawn(bin);
let onLine = (_: string) => {};
createInterface({ input: sf.stdout }).on('line', (l) => onLine(l));
const send = (cmd: string) => sf.stdin.write(`${cmd}\n`);
async function search(fen: string, multipv: number): Promise<PvLine[]> {
  const lines: PvLine[] = [];
  send(`setoption name MultiPV value ${multipv}`);
  const done = new Promise<void>((res) => (onLine = (l) => { const i = parseInfo(l); if (i) lines[i.multipv - 1] = i; if (l.startsWith('bestmove')) res(); }));
  send(`position fen ${fen}`);
  send(`go depth ${DEPTH} movetime 3000`);
  await done;
  return lines.filter(Boolean);
}
send('uci');
send('setoption name Threads value 4');
send('setoption name Hash value 256');
send('isready');
await new Promise<void>((res) => (onLine = (l) => l === 'readyok' && res()));

// Score for the trap side, in centipawns (mate = ±10000).
const mine = (s: Score, turn: 'w' | 'b') => { const w = forWhite(s, turn); const v = 'mate' in w ? Math.sign(w.mate) * 10000 : w.cp; return side === 'w' ? v : -v; };
const sanOf = (c: Chess, uci: string) => new Chess(c.fen()).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;

const found = new Map<string, { line: string; cp: number; lost: number }>();
async function walk(sans: string[], turns: number) {
  const c = new Chess();
  for (const m of sans) c.move(m);
  if (c.isGameOver()) return;
  const top = await search(c.fen(), 3);
  if (!top.length) return;
  const best = mine(top[0].score, c.turn());
  if (c.turn() === side) {
    for (const t of top.slice(0, 2)) if (best - mine(t.score, c.turn()) <= KEEP_CP) await walk([...sans, sanOf(c, t.pv[0])], turns);
    return;
  }
  // The opponent: try the greedy moves Stockfish doesn't like.
  const good = new Set(top.map((t) => sanOf(c, t.pv[0])));
  for (const m of c.moves({ verbose: true })) {
    if (good.has(m.san) || !(m.captured || m.san.includes('+'))) continue;
    const after = new Chess(c.fen());
    after.move(m.san);
    if (after.isGameOver()) continue;
    const r = (await search(after.fen(), 1))[0];
    if (!r) continue;
    const cp = mine(r.score, after.turn());
    // best is from the opponent's view of this position, negated: the trap side's score after their best move.
    if (cp - best >= TRAP_CP && cp >= 200) {
      const punish = r.pv.slice(0, 5);
      const pv: string[] = [];
      for (const u of punish) { pv.push(sanOf(after, u)); after.move(pv.at(-1)!); }
      if (pv.length % 2 === 0) pv.pop(); // end on the trap side's move
      const line = [...sans, m.san, ...pv].join(' ');
      found.set(line, { line, cp, lost: cp - best });
    }
  }
  if (turns <= 1) return;
  for (const t of top) if (Math.abs(mine(t.score, c.turn()) - best) <= KEEP_CP) await walk([...sans, sanOf(c, t.pv[0])], turns - 1);
}
await walk(root.split(' '), DEEP);
send('quit');
for (const f of [...found.values()].sort((a, b) => a.line.length - b.line.length)) console.log(`TRAP ${(f.cp / 100).toFixed(1)} (lost ${(f.lost / 100).toFixed(1)}): ${f.line}`);
console.log(`${found.size} traps`);
