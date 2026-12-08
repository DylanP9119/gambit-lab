import { useEffect, useMemo, useRef, useState } from 'react';
import { moveSfx } from './sound.ts';
import { Chess } from 'chess.js';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { Key } from 'chessground/types';
import { Board } from './Board.tsx';
import { forWhite } from './uci.ts';
import { cachedMasters, useMasters, type ExplorerMove } from './masters.ts';
import { addLine, epd, repertoireMoves, stillPossible, trapValue, warmTraps } from './repertoire.ts';
import type { Data, Actions } from './store.ts';
import { RepSelect } from './Drill.tsx';
import { EnginePanel, EngineLines, EvalBar, MoveList, dests, engineStatus, sideName, useSearch, type EngineProps } from './ui.tsx';

const pct = (n: number, total: number) => (total ? Math.round((100 * n) / total) : 0);

export function Explore({ data, actions, ...engineProps }: EngineProps & { data: Data; actions: Actions }) {
  const [sans, setSans] = useState<string[]>([]);
  const [ahead, setAhead] = useState<string[]>([]); // moves undone with Back, replayed with →
  const [flipped, setFlipped] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const cgApi = useRef<Api | null>(null);
  const rep = data.repertoires.find((r) => r.id === data.repId);

  const steps = useMemo(() => {
    const c = new Chess();
    const out: { fen: string; last?: Key[] }[] = [{ fen: c.fen() }];
    for (const san of sans) {
      const m = c.move(san);
      out.push({ fen: c.fen(), last: [m.from as Key, m.to as Key] });
    }
    return out;
  }, [sans]);
  const fen = steps.at(-1)!.fen;
  const chess = useMemo(() => new Chess(fen), [fen]);
  const turn = chess.turn();

  const masters = useMasters(fen);
  const lines = useSearch(engineProps, chess.isGameOver() ? null : { fen });
  const own = useMemo(() => (rep ? repertoireMoves(rep) : new Map<string, Set<string>>()), [rep]);
  const repHere = own.get(epd(fen)) ?? new Set<string>();

  function play(san: string) {
    setSans((s) => [...s, san]);
    setAhead((a) => (a[0] === san ? a.slice(1) : []));
    setMessage(null);
    moveSfx(san);
  }

  function back() {
    setAhead((a) => [sans.at(-1)!, ...a]);
    setSans((s) => s.slice(0, -1));
  }

  // ← Back, → replay the move you went back from.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === 'ArrowLeft' && sans.length) back();
      else if (e.key === 'ArrowRight' && ahead.length) play(ahead[0]);
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const config = useMemo<Config>(() => {
    const arrows = [...repHere].map((san) => {
      const m = new Chess(fen).move(san);
      return { orig: m.from as Key, dest: m.to as Key, brush: 'lime' };
    });
    return {
      fen,
      orientation: flipped ? 'black' : 'white',
      turnColor: turn === 'w' ? 'white' : 'black',
      lastMove: steps.at(-1)!.last,
      check: chess.inCheck(),
      movable: {
        free: false,
        color: turn === 'w' ? 'white' : 'black',
        dests: dests(chess),
        events: {
          after: (orig: Key, dest: Key) => {
            try {
              play(new Chess(fen).move({ from: orig, to: dest, promotion: 'q' }).san);
            } catch {
              cgApi.current?.set({ fen });
            }
          },
        },
      },
      drawable: { autoShapes: arrows },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, flipped, rep]);

  // Masters moves plus any repertoire move the masters never played here.
  const d = masters.data;
  const total = d ? d.white + d.draws + d.black : 0;
  const rows: (ExplorerMove & { games: number })[] = (d?.moves ?? []).map((m) => ({ ...m, games: m.white + m.draws + m.black }));
  for (const san of repHere) if (!rows.some((r) => r.san === san)) rows.push({ uci: san, san, white: 0, draws: 0, black: 0, games: 0 });

  // Name of the deepest named position on the path that the explorer has told us about.
  const opening = [...steps].reverse().map((s) => cachedMasters(s.fen)?.opening).find(Boolean) ?? null;

  useEffect(() => warmTraps(data.repertoires), [data.repertoires]);
  // Openings for the side you play (the one at the bottom of the board) first; within each side, the ones that win
  // material if the other side falls for them soon, biggest win first.
  const possible = useMemo(() => {
    if (!sans.length) return [];
    const you = flipped ? 'b' : 'w';
    const ps = stillPossible(data.repertoires, sans).map((p) => ({ ...p, trap: trapValue(p.rep, sans) }));
    return ps.sort((a, b) => Number(b.rep.color === you) - Number(a.rep.color === you) || (b.trap?.score ?? 0) - (a.trap?.score ?? 0));
  }, [data.repertoires, sans, flipped]);

  function save() {
    if (!rep) return;
    const r = addLine(rep, sans);
    if (r.ok) actions.saveRep(r.rep);
    setMessage({ ok: r.ok, text: r.message });
  }

  return (
    <main className="main">
      <section className="left">
        <div className="titlebar">
          <div className="titles">
            <span className="kicker">
              {opening ? `${opening.eco} · ` : ''}MASTERS DATABASE{d ? ` · ${total.toLocaleString()} GAMES` : ''}
            </span>
            <h1>{opening?.name ?? (sans.length ? 'Explore tree' : 'Starting position')}</h1>
          </div>
          <div className="title-side">
            <RepSelect data={data} actions={actions} />
          </div>
        </div>

        <div className="board-row">
          <EvalBar score={lines[0] && forWhite(lines[0].score, turn)} flipped={flipped} />
          <Board config={config} apiRef={cgApi} />
        </div>

        <div className="controls">
          <button type="button" className="btn" onClick={back} disabled={!sans.length}>
            Back
          </button>
          <button type="button" className="btn" onClick={() => { setAhead([...sans, ...ahead]); setSans([]); }} disabled={!sans.length}>
            Start position
          </button>
          <button type="button" className="btn ghost" onClick={() => setFlipped((f) => !f)}>
            Flip board
          </button>
          {rep && (
            <button type="button" className="btn primary" onClick={save} disabled={!sans.length}>
              Add line to {rep.name}
            </button>
          )}
        </div>
        {message && (
          <p className={message.ok ? 'notice' : 'error'} role="status">
            {message.text}
          </p>
        )}
      </section>

      <aside className="right">
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Moves played by masters</span>
            <span className="mono muted small">{sideName(turn)} to move</span>
          </div>
          {masters.error ? (
            <p className="error">{masters.error}</p>
          ) : !d ? (
            <p className="muted">Loading…</p>
          ) : !rows.length ? (
            <p className="muted">No master games reach this position.</p>
          ) : (
            <table className="tree">
              <thead>
                <tr>
                  <th scope="col">Move</th>
                  <th scope="col">Games</th>
                  <th scope="col">White / Draw / Black</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.san}>
                    <td>
                      <button type="button" className="move-btn mono" onClick={() => play(m.san)}>
                        {m.san}
                      </button>
                      {repHere.has(m.san) && <span className="tag book">yours</span>}
                    </td>
                    <td className="mono">
                      {m.games ? `${pct(m.games, total)}%` : '—'} <span className="muted small">{m.games ? m.games.toLocaleString() : ''}</span>
                    </td>
                    <td>
                      {m.games ? (
                        <div className="wdb" aria-label={`White ${pct(m.white, m.games)}%, draws ${pct(m.draws, m.games)}%, Black ${pct(m.black, m.games)}%`}>
                          <span className="w" style={{ width: `${pct(m.white, m.games)}%` }}>{pct(m.white, m.games)}</span>
                          <span className="d" style={{ width: `${pct(m.draws, m.games)}%` }}>{pct(m.draws, m.games)}</span>
                          <span className="b" style={{ width: `${pct(m.black, m.games)}%` }}>{pct(m.black, m.games)}</span>
                        </div>
                      ) : (
                        <span className="muted small">not in masters games</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {possible.length > 0 && (
          <div className="panel">
            <span className="panel-title">
              {possible.length} opening{possible.length > 1 ? 's' : ''} from here
            </span>
            <ul className="possible">
              {possible.slice(0, 12).map(({ rep: r, line: l, count, trap }) => (
                <li key={r.id}>
                  <span>
                    {r.name} {trap && <span className="tag trap">{trap.wins === 'a winning attack' ? 'winning attack' : `wins ${trap.wins}`}</span>} <span className="muted small">as {sideName(r.color)} · {count} line{count > 1 ? 's' : ''} · next</span>{' '}
                    <button type="button" className="move-btn mono" onClick={() => play(l.moves[sans.length])}>
                      {l.moves[sans.length]}
                    </button>
                  </span>
                  <button type="button" className="btn ghost small" onClick={() => { actions.selectRep(r.id); location.hash = '#drill'; }}>
                    Drill
                  </button>
                </li>
              ))}
            </ul>
            {possible.length > 12 && <p className="muted small">…and {possible.length - 12} more. Search for them in the opening menu.</p>}
          </div>
        )}

        <EnginePanel status={engineStatus(engineProps.engineState, lines)}>
          <EngineLines fen={fen} lines={lines} />
        </EnginePanel>

        <div className="panel">
          <span className="panel-title">Moves</span>
          <MoveList sans={sans} />
        </div>
      </aside>
    </main>
  );
}
