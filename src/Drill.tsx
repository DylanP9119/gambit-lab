import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { Key } from 'chessground/types';
import { Board } from './Board.tsx';
import { forWhite, formatScore, type PvLine, type Score } from './uci.ts';
import { isOwn, noteFor, type Repertoire } from './repertoire.ts';
import { pickNext, dueCount } from './srs.ts';
import { explainMove } from './mistakes.ts';
import type { Data, Actions } from './store.ts';
import { moveSfx, sfx } from './sound.ts';
import { Confetti, EnginePanel, EngineLines, EvalBar, MoveList, dests, engineStatus, moveLabel, sideName, useSearch, type EngineProps } from './ui.tsx';

const MISS_DEPTH = 20;
const OPPONENT_DELAY = 500;

interface Miss {
  san: string;
  uci: string;
  bookUci: string;
  bookFrom: Key;
  bookTo: Key;
  from: Key;
  to: Key;
  fenBefore: string;
  fenAfter: string;
}

const toCp = (s: Score) => ('mate' in s ? (s.mate > 0 ? 10000 - s.mate : -10000 - s.mate) : s.cp);

export function Drill(props: EngineProps & { data: Data; actions: Actions; startLine?: string | null }) {
  const { data, actions } = props;
  const rep = data.repertoires.find((r) => r.id === data.repId);
  if (!rep || !rep.lines.length) {
    return (
      <main className="main">
        <section className="left">
          <h1>Nothing to drill</h1>
          <p className="muted">
            {rep ? `“${rep.name}” has no lines yet.` : 'No repertoire selected.'} Add lines in <a href="#repertoires">Repertoires</a> or from
            the <a href="#explore">Explore tree</a>.
          </p>
        </section>
      </main>
    );
  }
  return <DrillRep key={rep.id} {...props} rep={rep} />;
}

function DrillRep({ rep, data, actions, startLine, ...engineProps }: EngineProps & { data: Data; actions: Actions; rep: Repertoire; startLine?: string | null }) {
  const [lineId, setLineId] = useState(() =>
    startLine && rep.lines.some((l) => l.id === startLine) ? startLine : pickNext(rep.lines, data.cards, Date.now())!.line.id,
  );
  const [ply, setPly] = useState(0);
  const [phase, setPhase] = useState<'play' | 'miss' | 'done'>('play');
  const [mistakes, setMistakes] = useState(0);
  const [miss, setMiss] = useState<Miss | null>(null);
  const [good, setGood] = useState<{ label: string; note?: string } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [flash, setFlash] = useState<'' | 'flash' | 'glow'>('');
  const cgApi = useRef<Api | null>(null);

  const line = rep.lines.find((l) => l.id === lineId) ?? rep.lines[0];
  const now = Date.now();
  const due = dueCount(rep.lines, data.cards, now);
  const user = rep.color;
  const userTurn = (p: number) => (p % 2 === 0) === (user === 'w');

  // Position after each ply, with the move that led there.
  const steps = useMemo(() => {
    const c = new Chess();
    const out: { fen: string; last?: Key[] }[] = [{ fen: c.fen() }];
    for (const san of line.moves) {
      const m = c.move(san);
      out.push({ fen: c.fen(), last: [m.from as Key, m.to as Key] });
    }
    return out;
  }, [line]);

  const n = line.moves.length;
  const fen = steps[ply].fen;

  // Opponent replies by itself; reaching the end finishes the line.
  useEffect(() => {
    if (phase !== 'play') return;
    if (ply >= n) {
      actions.finishLine(line.id, mistakes);
      if (mistakes === 0) sfx('perfect');
      setPhase('done');
      return;
    }
    if (userTurn(ply)) return;
    const t = setTimeout(() => {
      moveSfx(line.moves[ply]);
      setPly((p) => p + 1);
    }, OPPONENT_DELAY);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, ply, lineId]);

  function start(id: string) {
    setLineId(id);
    setPly(0);
    setPhase('play');
    setMistakes(0);
    setMiss(null);
    setGood(null);
  }

  // Board glow: lime for a book move, orange flash for a miss.
  function pulse(kind: 'flash' | 'glow') {
    setFlash(kind);
    setTimeout(() => setFlash(''), 700);
  }

  function onMove(orig: Key, dest: Key) {
    const c = new Chess(fen);
    let m;
    try {
      m = c.move({ from: orig, to: dest, promotion: 'q' });
    } catch {
      cgApi.current?.set({ fen });
      return;
    }
    const book = line.moves[ply];
    if (m.san === book) {
      actions.tally(rep.id, true);
      setGood({ label: moveLabel(ply, m.san), note: noteFor(rep, fen, m.san) });
      sfx('good');
      pulse('glow');
      setPly(ply + 1);
      return;
    }
    actions.tally(rep.id, false);
    const b = new Chess(fen).move(book);
    setMistakes((x) => x + 1);
    setGood(null);
    setMiss({
      san: m.san,
      uci: m.from + m.to + (m.promotion ?? ''),
      bookUci: b.from + b.to + (b.promotion ?? ''),
      bookFrom: b.from as Key,
      bookTo: b.to as Key,
      from: orig,
      to: dest,
      fenBefore: fen,
      fenAfter: c.fen(),
    });
    setPhase('miss');
    sfx('miss');
    pulse('flash');
  }

  // Engine: eval only while playing (lines hidden), book vs your move after a miss, full lines when done.
  const search =
    phase === 'miss' && miss
      ? { fen: miss.fenBefore, moves: [miss.bookUci, miss.uci], depth: MISS_DEPTH }
      : { fen: phase === 'done' ? steps[n].fen : fen };
  const lines = useSearch(engineProps, new Chess(search.fen).isGameOver() ? null : search);
  const searchFen = search.fen;
  const top = lines[0];
  const turnOf = (f: string) => f.split(' ')[1] as 'w' | 'b';

  const config = useMemo<Config>(() => {
    const orientation = (user === 'w') !== flipped ? 'white' : 'black';
    if (phase === 'miss' && miss) {
      return {
        fen: miss.fenAfter,
        orientation,
        lastMove: undefined, // the orange "miss" squares mark it instead
        check: false,
        movable: { color: undefined, dests: new Map() },
        highlight: { custom: new Map([[miss.from, 'miss'], [miss.to, 'miss'], [miss.bookTo, 'book']]) },
        drawable: { autoShapes: [{ orig: miss.bookFrom, dest: miss.bookTo, brush: 'lime' }] },
      };
    }
    const chess = new Chess(fen);
    const mine = phase === 'play' && ply < n && userTurn(ply);
    return {
      fen,
      orientation,
      turnColor: chess.turn() === 'w' ? 'white' : 'black',
      lastMove: steps[ply].last,
      check: chess.inCheck(),
      movable: { free: false, color: mine ? (user === 'w' ? 'white' : 'black') : undefined, dests: mine ? dests(chess) : new Map(), events: { after: onMove } },
      highlight: { custom: new Map() },
      drawable: { autoShapes: [] },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, miss, fen, flipped, ply, lineId]);

  // Eval loss of your move against the book move, from your side, once both lines are in.
  const bookLine = lines.find((l) => l.pv[0] === miss?.bookUci);
  const yourLine = lines.find((l) => l.pv[0] === miss?.uci);
  const loss = bookLine && yourLine ? toCp(bookLine.score) - toCp(yourLine.score) : null;
  const facts = miss ? explainMove(miss.fenBefore, miss.san) : [];
  const missNote = miss && noteFor(rep, miss.fenBefore, miss.san);
  const bookSan = line.moves[ply];
  const bookNote = miss && noteFor(rep, miss.fenBefore, bookSan);

  const stats = data.stats[rep.id];
  const accuracy = stats && stats.right + stats.wrong ? Math.round((100 * stats.right) / (stats.right + stats.wrong)) : null;
  const next = pickNext(rep.lines, data.cards, now, line.id);
  const card = data.cards[line.id];
  const lastOpp = ply > 0 && !userTurn(ply - 1) ? moveLabel(ply - 1, line.moves[ply - 1]) : null;

  return (
    <main className="main">
      <section className="left">
        <div className="titlebar">
          <div className="titles">
            <span className="kicker">
              {rep.eco} · {rep.name.toUpperCase()} · YOU PLAY {sideName(user).toUpperCase()}
            </span>
            <h1>{line.name}</h1>
          </div>
          <div className="title-side">
            <RepSelect data={data} actions={actions} />
            <span className="muted small">
              Line {rep.lines.indexOf(line) + 1} of {rep.lines.length} · {due} due{accuracy != null && ` · ${accuracy}% accuracy`}
            </span>
          </div>
        </div>

        <div className="board-row">
          <EvalBar
            score={
              phase === 'miss' && miss
                ? yourLine && forWhite(yourLine.score, turnOf(miss.fenBefore))
                : top && forWhite(top.score, turnOf(searchFen))
            }
            flipped={(user === 'w') === flipped}
          />
          <Board config={config} apiRef={cgApi} className={flash} />
          {phase === 'done' && mistakes === 0 && <Confetti key={line.id} />}
        </div>

        <div className="controls">
          <button type="button" className="btn" onClick={() => start(line.id)}>
            Restart line
          </button>
          <button type="button" className="btn" onClick={() => next && start(next.line.id)} disabled={!next}>
            Next line
          </button>
          <button type="button" className="btn ghost" onClick={() => setFlipped((f) => !f)}>
            Flip board
          </button>
        </div>
      </section>

      <aside className="right">
        {phase === 'miss' && miss && (
          <div className="card miss" role="alert">
            <div className="card-head">
              <span className="card-title">Off book: {moveLabel(ply, miss.san)}</span>
              <span className="mono loss">{loss == null ? '…' : formatScore({ cp: -loss })}</span>
            </div>
            {missNote && <p>{missNote}</p>}
            <p>
              Book move: <strong className="mono">{moveLabel(ply, bookSan)}</strong>
              {bookNote ? `. ${bookNote}` : '.'}
            </p>
            {facts.map((f) => (
              <p key={f}>{f}</p>
            ))}
            <EngineFacts bookLine={bookLine} yourLine={yourLine} fen={miss.fenBefore} />
            <button type="button" className="btn orange" onClick={() => { setPhase('play'); setMiss(null); }}>
              Try again
            </button>
          </div>
        )}
        {phase === 'play' && (
          <div className="card ready">
            <span className="card-title">{userTurn(ply) ? `Your move, ${sideName(user)}` : `${sideName(user === 'w' ? 'b' : 'w')} to move…`}</span>
            {good && (
              <p>
                <span className="ok">Book move ✓ {good.label}</span>
                {good.note && ` ${good.note}`}
              </p>
            )}
            {lastOpp && userTurn(ply) && <p>{sideName(user === 'w' ? 'b' : 'w')} played {lastOpp}.</p>}
            {ply === 0 && userTurn(0) && <p>Play the first move of this line from memory.</p>}
          </div>
        )}
        {phase === 'done' && (
          <div className="card ready">
            <span className="card-title">{mistakes === 0 ? 'Perfect line ✓' : `Line done with ${mistakes} mistake${mistakes > 1 ? 's' : ''}`}</span>
            {good?.note && (
              <p>
                <span className="ok">{good.label}</span> {good.note}
              </p>
            )}
            <p>{card ? `Next review ${relDays(card.due - now)}.` : ''}</p>
            {next && (
              <button type="button" className="btn primary" onClick={() => start(next.line.id)}>
                {next.due ? 'Next line' : 'Practise ahead'}: {next.line.name}
              </button>
            )}
          </div>
        )}

        <EnginePanel status={engineStatus(engineProps.engineState, lines)}>
          {phase === 'play' ? (
            <p className="muted">Lines are hidden while you drill. They appear after a mistake and when the line is done.</p>
          ) : phase === 'miss' && miss ? (
            <EngineLines fen={miss.fenBefore} lines={lines} tags={{ [miss.bookUci]: 'book', [miss.uci]: 'yours' }} />
          ) : (
            <EngineLines fen={steps[n].fen} lines={lines} />
          )}
        </EnginePanel>

        <div className="panel">
          <span className="panel-title">Moves</span>
          <MoveList sans={line.moves.slice(0, ply)} pending={phase !== 'done' && userTurn(ply) && ply < n} />
        </div>

        {rep.ideas && (
          <div className="panel">
            <span className="panel-title">Key ideas in this repertoire</span>
            <p className="muted">{rep.ideas}</p>
          </div>
        )}
      </aside>
    </main>
  );
}

function EngineFacts({ bookLine, yourLine, fen }: { bookLine?: PvLine; yourLine?: PvLine; fen: string }) {
  if (!bookLine || !yourLine) return <p className="small">Stockfish is comparing the two moves…</p>;
  const turn = fen.split(' ')[1] as 'w' | 'b';
  const fmt = (l: PvLine) => formatScore(forWhite(l.score, turn));
  return (
    <p className="small mono">
      Stockfish (depth {Math.min(bookLine.depth, yourLine.depth)}): book {fmt(bookLine)} · yours {fmt(yourLine)}
    </p>
  );
}

export function RepSelect({ data, actions }: { data: Data; actions: Actions }) {
  const option = (r: Repertoire) => (
    <option key={r.id} value={r.id}>
      {r.rank ? `#${r.rank} ` : ''}
      {r.name} ({sideName(r.color)})
    </option>
  );
  const gambits = data.repertoires.filter((r) => r.rank);
  const folders = [...new Set(data.repertoires.flatMap((r) => r.folder ?? []))];
  return (
    <select className="select" value={data.repId} onChange={(e) => actions.selectRep(e.target.value)} aria-label="Repertoire">
      {data.repertoires.filter(isOwn).map(option)}
      {folders.map((f) => (
        <optgroup key={f} label={f}>
          {data.repertoires.filter((r) => r.folder === f).map(option)}
        </optgroup>
      ))}
      {gambits.length > 0 && <optgroup label="Gambits, most played first">{gambits.map(option)}</optgroup>}
    </select>
  );
}

function relDays(ms: number): string {
  if (ms <= 0) return 'now';
  const days = Math.round(ms / 86_400_000);
  return days <= 1 ? 'tomorrow' : `in ${days} days`;
}
