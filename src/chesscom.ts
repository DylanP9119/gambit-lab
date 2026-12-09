// Your finished games from chess.com's or lichess's public API (no login), and how you score in each opening.

export interface PlayedGame {
  url: string;
  pgn: string;
  end: number; // ms
  timeClass: string;
  color: 'w' | 'b';
  result: 'win' | 'draw' | 'loss';
  how: string; // chess.com's word for your side: win, checkmated, resigned, timeout, agreed, repetition… (lichess mapped to it)
  opponent: string;
  opponentRating: number;
  opening: string; // e.g. "Sicilian Defense Open"
  family: string; // e.g. "Sicilian Defense"
}

interface ApiSide {
  username: string;
  rating: number;
  result: string;
}
interface ApiGame {
  url: string;
  pgn?: string;
  end_time: number;
  time_class: string;
  rules: string;
  eco?: string;
  white: ApiSide;
  black: ApiSide;
}

const DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);
export const validUsername = (u: string) => /^[A-Za-z0-9_-]{3,25}$/.test(u);

// "https://www.chess.com/openings/Sicilian-Defense-Open-2...Nc6-3.d4" -> "Sicilian Defense Open" (the moves cut off).
export function openingName(ecoUrl = ''): string {
  const slug = decodeURIComponent(ecoUrl.split('/openings/')[1] ?? '');
  const words = slug.split(/\.\.\.|-(?=\d)/)[0].split('-').filter(Boolean);
  return words.join(' ') || 'Unknown opening';
}

// The opening without its variation: up to its first Opening/Defense/Game/… word.
export function openingFamily(name: string): string {
  const words = name.split(' ');
  const i = words.findIndex((w) => /^(Opening|Defense|Game|Gambit|Countergambit|Attack|System)$/.test(w));
  return words.slice(0, i >= 0 ? i + 1 : 2).join(' ');
}

export function toPlayed(g: ApiGame, user: string): PlayedGame | null {
  if (g.rules !== 'chess' || !g.pgn) return null; // variants (960, bughouse…) have no opening book
  const color = g.white.username.toLowerCase() === user.toLowerCase() ? 'w' : 'b';
  const [me, them] = color === 'w' ? [g.white, g.black] : [g.black, g.white];
  const opening = openingName(g.eco);
  return {
    url: g.url,
    pgn: g.pgn,
    end: g.end_time * 1000,
    timeClass: g.time_class,
    color,
    result: me.result === 'win' ? 'win' : DRAWS.has(me.result) ? 'draw' : 'loss',
    how: me.result,
    opponent: them.username,
    opponentRating: them.rating,
    opening,
    family: openingFamily(opening),
  };
}

// The last `months` monthly archives, newest game first. One request at a time: chess.com rate-limits parallel calls.
export async function fetchGames(user: string, months = 3, signal?: AbortSignal): Promise<PlayedGame[]> {
  if (!validUsername(user)) throw new Error('That isn’t a chess.com username (3–25 letters, digits, _ or -).');
  const get = async (url: string) => {
    let res: Response;
    try {
      res = await fetch(url, { signal });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      throw new Error('chess.com is unreachable (offline?).');
    }
    if (res.status === 404) throw new Error(`No chess.com player called “${user}”.`);
    if (res.status === 429) throw new Error('chess.com is rate-limiting us. Wait a minute, then try again.');
    if (!res.ok) throw new Error(`chess.com answered ${res.status}.`);
    return res.json();
  };
  const { archives } = (await get(`https://api.chess.com/pub/player/${user.toLowerCase()}/games/archives`)) as { archives: string[] };
  const out: PlayedGame[] = [];
  for (const url of archives.slice(-months).reverse()) {
    const { games } = (await get(url)) as { games: ApiGame[] };
    out.push(...games.flatMap((g) => toPlayed(g, user) ?? []).reverse());
  }
  return out;
}

export type Site = 'chesscom' | 'lichess';
export const SITE_NAME: Record<Site, string> = { chesscom: 'chess.com', lichess: 'lichess' };
export const games = (site: Site, user: string, months = 3, signal?: AbortSignal) =>
  site === 'lichess' ? fetchLichess(user, months, signal) : fetchGames(user, months, signal);

interface LichessSide {
  user?: { name: string };
  aiLevel?: number;
  rating?: number;
}
export interface LichessGame {
  id: string;
  variant: string;
  speed: string;
  lastMoveAt: number;
  status: string;
  players: { white: LichessSide; black: LichessSide };
  winner?: 'white' | 'black';
  opening?: { name: string };
  pgn?: string;
}
// lichess status -> chess.com's word for the loser's side, so the coach reads both the same way.
const LOST: Record<string, string> = { mate: 'checkmated', resign: 'resigned', outoftime: 'timeout', timeout: 'abandoned' };

export function fromLichess(g: LichessGame, user: string): PlayedGame | null {
  if (g.variant !== 'standard' || !g.pgn || ['aborted', 'noStart', 'created', 'started'].includes(g.status)) return null;
  const color = g.players.white.user?.name.toLowerCase() === user.toLowerCase() ? 'w' : 'b';
  const them = color === 'w' ? g.players.black : g.players.white;
  const result = !g.winner ? 'draw' : (g.winner === 'white') === (color === 'w') ? 'win' : 'loss';
  // "Sicilian Defense: Najdorf Variation" -> "Sicilian Defense Najdorf Variation", chess.com's style.
  const opening = (g.opening?.name ?? 'Unknown opening').replace(/[:,']/g, '').replace(/\s+/g, ' ');
  return {
    url: `https://lichess.org/${g.id}`,
    pgn: g.pgn,
    end: g.lastMoveAt,
    timeClass: g.speed,
    color,
    result,
    how: result === 'win' ? 'win' : result === 'draw' ? (g.status === 'stalemate' ? 'stalemate' : 'agreed') : (LOST[g.status] ?? g.status),
    opponent: them.user?.name ?? `Stockfish level ${them.aiLevel ?? '?'}`,
    opponentRating: them.rating ?? 0,
    opening,
    family: openingFamily(opening),
  };
}

// The last `months` months of games, newest first, streamed by lichess as one JSON game per line.
export async function fetchLichess(user: string, months = 3, signal?: AbortSignal): Promise<PlayedGame[]> {
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(user)) throw new Error('That isn’t a lichess username (2–30 letters, digits, _ or -).');
  const since = Date.now() - months * 30 * 86_400_000;
  let res: Response;
  try {
    res = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?since=${since}&max=500&opening=true&pgnInJson=true&clocks=false&evals=false`, {
      headers: { Accept: 'application/x-ndjson' },
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('lichess is unreachable (offline?).');
  }
  if (res.status === 404) throw new Error(`No lichess player called “${user}”.`);
  if (res.status === 429) throw new Error('lichess is rate-limiting us. Wait a minute, then try again.');
  if (!res.ok) throw new Error(`lichess answered ${res.status}.`);
  const lines = (await res.text()).split('\n').filter(Boolean);
  return lines.flatMap((l) => fromLichess(JSON.parse(l) as LichessGame, user) ?? []);
}

export interface OpeningStat {
  family: string;
  color: 'w' | 'b';
  games: number;
  win: number;
  draw: number;
  loss: number;
  score: number; // % (a draw counts half)
  variations: { opening: string; games: number; score: number }[];
}

const groupBy = <T>(xs: T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>();
  for (const x of xs) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
};

const scoreOf = (gs: PlayedGame[]) => Math.round((100 * gs.reduce((s, g) => s + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0)) / gs.length);

// Your score per opening and side, most played first.
export function openingStats(games: PlayedGame[]): OpeningStat[] {
  const groups = groupBy(games, (g) => `${g.color} ${g.family}`);
  return [...groups.values()]
    .map((gs) => ({
      family: gs[0].family,
      color: gs[0].color,
      games: gs.length,
      win: gs.filter((g) => g.result === 'win').length,
      draw: gs.filter((g) => g.result === 'draw').length,
      loss: gs.filter((g) => g.result === 'loss').length,
      score: scoreOf(gs),
      variations: [...groupBy(gs, (g) => g.opening)]
        .map(([opening, vs]) => ({ opening, games: vs.length, score: scoreOf(vs) }))
        .sort((a, b) => b.games - a.games),
    }))
    .sort((a, b) => b.games - a.games || a.score - b.score);
}

// Worth studying: played often enough to mean something, and you score under 45%.
export const needsWork = (s: { games: number; score: number }) => s.games >= 3 && s.score < 45;
