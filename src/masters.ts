import { useEffect, useState } from 'react';

export interface ExplorerMove {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
}
export interface ExplorerData {
  white: number;
  draws: number;
  black: number;
  moves: ExplorerMove[];
  opening: { eco: string; name: string } | null;
}

const cache = new Map<string, ExplorerData>();

// Lichess masters explorer (no login needed). The lichess-games DB needs an API token, so it isn't used.
export async function fetchMasters(fen: string, signal?: AbortSignal): Promise<ExplorerData> {
  const hit = cache.get(fen);
  if (hit) return hit;
  let res: Response;
  try {
    res = await fetch(`https://explorer.lichess.ovh/masters?moves=12&topGames=0&fen=${encodeURIComponent(fen)}`, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('The explorer is unreachable (offline?).');
  }
  if (res.status === 429) throw new Error('The explorer is rate-limiting us. Wait a minute, then try again.');
  if (!res.ok) throw new Error(`The explorer answered ${res.status}.`);
  const data: ExplorerData = await res.json();
  cache.set(fen, data);
  return data;
}

export const games = (m: { white: number; draws: number; black: number }) => m.white + m.draws + m.black;

export function useMasters(fen: string | null) {
  const [state, setState] = useState<{ fen: string | null; data?: ExplorerData; error?: string }>({ fen });
  useEffect(() => {
    setState({ fen, data: fen ? cache.get(fen) : undefined });
    if (!fen || cache.has(fen)) return;
    const ctrl = new AbortController();
    fetchMasters(fen, ctrl.signal)
      .then((data) => setState({ fen, data }))
      .catch((e) => e.name !== 'AbortError' && setState({ fen, error: e.message }));
    return () => ctrl.abort();
  }, [fen]);
  return state.fen === fen ? state : { fen };
}

export const cachedMasters = (fen: string) => cache.get(fen);
