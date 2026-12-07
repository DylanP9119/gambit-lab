import { useEffect, useState } from 'react';
import { createEngine, type Engine, type EngineState } from './engine.ts';
import { useData } from './store.ts';
import { isOwn } from './repertoire.ts';
import { Header, MODES, type Mode } from './ui.tsx';
import { Analysis } from './Analysis.tsx';
import { Drill } from './Drill.tsx';
import { Explore } from './Explore.tsx';
import { Repertoires } from './Repertoires.tsx';
import { Snap } from './Snap.tsx';
import { Games } from './Games.tsx';

const modeFromHash = (): Mode => {
  const h = location.hash.slice(1).split('?')[0]; // #snap?pgn=… from the Bot Coach extension
  return MODES.some(([id]) => id === h) ? (h as Mode) : 'drill';
};

export function App() {
  const [mode, setMode] = useState(modeFromHash);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [engineState, setEngineState] = useState<EngineState | null>(null);
  const [drillLine, setDrillLine] = useState<string | null>(null); // "Drill this line" from Snap & Check
  const { data, error, actions } = useData();

  useEffect(() => {
    const onHash = () => {
      const m = modeFromHash();
      setMode(m);
      if (m !== 'drill') setDrillLine(null);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  // One engine for the whole app; each screen asks it for the position it shows.
  useEffect(() => {
    const e = createEngine(setEngineState);
    setEngine(e);
    return () => e.terminate();
  }, []);

  useEffect(() => {
    if (mode === 'repertoires' || mode === 'games') engine?.stop(); // no board on that screen
  }, [mode, engine]);

  // Bot Coach extension: its script on this page (extension/public/sync.js) keeps a copy of the repertoires. It checks moves
  // against your own ones only (own: true); the gambits and traps are sent too, for its "still possible" list of names.
  useEffect(() => {
    if (!data) return;
    const send = () => postMessage({ type: 'gambit-lab-repertoires', reps: data.repertoires.map((r) => ({ id: r.id, name: r.name, color: r.color, lines: r.lines, rank: r.rank, folder: r.folder, own: isOwn(r) })) }, location.origin);
    const onHello = (e: MessageEvent) => e.source === window && e.data?.type === 'gambit-lab-coach-hello' && send();
    send();
    addEventListener('message', onHello);
    return () => removeEventListener('message', onHello);
  }, [data?.repertoires]);

  const engineProps = { engine, engineState };

  return (
    <div className="page">
      <Header mode={mode} onHome={() => data && actions.selectRep('')} />
      {error && (
        <p className="error page-error" role="alert">
          {error}
        </p>
      )}
      {mode === 'analysis' ? (
        <Analysis {...engineProps} />
      ) : mode === 'games' ? (
        <Games data={data} actions={actions} />
      ) : !data ? (
        <main className="main">
          <p className="muted">Loading your repertoires…</p>
        </main>
      ) : mode === 'drill' ? (
        <Drill {...engineProps} data={data} actions={actions} startLine={drillLine} />
      ) : mode === 'explore' ? (
        <Explore {...engineProps} data={data} actions={actions} />
      ) : mode === 'snap' ? (
        <Snap
          {...engineProps}
          data={data}
          actions={actions}
          onDrill={(lineId) => {
            setDrillLine(lineId);
            location.hash = '#drill';
          }}
        />
      ) : (
        <Repertoires data={data} actions={actions} />
      )}
    </div>
  );
}
