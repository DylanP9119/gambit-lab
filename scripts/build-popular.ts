// Builds src/data/popular.ts: the 25 most played openings, ranked by how many master games reached each one's position
// (lichess masters explorer). Each line follows the masters' most-played moves to move 12; the opponent's three most
// played replies at the opening's position are lines of their own (every common reply, 3 moves deep, for DEEP openings). Run: node scripts/build-popular.ts (~15 minutes).
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import type { RepertoireDef } from '../src/repertoire.ts';
import { movetext } from '../src/pgn.ts';

const TOP_FOLDER = 'Top 25 openings, most played first';

// Candidates: [name, side that chooses it, defining moves, why it's played]. Only established ideas.
const CANDIDATES: [string, 'w' | 'b', string, string][] = [
  ['Sicilian Defense', 'b', 'e4 c5', "Black fights for d4 from the side instead of copying 1...e5. The game turns unbalanced: White usually attacks on the kingside, Black counterattacks on the queenside along the half-open c-file."],
  ['French Defense', 'b', 'e4 e6', 'Black builds a solid chain with ...d5 and then attacks the base of White\'s centre with ...c5 and ...f6. The price is the light-squared bishop, often stuck behind the e6 pawn.'],
  ['Caro-Kann Defense', 'b', 'e4 c6', 'Black prepares ...d5 without blocking the light-squared bishop, which often comes out to f5 or g4 before ...e6. Very solid, with a good pawn structure in the endgame.'],
  ['Ruy Lopez', 'w', 'e4 e5 Nf3 Nc6 Bb5', "White pressures the knight that defends e5 and prepares c3 and d4 for a big centre. Slow, deep pressure: one of the oldest and most respected openings."],
  ['Italian Game', 'w', 'e4 e5 Nf3 Nc6 Bc4', 'White aims the bishop at f7 and builds up with c3 and d3 (Giuoco Pianissimo) or d4 at once. Quick development and kingside play.'],
  ['Scotch Game', 'w', 'e4 e5 Nf3 Nc6 d4', 'White opens the centre at once with d4, trading the e5 pawn for free piece play and more space.'],
  ["Petrov's Defense", 'b', 'e4 e5 Nf3 Nf6', 'Black counterattacks e4 instead of defending e5. Symmetrical and very solid, a favourite for drawing with Black at the top level.'],
  ['Pirc Defense', 'b', 'e4 d6 d4 Nf6 Nc3 g6', "Black lets White build a big centre, then fianchettoes and attacks it with ...e5 or ...c5 later. Flexible but White gets space."],
  ['Scandinavian Defense', 'b', 'e4 d5', "Black challenges e4 at once. After exd5 Qxd5 the queen comes out early but Black gets a simple, solid position with easy development."],
  ['Alekhine Defense', 'b', 'e4 Nf6', 'Black invites White to chase the knight with pawns, then attacks the overextended centre with ...d6 and pieces.'],
  ['Modern Defense', 'b', 'e4 g6', 'Black fianchettoes first and waits to see White\'s setup, hitting the centre later with ...d6, ...c5 or ...e5.'],
  ['Philidor Defense', 'b', 'e4 e5 Nf3 d6', 'Black defends e5 with a pawn and keeps a compact position, aiming for ...Nf6, ...Nbd7 and ...Be7. Solid but passive.'],
  ['Vienna Game', 'w', 'e4 e5 Nc3', 'White develops the queen\'s knight first, keeping f4 available for a King\'s Gambit with extra preparation.'],
  ['Four Knights Game', 'w', 'e4 e5 Nf3 Nc6 Nc3 Nf6', 'Both sides develop knights first. Simple, classical chess; White often continues Bb5 or d4.'],
  ["Queen's Gambit Declined", 'b', 'd4 d5 c4 e6', 'Black holds d5 with ...e6 and develops ...Nf6, ...Be7, ...O-O. Rock-solid; the plan is to free the game later with ...c5 or ...e5.'],
  ['Slav Defense', 'b', 'd4 d5 c4 c6', 'Black holds d5 with ...c6, keeping the light-squared bishop free to come out to f5 or g4.'],
  ['Semi-Slav Defense', 'b', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6', 'Black combines ...c6 and ...e6 for an unbreakable centre, then often takes on c4 and expands with ...b5. Sharp main lines.'],
  ["Queen's Gambit Accepted", 'b', 'd4 d5 c4 dxc4', 'Black takes on c4 and gives it back, gaining time to hit the centre with ...c5 and ...e6.'],
  ["King's Indian Defense", 'b', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', 'Black lets White build a big centre, then strikes with ...e5 and often attacks on the kingside with ...f5 while White plays on the queenside.'],
  ['Nimzo-Indian Defense', 'b', 'd4 Nf6 c4 e6 Nc3 Bb4', "Black pins the knight to stop e4, ready to give the bishop for the knight and saddle White with doubled c-pawns."],
  ["Queen's Indian Defense", 'b', 'd4 Nf6 c4 e6 Nf3 b6', 'Black fianchettoes the queen\'s bishop to control e4 from a distance. Solid and flexible.'],
  ['Grünfeld Defense', 'b', 'd4 Nf6 c4 g6 Nc3 d5', "Black lets White build a big centre after cxd5 Nxd5 e4, then attacks it with ...Bg7, ...c5 and pieces."],
  ['Benoni Defense', 'b', 'd4 Nf6 c4 c5 d5 e6', 'Black gives White a space edge in the centre for a queenside pawn majority and active pieces: ...g6, ...Bg7 and ...b5.'],
  ['Dutch Defense', 'b', 'd4 f5', 'Black grabs e4 with the f-pawn and aims for kingside play, at the cost of a slightly weaker king.'],
  ['Bogo-Indian Defense', 'b', 'd4 Nf6 c4 e6 Nf3 Bb4+', 'A Nimzo-Indian check without the pin: Black develops quickly and trades the dark-squared bishop if White blocks with Bd2.'],
  ['Catalan Opening', 'w', 'd4 Nf6 c4 e6 g3', "White fianchettoes the king's bishop to press on Black's queenside along the long diagonal, often giving the c4 pawn for long-term pressure."],
  ['London System', 'w', 'd4 d5 Bf4', 'White sets up the same way almost every game: Bf4, e3, Nf3, c3, Bd3, Nbd2. Solid, easy to learn, with kingside attacking chances.'],
  ['English Opening', 'w', 'c4', 'White controls d5 from the side and keeps the centre flexible. Often a Sicilian with colours reversed and an extra move.'],
  ['Réti Opening', 'w', 'Nf3 d5 c4', 'White attacks d5 from the side and fianchettoes, hitting the centre with pieces rather than pawns.'],
];

type Count = { white: number; draws: number; black: number };
type Explorer = Count & { moves: (Count & { san: string })[] };
const seen = new Map<string, Explorer>();
async function masters(fen: string): Promise<Explorer> {
  if (seen.has(fen)) return seen.get(fen)!;
  for (;;) {
    await new Promise((r) => setTimeout(r, 250));
    const res = await fetch(`https://explorer.lichess.ovh/masters?moves=4&topGames=0&fen=${encodeURIComponent(fen)}`);
    if (res.status === 429) {
      console.log('rate limited, waiting a minute');
      await new Promise((r) => setTimeout(r, 61_000));
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} for ${fen}`);
    const d: Explorer = await res.json();
    seen.set(fen, d);
    return d;
  }
}
const total = (m: Count) => m.white + m.draws + m.black;
const play = (sans: string[]) => {
  const c = new Chess();
  for (const s of sans) c.move(s);
  return c;
};

// Openings whose lines cover every common reply, three opponent moves deep, instead of the top three replies.
const DEEP: Record<string, number> = { 'Réti Opening': 3 };

const MIN_GAMES = 1; // mainstream openings: any master game beats stopping short of move 12
const PLIES = 24; // move 12: the middlegame
async function extend(sans: string[], color: 'w' | 'b'): Promise<string[]> {
  const out = [...sans];
  const c = play(out);
  while (out.length < PLIES) {
    const top = (await masters(c.fen())).moves[0];
    if (!top || total(top) < MIN_GAMES) break;
    out.push(c.move(top.san).san);
  }
  if (out.length > sans.length && play(out).turn() === color) out.pop(); // end on your own move
  return out;
}

const ranked = [];
for (const [name, color, moves, ideas] of CANDIDATES) ranked.push({ name, color, sans: moves.split(' '), ideas, games: total(await masters(play(moves.split(' ')).fen())) });
ranked.sort((a, b) => b.games - a.games);

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const out: RepertoireDef[] = [];
for (const [i, o] of ranked.slice(0, 25).entries()) {
  const lines = [{ name: o.name, pgn: (await extend(o.sans, o.color)).join(' ') }];
  // The opponent's replies at the first point after the opening's position where it's their move: the three most played,
  // or for a DEEP opening every reply with 3%+ of the games, branched again at the opponent's next moves.
  const depth = DEEP[o.name] ?? 1;
  const branch = async (at: string[], left: number) => {
    const d = await masters(play(at).fen());
    const replies = depth === 1 ? d.moves.slice(0, 3) : d.moves.filter((m) => total(m) >= 0.03 * total(d));
    for (const m of replies) {
      if (total(m) < MIN_GAMES) continue;
      const prefix = [...at, m.san];
      let line = lines.find((l) => (l.pgn + ' ').startsWith(prefix.join(' ') + ' '))?.pgn.split(' ');
      if (!line) {
        line = await extend(prefix, o.color);
        lines.push({ name: `${o.name}: ${movetext(prefix, o.sans.length)}`, pgn: line.join(' ') });
      }
      if (left > 1 && line.length > prefix.length + 1) await branch(line.slice(0, prefix.length + 1), left - 1);
    }
  };
  const main = lines[0].pgn.split(' ');
  await branch(main.slice(0, o.sans.length + (play(main.slice(0, o.sans.length)).turn() === o.color ? 1 : 0)), depth);
  out.push({ id: `top-${String(i + 1).padStart(2, '0')}-${slug(o.name)}`, name: o.name, eco: '', color: o.color, ideas: o.ideas, folder: TOP_FOLDER, lines });
  console.log(`${i + 1}. ${o.name}: ${o.games} master games, ${lines.length} lines`);
}

writeFileSync(
  new URL('../src/data/popular.ts', import.meta.url),
  `// Generated by scripts/build-popular.ts. Do not edit by hand: edit the candidates there and run it again.
// The 25 most played openings by master games (lichess masters explorer), in that order (the ids keep it).
// Lines follow the masters' most-played moves to move 12; the opponent's three most played replies are lines too.
import type { RepertoireDef } from '../repertoire.ts';

export const TOP_FOLDER = '${TOP_FOLDER}';

export const POPULAR: RepertoireDef[] = ${JSON.stringify(out, null, 1)};
`,
);
console.log(`wrote ${out.length} openings`);
