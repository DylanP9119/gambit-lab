import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { Key } from 'chessground/types';
import { Board } from './Board.tsx';
import { searchKey, type Search } from './engine.ts';
import { forWhite, formatScore, pvToSan, type PvLine, type Score } from './uci.ts';
import { editorFen, positionError } from './position.ts';
import { isOwn, noteFor, type Repertoire } from './repertoire.ts';
import { explainMove, hangs } from './mistakes.ts';
import { parseGame, locate, rows, exitOf, grade, closestLine, closestRep, isBook, inRep, sideAccuracy, saveAccuracy, moveAccuracy, gameRating, missedChances, chanceReps, EVAL_DEPTH, type Row, type Grade } from './game.ts';
import { fetchMasters, games, useMasters, type ExplorerData } from './masters.ts';
import { readBoard, toPlacement, fromPlacement, boardIndex, makeTemplate, type Detected, type PieceType } from './vision.ts';
import { fileToImg, builtInTemplates } from './snapImage.ts';
import { loadTemplates, learnTemplates, type Data, type Actions } from './store.ts';
import { RepSelect } from './Drill.tsx';
import { EngineLines, EnginePanel, SpareTrays, dests, engineStatus, moveLabel, sideName, useSearch, type EngineProps } from './ui.tsx';

// Per position in the move-by-move pass. 12 takes about 0.2 s a position (16 took 1-5 s, so a 40-move game took
// minutes) and still flags real mistakes.
const COMPARE_DEPTH = 20;

interface Shot {
  detected: Detected;
  whiteBottom: boolean;
  placement: string; // board as read (or fixed by the user)
  turn: 'w' | 'b';
  checked?: boolean; // the user went over it in the fixer
}
type Source = { sans: string[]; shot?: undefined } | { sans: string[] | null; shot: Shot };

type Props = EngineProps & { data: Data; actions: Actions; onDrill: (lineId: string) => void };

export function Snap(props: Props) {
  const { data, actions } = props;
  const [text, setText] = useState('');
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [over, setOver] = useState(false);
  const [color, setColor] = useState<'w' | 'b' | null>(null); // your side, when the game came from My games
  const fileRef = useRef<HTMLInputElement>(null);

  function checkText(t = text, side: 'w' | 'b' | null = null) {
    setError(null);
    setColor(side);
    let sans: string[];
    try {
      sans = parseGame(t);
    } catch (e) {
      return setError((e as Error).message);
    }
    if (!sans.length) return setError('No moves found. Paste a PGN or a move list like “1.e4 e5 2.Nf3”.');
    const rep = closestRep(data.repertoires.filter((r) => isOwn(r) && (!side || r.color === side)), sans);
    if (rep) actions.selectRep(rep.id);
    setEditing(false);
    setSource({ sans });
  }

  // 'Open full review in Gambit Lab' from the Bot Coach extension arrives as #snap?pgn=…, My games adds &color=w|b
  useEffect(() => {
    const q = new URLSearchParams(location.hash.split('?')[1]);
    const pgn = q.get('pgn');
    if (!pgn) return;
    history.replaceState(null, '', '#snap');
    setText(pgn);
    const side = q.get('color');
    checkText(pgn, side === 'w' || side === 'b' ? side : null);
  }, []);

  async function checkImage(file: File) {
    setError(null);
    setBusy(true);
    setEditing(false);
    try {
      const img = await fileToImg(file);
      const d = readBoard(img, [...(await builtInTemplates()), ...(await loadTemplates())]);
      if (!d) throw new Error("Couldn't find a chessboard in that image. Use a screenshot with the whole board in view, or paste the moves.");
      showShot({ detected: d, whiteBottom: d.whiteBottom, placement: toPlacement(d.squares, d.whiteBottom), turn: 'w' });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Look the board up in the repertoires: if it's there, the moves (and whose turn it is) are known.
  function showShot(shot: Shot) {
    const loc = locate(data.repertoires.filter(isOwn), shot.placement);
    if (loc) actions.selectRep(loc.rep.id);
    setSource({ shot: loc ? { ...shot, turn: loc.moves.length % 2 ? 'b' : 'w' } : shot, sans: loc?.moves ?? null });
  }

  function fixed(shot: Shot, placement: string, whiteBottom: boolean) {
    // The user has checked the whole board: learn their piece set from every piece on it.
    const d = shot.detected;
    const now = fromPlacement(placement);
    const learned = d.squares.flatMap((_, i) => {
      const is = now[boardIndex(i, whiteBottom)];
      return is && !d.feats[i].empty ? [makeTemplate(d.feats[i], is.toLowerCase() as PieceType, d.scale)] : [];
    });
    if (learned.length) learnTemplates(learned).catch((e) => setError(`Couldn't save what was learned: ${e.message}`));
    setEditing(false);
    showShot({ ...shot, placement, whiteBottom, checked: true });
  }

  // Screenshots straight from the clipboard (Win+Shift+S, then Ctrl+V).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) {
        e.preventDefault();
        checkImage(file);
      }
    };
    addEventListener('paste', onPaste);
    return () => removeEventListener('paste', onPaste);
  });

  const selected = data.repertoires.find((r) => r.id === data.repId);
  const rep = color && selected?.color !== color ? noRep(color) : selected;

  return (
    <main className="main">
      <div className="snap-head">
        <a className="muted small" href="#games">
          ← My games
        </a>
        <h1>Review a game</h1>
        <p className="lede">
          Finished a practice game against a bot? Drop a screenshot of the final opening position, or paste the PGN, and see where you matched
          theory.
        </p>
      </div>

      <section className="snap-input">
        <button
          type="button"
          className={`dropzone ${over ? 'over' : ''}`}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const file = e.dataTransfer.files[0];
            if (file) checkImage(file);
          }}
        >
          <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#C6FF3D" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="12" cy="12" r="3.5" />
            <path d="M8 5l1.5-2h5L16 5" />
          </svg>
          <span className="dropzone-title">{busy ? 'Reading the board…' : 'Drop a screenshot or click to upload'}</span>
          <span className="dropzone-sub">PNG or JPG · or paste one with Ctrl+V · board is detected automatically</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) checkImage(file);
          }}
        />
        <label htmlFor="game" className="field-label">
          Or paste PGN / move list
        </label>
        <textarea id="game" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d4 exd4 6.Nxd4" />
        <div className="controls">
          <button type="button" className="btn primary" onClick={() => checkText()} disabled={!text.trim()}>
            Check my opening
          </button>
          <span className="hint small">For finished practice games.</span>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="snap-report" aria-live="polite">
        {!source ? (
          <div className="panel empty-report">Your opening report shows up here.</div>
        ) : source.shot && editing ? (
          <FixBoard shot={source.shot} onDone={(p, wb) => fixed(source.shot!, p, wb)} onCancel={() => setEditing(false)} />
        ) : source.sans && rep ? (
          <GameReport
            key={source.sans.join(' ')}
            {...props}
            rep={rep}
            sans={source.sans}
            shot={source.shot}
            onFix={() => setEditing(true)}
          />
        ) : source.shot ? (
          <PositionReport
            {...props}
            shot={source.shot}
            onFix={() => setEditing(true)}
            onTurn={() => setSource({ ...source, shot: { ...source.shot!, turn: source.shot!.turn === 'w' ? 'b' : 'w' } })}
          />
        ) : (
          <div className="panel empty-report">Create a repertoire first, then check games against it.</div>
        )}
      </section>
    </main>
  );
}

// Stand-in when none of your repertoires is for the side you played: book status then comes from the masters only.
const noRep = (color: 'w' | 'b'): Repertoire => ({ id: '', name: 'No repertoire', eco: '', color, ideas: '', lines: [], notes: {} });

// ---- Board pieces of the report ----

const squareKey = (b: number) => ('abcdefgh'[b % 8] + (8 - Math.floor(b / 8))) as Key;

function shotConfig(shot: Shot): Config {
  const unsure = shot.detected.unsure.flatMap((u, i) => (u && !shot.checked ? [[squareKey(boardIndex(i, shot.whiteBottom)), 'unsure'] as [Key, string]] : []));
  return {
    fen: shot.placement,
    orientation: shot.whiteBottom ? 'white' : 'black',
    viewOnly: true,
    coordinates: false,
    lastMove: undefined,
    highlight: { custom: new Map(unsure) },
    drawable: { autoShapes: [] },
  };
}

function ShotBoard({ shot, onFix, children }: { shot: Shot; onFix: () => void; children?: ReactNode }) {
  const config = useMemo(() => shotConfig(shot), [shot]);
  const n = shot.detected.unsure.filter(Boolean).length;
  return (
    <div className="report-board">
      <Board config={config} />
      <span className="mono muted small">
        {shot.checked
          ? 'Position checked by you'
          : `Detected position · confidence ${Math.round(shot.detected.confidence * 100)}%${n ? ` · ${n} square${n > 1 ? 's' : ''} to check` : ''}`}
      </span>
      <div className="controls">
        <button type="button" className="btn small-btn" onClick={onFix}>
          Fix squares
        </button>
        {children}
      </div>
    </div>
  );
}

function FixBoard({ shot, onDone, onCancel }: { shot: Shot; onDone: (placement: string, whiteBottom: boolean) => void; onCancel: () => void }) {
  const api = useRef<Api | null>(null);
  const [whiteBottom, setWhiteBottom] = useState(shot.whiteBottom);
  const [placement, setPlacement] = useState(shot.placement);
  const config = useMemo<Config>(
    () => ({
      ...shotConfig({ ...shot, whiteBottom, placement }),
      viewOnly: false,
      coordinates: true,
      movable: { free: true, color: 'both', dests: new Map() },
      draggable: { deleteOnDropOff: true },
    }),
    [shot, whiteBottom, placement],
  );

  // Same picture, other side at the bottom: the board turns 180° and so does the view, so nothing moves on screen.
  function turnAround() {
    setPlacement(toPlacement(fromPlacement(api.current!.getFen()).reverse(), true));
    setWhiteBottom((w) => !w);
  }

  return (
    <div className="panel">
      <span className="panel-title">Fix the detected position</span>
      <p className="muted small">
        Drag pieces to move them, off the board to remove, and in from the trays to add. Squares ringed in orange were hard to read. When
        you press Done, the reader learns your piece set from this board, so the next screenshot reads better.
      </p>
      <div className="fix-board">
        <Board config={config} apiRef={api} />
      </div>
      <SpareTrays apiRef={api} />
      <div className="controls">
        <button type="button" className="btn primary" onClick={() => onDone(api.current!.getFen(), whiteBottom)}>
          Done
        </button>
        <button type="button" className="btn" onClick={turnAround}>
          {whiteBottom ? 'White' : 'Black'} at the bottom
        </button>
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// ---- Report for a known move sequence ----

const GRADES: [Grade, string, [string, string]][] = [
  ['Brilliant', 'brill', ['brilliant', 'brilliant']],
  ['Great', 'great', ['great move', 'great moves']],
  ['Best', 'best', ['best move', 'best moves']],
  ['Excellent', 'good', ['excellent', 'excellent']],
  ['Good', 'good', ['good', 'good']],
  ['Inaccuracy', 'warn', ['inaccuracy', 'inaccuracies']],
  ['Mistake', 'warn', ['mistake', 'mistakes']],
  ['Blunder', 'bad', ['blunder', 'blunders']],
];
const GRADE_CLASS = Object.fromEntries(GRADES.map(([g, c]) => [g, c])) as Record<Grade, string>;
const isError = (g: Grade | null) => g === 'Inaccuracy' || g === 'Mistake' || g === 'Blunder';
const plural = (n: number, [one, many]: [string, string]) => `${n} ${n === 1 ? one : many}`;
const zero = { white: 0, draws: 0, black: 0 };

function GameReport({ rep, sans, shot, data, actions, onDrill, onFix, ...engineProps }: Props & { rep: Repertoire; sans: string[]; shot?: Shot; onFix: () => void }) {
  // Masters book, position by position until the game leaves it. Sequential: lichess asks for one request at a time.
  const [masters, setMasters] = useState<{ list: ExplorerData[]; done: boolean; error?: string }>({ list: [], done: false });
  useEffect(() => {
    const ctrl = new AbortController();
    (async () => {
      const list: ExplorerData[] = [];
      try {
        for (const r of rows(undefined, sans)) {
          const d = await fetchMasters(r.fenBefore, ctrl.signal);
          list.push(d);
          setMasters({ list: [...list], done: false });
          if (!isBook({ ...r, masters: games(d.moves.find((m) => m.san === r.san) ?? zero) })) break; // later positions are past the book
        }
        setMasters({ list, done: true });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setMasters({ list, done: true, error: (e as Error).message });
      }
    })();
    return () => ctrl.abort();
  }, [sans]);

  const rs: Row[] = useMemo(
    () =>
      rows(rep, sans).map((r, i) => {
        const d = masters.list[i];
        return d ? { ...r, masters: games(d.moves.find((m) => m.san === r.san) ?? zero) } : r;
      }),
    [rep, sans, masters.list],
  );
  const exit = masters.done ? exitOf(rs) : undefined;
  const fens = useMemo(() => {
    const c = new Chess();
    return [c.fen(), ...rs.map((r) => (c.move(r.san), c.fen()))];
  }, [rs]);
  const opening = masters.list.map((d) => d.opening).filter(Boolean).at(-1);

  // Stockfish: every position of the game (for accuracy too), started at once rather than after the masters lookups;
  // then book move vs yours where you left your repertoire.
  const bookSan = exit?.kind === 'left-rep' ? exit.row.repMoves![0] : undefined;
  const bookUci = bookSan && uciOf(exit!.row.fenBefore, bookSan);
  const jobs = useMemo(() => {
    const out: Search[] = fens.filter((f) => !new Chess(f).isGameOver()).map((fen) => ({ fen, depth: EVAL_DEPTH }));
    if (exit && bookUci) out.push({ fen: exit.row.fenBefore, moves: [bookUci, exit.row.uci], depth: COMPARE_DEPTH });
    return out;
  }, [fens, exit, bookUci]);
  const [results, setResults] = useState(new Map<string, PvLine[]>());
  const next = jobs.find((j) => !results.has(searchKey(j)));
  useSearch(engineProps, next ?? null);
  const st = engineProps.engineState;
  const nextKey = next && searchKey(next);
  useEffect(() => {
    if (nextKey && st?.status === 'done' && st.key === nextKey) setResults((m) => new Map(m).set(nextKey, st.lines.filter(Boolean)));
  }, [st, nextKey]);

  const evalAt = (i: number): Score | undefined => {
    const c = new Chess(fens[i]);
    if (c.isCheckmate()) return { cp: c.turn() === 'w' ? -100000 : 100000 };
    if (c.isGameOver()) return { cp: 0 };
    const l = results.get(searchKey({ fen: fens[i], depth: EVAL_DEPTH }))?.[0];
    return l && forWhite(l.score, c.turn());
  };
  const linesAt = (i: number) => results.get(searchKey({ fen: fens[i], depth: EVAL_DEPTH }));
  const bestAt = (i: number) => linesAt(i)?.[0];
  const mover = (r: Row) => (r.ply % 2 ? 'b' : 'w');
  const sacrifices = useMemo(() => rs.map((r) => (hangs(r.fenBefore, r.san)?.gain ?? 0) >= 2), [rs]);
  const grades: (Grade | null)[] = rs.map((r, i) => {
    if (isBook(r)) return null;
    const [a, b] = [evalAt(i), evalAt(i + 1)];
    const second = linesAt(i)?.[1];
    return a && b
      ? grade({ before: a, after: b, second: second && forWhite(second.score, mover(r)), mover: mover(r), best: bestAt(i)?.pv[0] === r.uci, sacrifice: sacrifices[i] })
      : null;
  });
  // Accuracy per side once every position is in.
  const evalsDone = !next || next.moves;
  const acc = (mine: boolean) =>
    sideAccuracy(sans, mine === (rep.color === 'w') ? 'w' : 'b', (fen) => results.get(searchKey({ fen, depth: EVAL_DEPTH }))?.[0]?.score);
  const [youAcc, themAcc] = evalsDone ? [acc(true), acc(false)] : [];
  useEffect(() => {
    if (youAcc != null) saveAccuracy(sans, rep.color, youAcc); // shown in My games
  }, [youAcc, sans, rep.color]);
  // Beginner traps and the best-known gambits the game allowed you and you passed up.
  const missed = useMemo(
    () => missedChances(chanceReps(data.repertoires), sans, rep.color),
    [data.repertoires, sans, rep.color],
  );
  // Your mistakes and blunders, for "Retry your mistakes".
  const misses = evalsDone ? rs.flatMap((r, i) => (r.mine && (grades[i] === 'Mistake' || grades[i] === 'Blunder') && linesAt(i)?.length ? [i] : [])) : [];
  const yourBook = rs.filter((r) => r.mine && isBook(r) && (!exit || r.ply < exit.row.ply)).length;
  const yourGrades = rs.flatMap((r, i) => (r.mine && grades[i] ? [grades[i]!] : []));
  const line = closestLine(rep, sans);
  const compare = exit && bookUci ? results.get(searchKey(jobs.at(-1)!)) : undefined;

  // Board: where the game left theory, with the move that left it in orange and the repertoire move in lime.
  const shown = exit ? exit.row.ply + 1 : rs.length;
  const pgnConfig = useMemo<Config>(() => {
    const r = exit?.row ?? rs.at(-1);
    const last = r && ([r.uci.slice(0, 2), r.uci.slice(2, 4)] as Key[]);
    return {
      fen: fens[shown],
      orientation: rep.color === 'w' ? 'white' : 'black',
      viewOnly: true,
      coordinates: false,
      lastMove: exit ? undefined : last,
      highlight: { custom: new Map(exit && last ? last.map((k) => [k, 'miss'] as [Key, string]) : []) },
      drawable: { autoShapes: bookUci ? [{ orig: bookUci.slice(0, 2) as Key, dest: bookUci.slice(2, 4) as Key, brush: 'lime' }] : [] },
    };
  }, [fens, shown, exit, bookUci, rep.color, rs]);

  const headline = !masters.done
    ? 'Checking the opening…'
    : !exit
      ? 'Every move was book'
      : exit.kind === 'they-left-book'
        ? `${sideName(mover(exit.row))} left book on move ${Math.floor(exit.row.ply / 2) + 1}`
        : `You left ${exit.kind === 'left-rep' ? 'your repertoire' : 'book'} on move ${Math.floor(exit.row.ply / 2) + 1}`;

  return (
    <>
      <div className="panel report-card">
        {shot ? (
          <ShotBoard shot={shot} onFix={onFix} />
        ) : (
          <div className="report-board">
            <Board config={pgnConfig} />
            <span className="mono muted small">
              {exit ? `Position after ${moveLabel(exit.row.ply, exit.row.san)}` : `Position after ${moveLabel(rs.length - 1, rs.at(-1)!.san)}`}
            </span>
          </div>
        )}
        <div className="report-summary">
          <span className="kicker">{opening ? `${opening.eco} · ${opening.name.toUpperCase()}` : `${rep.eco} · ${rep.name.toUpperCase()}`}</span>
          <span className="headline">{headline}</span>
          {exit && <ExitStory exit={exit} rep={rep} masters={masters.list} compare={compare} bestAt={bestAt} fens={fens} />}
          {masters.error && <p className="muted small">Masters database: {masters.error} Book status uses your repertoire only.</p>}
          <div className="chips">
            <span className="stat book">{plural(yourBook, ['book move', 'book moves'])}</span>
            {GRADES.map(([g, cls, words]) => {
              const n = yourGrades.filter((x) => x === g).length;
              return n ? (
                <span key={g} className={`stat ${cls}`}>
                  {plural(n, words)}
                </span>
              ) : null;
            })}
            {next && <span className="stat">Stockfish {jobs.indexOf(next) + 1}/{jobs.length}…</span>}
          </div>
          {youAcc != null && (
            <p className="accuracy">
              Accuracy: <strong className="mono">you {youAcc.toFixed(1)}</strong>
              {themAcc != null && <span className="mono muted"> · opponent {themAcc.toFixed(1)}</span>}
              <br />
              <span title="The rating of a typical player who plays with this accuracy (rough: one game is a small sample)">
                Game rating: <strong className="mono">you ~{gameRating(youAcc)}</strong>
                {themAcc != null && <span className="mono muted"> · opponent ~{gameRating(themAcc)}</span>}
              </span>
            </p>
          )}
          <div className="controls">
            {line && (
              <button type="button" className="btn primary" onClick={() => onDrill(line.id)}>
                Drill this line
              </button>
            )}
            <RepSelect data={data} actions={actions} />
          </div>
          {line && <span className="muted small">Closest line: {line.name}</span>}
          {missed.length > 0 && (
            <div className="missed">
              <span className="panel-title">Missed chances</span>
              {missed.map((m) => (
                <p key={m.rep.id} className="small">
                  Move {Math.floor(m.ply / 2) + 1}: <strong className="mono">{m.san}</strong> would have started{' '}
                  {m.rep.folder ? 'the trap' : `gambit #${m.rep.rank},`} <strong>{m.rep.name}</strong>. You played{' '}
                  <span className="mono">{sans[m.ply]}</span>.{' '}
                  <button type="button" className="btn small-btn" onClick={() => (actions.selectRep(m.rep.id), onDrill(m.line.id))}>
                    Drill it
                  </button>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {misses.length > 0 && <RetryMistakes key={misses.join()} rs={rs} fens={fens} misses={misses} linesAt={linesAt} grades={grades} />}

      <div className="panel">
        <div className="panel-head">
          <span className="panel-title">Move by move</span>
        </div>
        {rs.map((r, i) => (
          <MoveRow key={i} r={r} rep={rep} masters={masters.list[i]} grade={grades[i]} best={isError(grades[i]) ? bestAt(i) : undefined} />
        ))}
      </div>
    </>
  );
}

// "Retry your mistakes": for each of your mistakes and blunders, the opponent's move that led there is played again,
// then you look for the best move. Any move Stockfish rates as good as its best (within 2% win chance) counts.
function RetryMistakes({ rs, fens, misses, linesAt, grades }: { rs: Row[]; fens: string[]; misses: number[]; linesAt: (i: number) => PvLine[] | undefined; grades: (Grade | null)[] }) {
  const [k, setK] = useState(0);
  const [tried, setTried] = useState<{ san: string; ok: boolean; fen: string; last: Key[] } | null>(null);
  const [reveal, setReveal] = useState(false);
  const [shown, setShown] = useState(false); // false: the position before the opponent's move, for the replay
  const i = misses[k];
  const r = rs[i];
  const side = r.ply % 2 ? 'b' : 'w';
  const lines = linesAt(i) ?? [];
  const best = lines[0];
  const bestSan = best && pvToSan(fens[i], best.pv.slice(0, 1))[0];
  const prev = i > 0 ? rs[i - 1] : undefined;

  useEffect(() => {
    setShown(false);
    const t = setTimeout(() => setShown(true), 600);
    return () => clearTimeout(t);
  }, [k]);

  function go(to: number) {
    setK(to);
    setTried(null);
    setReveal(false);
  }

  function onMove(orig: Key, dest: Key) {
    const m = new Chess(fens[i]).move({ from: orig, to: dest, promotion: 'q' });
    const uci = m.from + m.to + (m.promotion ?? '');
    const wp = (l: PvLine) => moveAccuracy(forWhite(best.score, side), forWhite(l.score, side), side);
    const line = lines.find((l) => l.pv[0] === uci);
    const ok = uci === best.pv[0] || (!!line && wp(line) >= 90);
    setTried({ san: m.san, ok, fen: ok ? m.after : fens[i], last: [orig, dest] });
  }

  const config = useMemo<Config>(() => {
    const fen = tried?.ok ? tried.fen : shown || !prev ? fens[i] : fens[i - 1];
    const chess = new Chess(fen);
    const mine = shown && !tried?.ok;
    const shapes = reveal && best ? [{ orig: best.pv[0].slice(0, 2) as Key, dest: best.pv[0].slice(2, 4) as Key, brush: 'lime' }] : [];
    return {
      fen,
      orientation: side === 'w' ? 'white' : 'black',
      turnColor: chess.turn() === 'w' ? 'white' : 'black',
      lastMove: tried?.ok ? tried.last : shown && prev ? ([prev.uci.slice(0, 2), prev.uci.slice(2, 4)] as Key[]) : undefined,
      check: chess.inCheck(),
      viewOnly: false,
      movable: { free: false, color: mine ? (side === 'w' ? 'white' : 'black') : undefined, dests: mine ? dests(chess) : new Map(), events: { after: onMove } },
      drawable: { autoShapes: shapes },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, shown, tried, reveal]);

  return (
    <div className="panel retry">
      <div className="panel-head">
        <span className="panel-title">
          Retry your mistakes · {k + 1} of {misses.length}
        </span>
      </div>
      <div className="retry-body">
        <div className="report-board">
          <Board key={i} config={config} />
        </div>
        <div className="retry-side">
          <p>
            {prev ? `After ${moveLabel(i - 1, prev.san)}, you` : 'You'} played <strong className="mono">{moveLabel(i, r.san)}</strong> ({grades[i]?.toLowerCase()}).
            Find a better move.
          </p>
          {tried &&
            (tried.ok ? (
              <p className="ok">✓ {tried.san} is the best move here.</p>
            ) : (
              <p className="warn-text">{tried.san} isn't the best. Try again.</p>
            ))}
          {reveal && bestSan && <p>Best: <strong className="mono">{bestSan}</strong></p>}
          <div className="controls">
            {tried && !tried.ok && (
              <button type="button" className="btn" onClick={() => setTried(null)}>
                Try again
              </button>
            )}
            {!reveal && (
              <button type="button" className="btn ghost" onClick={() => setReveal(true)}>
                Show the best move
              </button>
            )}
            {k + 1 < misses.length && (
              <button type="button" className="btn primary" onClick={() => go(k + 1)}>
                Next mistake
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function uciOf(fen: string, san: string): string {
  const m = new Chess(fen).move(san);
  return m.from + m.to + (m.promotion ?? '');
}

// Why the game left theory, from stored notes, the books, heuristics and Stockfish. Nothing invented.
function ExitStory({
  exit,
  rep,
  masters,
  compare,
  bestAt,
  fens,
}: {
  exit: NonNullable<ReturnType<typeof exitOf>>;
  rep: Repertoire;
  masters: ExplorerData[];
  compare?: PvLine[];
  bestAt: (i: number) => PvLine | undefined;
  fens: string[];
}) {
  const r = exit.row;
  const label = moveLabel(r.ply, r.san);
  const d = masters[r.ply];
  const top = d?.moves[0];
  const facts = explainMove(r.fenBefore, r.san);
  const own = noteFor(rep, r.fenBefore, r.san);
  const turn = r.fenBefore.split(' ')[1] as 'w' | 'b';
  const fmt = (l: PvLine, t: 'w' | 'b') => formatScore(forWhite(l.score, t));
  const out: string[] = [];

  if (exit.kind === 'left-rep') {
    const book = r.repMoves![0];
    const note = noteFor(rep, r.fenBefore, book);
    out.push(`Your ${rep.name} plays ${moveLabel(r.ply, book)} here.${note ? ` ${note}` : ''}`);
    if (own) out.push(own);
    out.push(...facts);
    const b = compare?.find((l) => l.pv[0] === uciOf(r.fenBefore, book));
    const y = compare?.find((l) => l.pv[0] === r.uci);
    if (b && y) out.push(`Stockfish (depth ${Math.min(b.depth, y.depth)}): ${moveLabel(r.ply, book)} ${fmt(b, turn)} · ${label} ${fmt(y, turn)}.`);
  } else {
    const n = r.masters ?? 0;
    out.push(n ? `${label} was played in only ${n} masters game${n > 1 ? 's' : ''}.` : `${label} isn't in the masters database.`);
    if (top) out.push(`Masters mostly played ${moveLabel(r.ply, top.san)} here (${games(top).toLocaleString()} games).`);
    if (own) out.push(own);
    if (exit.kind === 'left-book') {
      out.push(...facts);
      const best = bestAt(r.ply);
      if (best) out.push(`Stockfish prefers ${pvToSan(fens[r.ply], best.pv, 1)} (${fmt(best, turn)}).`);
    } else {
      const reply = bestAt(r.ply + 1);
      if (reply) out.push(`Stockfish's best reply: ${pvToSan(fens[r.ply + 1], reply.pv, 1)} (${fmt(reply, turn === 'w' ? 'b' : 'w')}).`);
    }
  }
  return (
    <>
      {out.map((t) => (
        <p key={t} className="muted">
          {t}
        </p>
      ))}
    </>
  );
}

function MoveRow({ r, rep, masters, grade: v, best }: { r: Row; rep: Repertoire; masters?: ExplorerData; grade: Grade | null; best?: PvLine }) {
  const offRep = r.repMoves && !inRep(r);
  const tag = isBook(r) && !(r.mine && offRep) ? ['Book', 'book'] : r.mine && offRep ? ['Off your line', 'warn'] : ['Out of book', 'out'];
  const total = masters ? games(masters) : 0;
  const notes = [
    noteFor(rep, r.fenBefore, r.san),
    offRep && r.mine && `Your line: ${moveLabel(r.ply, r.repMoves![0])}.`,
    offRep && !r.mine && 'Not covered by your repertoire.',
    r.masters ? `Masters: ${Math.round((100 * r.masters) / (total || 1))}% · ${r.masters.toLocaleString()} games.` : r.masters === 0 && 'Not in masters games.',
    v && best && `Best was ${pvToSan(r.fenBefore, best.pv, 1)}.`,
  ].filter(Boolean);
  return (
    <div className="row-item">
      <span className="move">{moveLabel(r.ply, r.san)}</span>
      {!(v && tag[1] === 'out') && <span className={`tag ${tag[1]}`}>{tag[0]}</span>}
      {v && <span className={`tag ${GRADE_CLASS[v]}`}>{v}</span>}
      <span className="note">{notes.join(' ')}</span>
    </div>
  );
}

// ---- Report for a screenshot that isn't on any repertoire line ----

function PositionReport({ shot, onFix, onTurn, ...engineProps }: Props & { shot: Shot; onFix: () => void; onTurn: () => void }) {
  const fen = editorFen(shot.placement, shot.turn);
  const err = positionError(fen);
  const masters = useMasters(err ? null : fen);
  const lines = useSearch(engineProps, err ? null : { fen, depth: 22 });
  const d = masters.data;
  const n = d ? games(d) : 0;
  return (
    <>
      <div className="panel report-card">
        <ShotBoard shot={shot} onFix={onFix}>
          <button type="button" className="btn small-btn" onClick={onTurn}>
            {sideName(shot.turn)} to move
          </button>
        </ShotBoard>
        <div className="report-summary">
          <span className="kicker">{d?.opening ? `${d.opening.eco} · ${d.opening.name.toUpperCase()}` : 'POSITION ONLY'}</span>
          <span className="headline">Not on your repertoire lines</span>
          <p className="muted">
            This board isn't on any of your lines or within three moves of one, so the moves that led here are unknown. Paste the PGN for a
            move-by-move report.
          </p>
          {err ? (
            <p className="error">Fix the position first: {err}.</p>
          ) : (
            <p className="muted">
              {masters.error ? `Masters database: ${masters.error}` : !d ? 'Checking the masters database…' : n ? `Masters reached this position in ${n.toLocaleString()} game${n === 1 ? '' : 's'}.` : 'Masters never reached this position.'}
            </p>
          )}
        </div>
      </div>
      {!err && (
        <EnginePanel status={engineStatus(engineProps.engineState, lines)}>
          <EngineLines fen={fen} lines={lines} />
        </EnginePanel>
      )}
    </>
  );
}
