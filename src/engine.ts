import { parseInfo, type PvLine } from './uci.ts';

export const MULTI_PV = 3;
const MAX_DEPTH = 26; // deep enough for opening study; deeper searches kept every core busy for minutes

export const CAP_MS = 4000; // most a search with its own depth may take

export interface Search {
  fen: string;
  moves?: string[]; // UCI searchmoves: only consider these
  depth?: number;
}
export const searchKey = (s: Search) => `${s.fen}|${s.moves?.join(',') ?? ''}|${s.depth ?? MAX_DEPTH}`;

export interface EngineState {
  status: 'loading' | 'thinking' | 'done' | 'idle';
  loaded?: number; // 0..1 while the network downloads, when the engine reports it
  threads: number;
  key: string | null; // searchKey of the search the lines belong to
  lines: PvLine[];
}

export type Engine = ReturnType<typeof createEngine>;

// Stockfish 19 in a Web Worker. Multi-threaded when the page is cross-origin isolated,
// otherwise the same net on one thread. Phones get the lite build: a 2 MB download instead of 99 MB, and
// it fits in a phone's memory. The latest search request wins.
export function createEngine(onUpdate: (s: EngineState) => void) {
  const threaded = self.crossOriginIsolated;
  // Half the cores: about half the heat and fan noise, for a second or two more per search.
  const threads = threaded ? Math.max(1, Math.floor(navigator.hardwareConcurrency / 2)) : 1;
  // shortcut: touch screen = phone; tablets get lite too. VITE_LITE_ONLY=1 builds (GitHub Pages) ship only the lite engine.
  const lite = import.meta.env.VITE_LITE_ONLY === '1' || matchMedia('(pointer: coarse)').matches;
  const file = `stockfish-19${lite ? '-lite' : ''}${threaded ? '' : '-single'}.js`;
  const worker = new Worker(`${import.meta.env.BASE_URL}stockfish/${file}`);
  const send = (cmd: string) => worker.postMessage(cmd);

  let ready = false;
  let searching = false;
  let want: Search | null = null; // search waiting for the current one to stop
  let stopping = false;
  let finished: string | null = null; // key of the last search that ran to its depth
  let last: Search | null = null; // latest request, resumed when a hidden page is shown again
  let state: EngineState = { status: 'loading', threads, key: null, lines: [] };
  const emit = (patch: Partial<EngineState>) => onUpdate((state = { ...state, ...patch }));

  function start() {
    if (!ready || searching || want === null) return;
    const s = want;
    want = null;
    searching = true;
    stopping = false;
    finished = null;
    emit({ status: 'thinking', key: searchKey(s), lines: [] });
    send(`position fen ${s.fen}`);
    // A depth-limited search is meant to be quick; with a warm hash some endgames sat for minutes short of their depth.
    const cap = s.depth ? ` movetime ${CAP_MS}` : '';
    send(`go depth ${s.depth ?? MAX_DEPTH}${cap}${s.moves?.length ? ` searchmoves ${s.moves.join(' ')}` : ''}`);
  }

  worker.onmessage = (e: MessageEvent) => {
    const msg = e.data;
    if (typeof msg !== 'string') {
      if (typeof msg?.percent === 'number' && !ready) emit({ loaded: msg.percent });
      return;
    }
    if (msg === 'uciok') {
      send(`setoption name Threads value ${threads}`);
      send('setoption name Hash value 256');
      send(`setoption name MultiPV value ${MULTI_PV}`);
      send('isready');
    } else if (msg === 'readyok') {
      ready = true;
      emit({ status: 'idle' });
      start();
    } else if (msg.startsWith('bestmove')) {
      searching = false;
      if (!stopping) finished = state.key;
      if (want !== null) start();
      else emit({ status: stopping ? 'idle' : 'done' }); // a stopped search didn't reach its depth: not a result
    } else if (want === null && searching) {
      // Lines from a search we already asked to stop are stale, so only read them when nothing is queued.
      const line = parseInfo(msg);
      if (line) {
        const lines = [...state.lines];
        lines[line.multipv - 1] = line;
        emit({ lines });
      }
    }
  };
  worker.onerror = (e) => console.error('Stockfish worker error', e);
  send('uci');

  // No searching in a background tab: stop when hidden, carry on when shown.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      want = null;
      halt();
    } else if (last) api.analyze(last);
  });

  function halt() {
    if (searching && !stopping) {
      stopping = true;
      send('stop');
    }
  }

  const api = {
    analyze(s: Search) {
      last = s;
      if (document.hidden) return; // the visibilitychange listener starts it when the page is shown
      const key = searchKey(s);
      // Already done, or running and not being stopped: nothing to do (e.g. switching screens).
      if (want === null && (finished === key || (searching && !stopping && state.key === key))) return;
      want = s;
      halt();
      if (!searching) start();
    },
    stop() {
      last = null;
      want = null;
      halt();
    },
    terminate: () => worker.terminate(),
  };
  return api;
}
