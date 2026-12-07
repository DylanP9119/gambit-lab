// The coach on My games: a few tips worked out from your own chess.com games with fixed rules (no AI service).
// Each tip is a fact from your games plus one thing to do about it; tips with an opening to drill link to it.
import { needsWork, type OpeningStat, type PlayedGame } from './chesscom.ts';
import { gameRating, type Missed } from './game.ts';
import type { Repertoire } from './repertoire.ts';

export interface Tip {
  id: string;
  text: string;
  rep?: Repertoire; // "Drill it"
}
export interface CoachInput {
  games: PlayedGame[]; // newest first
  stats: OpeningStat[];
  accuracy: (g: PlayedGame) => number | undefined; // your saved accuracy in the game, if reviewed
  missed: (g: PlayedGame) => Missed[];
  study: (s: OpeningStat) => Repertoire | undefined;
}

const pct = (gs: PlayedGame[]) => Math.round((100 * gs.reduce((s, g) => s + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0)) / gs.length);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function coachTips({ games, stats, accuracy, missed, study }: CoachInput, max = 4): Tip[] {
  const tips: Tip[] = [];

  // Losing on time: a habit that costs games however well you know the opening.
  const losses = games.filter((g) => g.result === 'loss');
  const onTime = losses.filter((g) => g.how === 'timeout').length;
  if (losses.length >= 3 && onTime / losses.length >= 0.3)
    tips.push({ id: 'time', text: `${onTime} of your ${losses.length} losses were on time. Knowing your openings by heart saves the most clock: drill them until the first 10 moves are instant, and try games with increment.` });

  // The opening you score worst in, among those played often enough to mean something.
  const weak = stats.filter(needsWork).sort((a, b) => a.score - b.score || b.games - a.games)[0];
  if (weak) {
    const rep = study(weak);
    const side = weak.color === 'w' ? 'White' : 'Black';
    tips.push({
      id: 'opening',
      text: `Your weakest opening: ${weak.family} as ${side}, ${weak.score}% over ${weak.games} games.${rep ? ` Drill ${rep.name} until you can play it without thinking.` : ' Build a repertoire for it in Repertoires and drill it.'}`,
      rep,
    });
  }

  // A trap or gambit the opponents kept allowing. From move 3 on: after 1.e4 e5 every game "allows" the King's Gambit.
  const counts = new Map<string, { m: Missed; n: number }>();
  for (const g of games) for (const m of missed(g)) if (m.ply >= 4) counts.set(m.rep.id, { m, n: (counts.get(m.rep.id)?.n ?? 0) + 1 });
  const often = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  if (often && often.n >= 2)
    tips.push({ id: 'missed', text: `In ${often.n} games your opponent allowed ${often.m.rep.name} and you played something else. Drill it so you spot it next time.`, rep: often.m.rep });

  // Accuracy: the trend once there are enough reviewed games, else where you stand.
  const accs = games.flatMap((g) => accuracy(g) ?? []);
  if (accs.length >= 6) {
    const half = Math.floor(accs.length / 2);
    const [now, before] = [avg(accs.slice(0, half)), avg(accs.slice(half))];
    const d = now - before;
    tips.push({
      id: 'accuracy',
      text: `Accuracy in your last ${half} reviewed games: ${now.toFixed(1)}, ${Math.abs(d) < 1 ? 'about the same as' : d > 0 ? `up ${d.toFixed(1)} from` : `down ${(-d).toFixed(1)} from`} the ${accs.length - half} before (a typical ~${gameRating(now)} player). ${d < -1 ? 'Slow down: review your last losses and retry the mistakes.' : 'Keep reviewing your losses and retrying the mistakes.'}`,
    });
  } else if (accs.length) {
    const a = avg(accs);
    tips.push({ id: 'accuracy', text: `Your average accuracy over ${accs.length} reviewed game${accs.length > 1 ? 's' : ''} is ${a.toFixed(1)} (a typical ~${gameRating(a)} player). Review a few more and I can tell you whether you're improving.` });
  }

  // Time control and colour: a clear gap says where to spend practice time.
  const by = (key: (g: PlayedGame) => string) => {
    const m = new Map<string, PlayedGame[]>();
    for (const g of games) m.set(key(g), [...(m.get(key(g)) ?? []), g]);
    return [...m].filter(([, gs]) => gs.length >= 5).map(([k, gs]) => ({ k, score: pct(gs), n: gs.length })).sort((a, b) => b.score - a.score);
  };
  const tc = by((g) => g.timeClass);
  if (tc.length >= 2 && tc[0].score - tc.at(-1)!.score >= 15)
    tips.push({ id: 'timeclass', text: `You score ${tc[0].score}% in ${tc[0].k} but ${tc.at(-1)!.score}% in ${tc.at(-1)!.k}. Faster games hide what you know: practise new openings in ${tc[0].k} first.` });
  const col = by((g) => g.color);
  if (col.length === 2 && col[0].score - col[1].score >= 15) {
    const [good, bad] = col.map((c) => (c.k === 'w' ? 'White' : 'Black'));
    tips.push({ id: 'colour', text: `You score ${col[0].score}% as ${good} but ${col[1].score}% as ${bad}: your ${bad} openings need the most work.` });
  }

  return tips.slice(0, max);
}
