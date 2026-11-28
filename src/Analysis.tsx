import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Chess, DEFAULT_POSITION } from 'chess.js';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { Key } from 'chessground/types';
import { Board } from './Board.tsx';
import { forWhite, uciToMove } from './uci.ts';
import { editorFen, positionError } from './position.ts';
import { moveSfx } from './sound.ts';
import { EnginePanel, EngineLines, EvalBar, MoveList, SpareTrays, dests, engineStatus, sideName, useSearch, type EngineProps } from './ui.tsx';

interface Ply {
  san: string;
  fen: string;
  lastMove: Key[];
}

export function Analysis(props: EngineProps) {
  const [startFen, setStartFen] = useState(DEFAULT_POSITION);
  const [history, setHistory] = useState<Ply[]>([]);
  const [cursor, setCursor] = useState(0); // plies shown; arrow keys move it through history
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [editing, setEditing] = useState(false);
  const [editTurn, setEditTurn] = useState<'w' | 'b'>('w');
  const [editBoard, setEditBoard] = useState('');
  const [error, setError] = useState<string | null>(null);
  const cgApi = useRef<Api | null>(null);

  const fen = cursor ? history[cursor - 1].fen : startFen;
  const chess = useMemo(() => new Chess(fen), [fen]);
  const turn = chess.turn();
  const over = chess.isGameOver();

  const lines = useSearch(props, editing || over ? null : { fen });
  const top = lines[0];

  function play(orig: Key, dest: Key) {
    const c = new Chess(fen);
    try {
      // shortcut: always promotes to a queen; add a piece picker when underpromotion matters (Phase 4).
      const m = c.move({ from: orig, to: dest, promotion: 'q' });
      setHistory((h) => [...h.slice(0, cursor), { san: m.san, fen: c.fen(), lastMove: [orig, dest] }]); // a move from an earlier ply drops the rest
      setCursor(cursor + 1);
      moveSfx(m.san);
    } catch {
      cgApi.current?.set({ fen }); // illegal: snap the board back
    }
  }

  const config = useMemo<Config>(() => {
    if (editing) {
      return {
        fen: editBoard,
        orientation,
        lastMove: undefined,
        check: false,
        movable: { free: true, color: 'both', dests: new Map() },
        draggable: { deleteOnDropOff: true },
        drawable: { autoShapes: [] },
      };
    }
    const best = top?.pv[0] && uciToMove(top.pv[0]);
    return {
      fen,
      orientation,
      turnColor: turn === 'w' ? 'white' : 'black',
      check: chess.inCheck(),
      lastMove: history[cursor - 1]?.lastMove,
      movable: { free: false, color: turn === 'w' ? 'white' : 'black', dests: dests(chess), events: { after: play } },
      draggable: { deleteOnDropOff: false },
      drawable: { autoShapes: best ? [{ orig: best.from as Key, dest: best.to as Key, brush: 'lime' }] : [] },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, editBoard, orientation, fen, top?.pv[0]]);

  function load(next: string) {
    const err = positionError(next);
    setError(err);
    if (err) return false;
    setStartFen(next);
    setHistory([]);
    setCursor(0);
    setEditing(false);
    return true;
  }

  // ← → step through the moves, Home / End jump to the start / the last move.
  useEffect(() => {
    if (editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
      const to = ({ ArrowLeft: cursor - 1, ArrowRight: cursor + 1, Home: 0, End: history.length } as Record<string, number>)[e.key];
      if (to === undefined || to < 0 || to > history.length || to === cursor) return;
      e.preventDefault();
      if (to === cursor + 1) moveSfx(history[cursor].san);
      setCursor(to);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [editing, cursor, history]);

  function startEdit() {
    setEditBoard(fen.split(' ')[0]);
    setEditTurn(turn);
    setError(null);
    setEditing(true);
  }

  function flip() {
    if (editing && cgApi.current) setEditBoard(cgApi.current.getFen()); // keep unsaved edits
    setOrientation((o) => (o === 'white' ? 'black' : 'white'));
  }

  function onFenSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    load(String(new FormData(e.currentTarget).get('fen')).trim());
  }

  const result = chess.isCheckmate()
    ? `Checkmate. ${turn === 'w' ? 'Black' : 'White'} wins.`
    : chess.isStalemate()
      ? 'Stalemate.'
      : chess.isDraw()
        ? 'Draw.'
        : null;

  return (
    <main className="main">
      <section className="left">
        <div className="titlebar">
          <div className="titles">
            <span className="kicker">STOCKFISH 19 · {sideName(turn).toUpperCase()} TO MOVE</span>
            <h1>{editing ? 'Set up a position' : 'Free analysis'}</h1>
          </div>
        </div>

        <div className="board-row">
          <EvalBar score={top && forWhite(top.score, turn)} flipped={orientation === 'black'} />
          <Board config={config} apiRef={cgApi} />
        </div>

        {editing && <SpareTrays apiRef={cgApi} />}

        <div className="controls">
          {editing ? (
            <>
              <button type="button" className="btn primary" onClick={() => load(editorFen(cgApi.current!.getFen(), editTurn))}>
                Done
              </button>
              <button type="button" className="btn" onClick={() => setEditTurn((t) => (t === 'w' ? 'b' : 'w'))}>
                {sideName(editTurn)} to move
              </button>
              <button type="button" className="btn" onClick={flip}>
                Flip board
              </button>
              <button type="button" className="btn" onClick={() => cgApi.current?.set({ fen: '8/8/8/8/8/8/8/8' })}>
                Clear board
              </button>
              <button type="button" className="btn" onClick={() => cgApi.current?.set({ fen: 'start' })}>
                Start position
              </button>
              <button type="button" className="btn ghost" onClick={() => { setEditing(false); setError(null); }}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn" onClick={() => { setHistory((h) => h.slice(0, cursor - 1)); setCursor(cursor - 1); }} disabled={!cursor}>
                Undo
              </button>
              <button type="button" className="btn" onClick={flip}>
                Flip board
              </button>
              <button type="button" className="btn" onClick={() => load(DEFAULT_POSITION)}>
                Reset
              </button>
              <button type="button" className="btn" onClick={startEdit}>
                Edit position
              </button>
            </>
          )}
        </div>
        {!editing && history.length > 0 && <p className="hint small">Keys: ← → step through the moves, Home / End jump to the start / the end.</p>}
        {editing && <p className="hint">Drag pieces around, drag them off the board to remove, drag new ones in from the trays.</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      <aside className="right">
        <EnginePanel status={editing || over ? '' : engineStatus(props.engineState, lines)}>
          {result ? (
            <p className="muted">{result}</p>
          ) : editing ? (
            <p className="muted">Paused while you edit.</p>
          ) : (
            <EngineLines fen={fen} lines={lines} />
          )}
        </EnginePanel>

        <div className="panel">
          <span className="panel-title">Moves</span>
          <MoveList startFen={startFen} sans={history.map((h) => h.san)} current={cursor - 1} />
        </div>

        <form className="panel" onSubmit={onFenSubmit}>
          <label className="panel-title" htmlFor="fen">Position (FEN)</label>
          <div className="fen-row">
            <input id="fen" name="fen" key={fen} defaultValue={fen} spellCheck={false} className="mono" />
            <button type="submit" className="btn">Load</button>
          </div>
        </form>
      </aside>
    </main>
  );
}
