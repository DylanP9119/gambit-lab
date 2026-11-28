// Checks every starter move against the Lichess masters database. Run: node scripts/check-starters.ts
import { Chess } from 'chess.js';
import { STARTERS } from '../src/data/starters.ts';
import { buildRepertoire } from '../src/repertoire.ts';

const cache = new Map<string, any>();
async function masters(fen: string) {
  if (!cache.has(fen)) {
    await new Promise((r) => setTimeout(r, 300));
    const res = await fetch(`https://explorer.lichess.ovh/masters?moves=20&topGames=0&fen=${encodeURIComponent(fen)}`);
    if (!res.ok) throw new Error(`${res.status} for ${fen}`);
    cache.set(fen, await res.json());
  }
  return cache.get(fen);
}

let weak = 0;
for (const def of STARTERS) {
  const rep = buildRepertoire(def);
  console.log(`\n== ${rep.name} (${rep.lines.length} lines, ${Object.keys(rep.notes).length} notes)`);
  for (const line of rep.lines) {
    const chess = new Chess();
    const out: string[] = [];
    for (const san of line.moves) {
      const data = await masters(chess.fen());
      const total = data.white + data.draws + data.black;
      const m = data.moves.find((x: any) => x.san === san);
      const n = m ? m.white + m.draws + m.black : 0;
      const pct = total ? Math.round((100 * n) / total) : 0;
      const flag = n < 20 || pct < 5 ? ' <-- RARE' : '';
      if (flag) weak++;
      out.push(`${san}(${n},${pct}%)${flag}`);
      chess.move(san);
    }
    console.log(`  ${line.name}: ${out.join(' ')}`);
  }
}
console.log(`\nrare moves: ${weak}`);
