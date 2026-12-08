import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chess } from 'chess.js';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { Key } from 'chessground/types';
import { Board } from './Board.tsx';
import { forWhite, uciToMove, type Score } from './uci.ts';
import { isOwn, noteFor, stillPossible, trapValue, warmTraps, type Repertoire } from './repertoire.ts';
import { BOT_DEPTH, pickBookMove, pickEngineMove } from './bot.ts';
import { fetchMasters } from './masters.ts';
import { movetext } from './pgn.ts';
import { explainMove, hangs } from './mistakes.ts';
import { gamboSays, type GamboEvent } from './gambo.ts';
import { Gambo } from './Gambo.tsx';
import type { Data, Actions } from './store.ts';
import { SlipNote, useCounters } from './Games.tsx';
import { moveSfx, sfx } from './sound.ts';
import { Confetti, EvalBar, MoveList, dests, moveLabel, sideName, useSearch, type EngineProps } from './ui.tsx';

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


export function Drill(props: EngineProps & { data: Data; actions: Actions; startLine?: string | null }) {
  const { data, actions } = props;
  const rep = data.repertoires.find((r) => r.id === data.repId);
  const [bot, setBot] = useState<{ side: 'w' | 'b'; n: number } | null>(null); // a bot game with no opening picked
  useEffect(() => setBot(null), [data.repId]);
  if (!rep || !rep.lines.length) {
    if (bot)
      return <DrillRep key={`bot-${bot.n}`} {...props} rep={freeGame(bot.side)} botFirst={bot.side} onExit={() => setBot(null)} />;
    return (
      <main className="main">
        <BotButtons onPlay={(side) => setBot((b) => ({ side, n: (b?.n ?? 0) + 1 }))} />
        <section className="left">
          <h1>{rep ? 'Nothing to drill' : 'Pick an opening'}</h1>
          <RepSelect data={data} actions={actions} />
          <p className="muted">
            {rep ? `“${rep.name}” has no lines yet. Add lines in ` : 'Or build your own in '}<a href="#repertoires">Repertoires</a> or from
            the <a href="#explore">Explore tree</a>.
          </p>
        </section>
      </main>
    );
  }
  return <DrillRep key={rep.id} {...props} rep={rep} />;
}

// Stand-in repertoire for a bot game with no opening picked: one empty line, so the game starts at move 1.
const freeGame = (color: 'w' | 'b'): Repertoire => ({ id: '', name: 'Bot game', eco: '', color, ideas: '', notes: {}, lines: [{ id: 'free', name: 'Bot game', moves: [] }] });

// "Play the bot as White / Black", drawn in the header's top-right corner.
function BotButtons({ onPlay }: { onPlay: (side: 'w' | 'b') => void }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById('header-actions')), []);
  if (!slot) return null;
  return createPortal(
    <span className="bot-start" role="group" aria-label="Play the bot from move 1">
      <span className="muted small">Play the bot as</span>
      <button type="button" className="btn primary small" onClick={() => onPlay('w')}>
        White
      </button>
      <button type="button" className="btn primary small" onClick={() => onPlay('b')}>
        Black
      </button>
    </span>,
    slot,
  );
}

function DrillRep({ rep, data, actions, startLine, botFirst, onExit, ...engineProps }: EngineProps & { data: Data; actions: Actions; rep: Repertoire; startLine?: string | null; botFirst?: 'w' | 'b'; onExit?: () => void }) {
  const [lineId, setLineId] = useState(() => (startLine && rep.lines.some((l) => l.id === startLine) ? startLine : rep.lines[0].id));
  const [ply, setPly] = useState(0);
  const [phase, setPhase] = useState<'play' | 'miss' | 'done' | 'free'>(botFirst ? 'free' : 'play');
  const [extra, setExtra] = useState<string[]>([]); // moves played on against the bot after the line
  const [fromStart, setFromStart] = useState(!!botFirst); // a bot game from move 1 instead of after the line
  const [botSide, setBotSide] = useState<'w' | 'b'>(botFirst ?? rep.color); // your colour in a game from move 1
  const [botSearch, setBotSearch] = useState<string | null>(null); // position the bot asked the engine about
  const [botScore, setBotScore] = useState<Score | undefined>(); // White-relative, for the eval bar while you think
  const [mistakes, setMistakes] = useState(0);
  const [miss, setMiss] = useState<Miss | null>(null);
  const [good, setGood] = useState<{ label: string; note?: string } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [flash, setFlash] = useState<'' | 'flash' | 'glow'>('');
  const cgApi = useRef<Api | null>(null);
  const [say, setSay] = useState(() => gamboSays(botFirst ? 'free' : 'start'));
  const talk = (ev: GamboEvent) => setSay((last) => gamboSays(ev, last));

  const line = rep.lines.find((l) => l.id === lineId) ?? rep.lines[0];
  const user = phase === 'free' && fromStart ? botSide : rep.color;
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

  // Playing on after the line (or from move 1): the position and last move after the extra moves.
  const base = fromStart ? 0 : n;
  const free = useMemo(() => {
    const c = new Chess(steps[base].fen);
    let last: Key[] | undefined = steps[base].last;
    for (const san of extra) {
      const m = c.move(san);
      last = [m.from as Key, m.to as Key];
    }
    return { chess: c, fen: c.fen(), last };
  }, [steps, base, extra]);
  const botTurn = phase === 'free' && !free.chess.isGameOver() && free.chess.turn() !== user;

  // Opponent replies by itself; reaching the end finishes the line.
  useEffect(() => {
    if (phase !== 'play') return;
    if (ply >= n) {
      talk(mistakes ? 'done' : rep.folder ? 'trap' : 'perfect');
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

  // The bot's move: from master games while the opening is well known, else from a shallow engine search.
  useEffect(() => {
    if (!botTurn) return;
    let live = true;
    const play = (san: string) =>
      setTimeout(() => {
        if (!live) return;
        moveSfx(san);
        setExtra((x) => [...x, san]);
      }, OPPONENT_DELAY);
    fetchMasters(free.fen)
      .then((d) => pickBookMove(d.moves))
      .catch(() => null)
      .then((san) => live && (san ? play(san) : setBotSearch(free.fen)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botTurn, free.fen]);

  // Gambo calls the result when the game played on is over.
  useEffect(() => {
    if (phase !== 'free' || !free.chess.isGameOver()) return;
    talk(free.chess.isCheckmate() ? (free.chess.turn() === user ? 'lose' : 'win') : 'draw');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, free.fen]);

  function start(id: string) {
    talk('start');
    setExtra([]);
    setFromStart(false);
    setBotSearch(null);
    setBotScore(undefined);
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
    if (phase === 'free') {
      try {
        const m = new Chess(free.fen).move({ from: orig, to: dest, promotion: 'q' });
        moveSfx(m.san);
        setExtra((x) => [...x, m.san]);
      } catch {
        cgApi.current?.set({ fen: free.fen });
      }
      return;
    }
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
      if ((hangs(fen, m.san)?.gain ?? 0) >= 2) talk('sac');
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
    talk('miss');
    sfx('miss');
    pulse('flash');
  }

  // Engine: never during the drill (the line is fixed). It only picks the bot's moves once it runs out of master games.
  const search = phase === 'free' && botTurn && botSearch === free.fen ? { fen: free.fen, depth: BOT_DEPTH } : null;
  const lines = useSearch(engineProps, search && !new Chess(search.fen).isGameOver() ? search : null);

  // The engine finished the bot's search: pick a move from its lines.
  useEffect(() => {
    if (!botTurn || botSearch !== free.fen || !lines.length || lines[0].depth < BOT_DEPTH) return;
    const m = new Chess(free.fen).move(uciToMove(pickEngineMove(lines)));
    setBotScore(forWhite(lines[0].score, turnOf(free.fen)));
    const t = setTimeout(() => {
      moveSfx(m.san);
      setExtra((x) => [...x, m.san]);
    }, OPPONENT_DELAY);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines[0]?.depth, botSearch, free.fen]);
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
    if (phase === 'free') {
      const mine = !botTurn && !free.chess.isGameOver();
      return {
        fen: free.fen,
        orientation,
        turnColor: free.chess.turn() === 'w' ? 'white' : 'black',
        lastMove: free.last,
        check: free.chess.inCheck(),
        movable: { free: false, color: mine ? (user === 'w' ? 'white' : 'black') : undefined, dests: mine ? dests(free.chess) : new Map(), events: { after: onMove } },
        highlight: { custom: new Map() },
        drawable: { autoShapes: [] },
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
  }, [phase, miss, fen, flipped, ply, lineId, free, botTurn]);

  const facts = miss ? explainMove(miss.fenBefore, miss.san) : [];
  const missNote = miss && noteFor(rep, miss.fenBefore, miss.san);
  const bookSan = line.moves[ply];
  const bookNote = miss && noteFor(rep, miss.fenBefore, bookSan);

  const stats = data.stats[rep.id];
  const accuracy = stats && stats.right + stats.wrong ? Math.round((100 * stats.right) / (stats.right + stats.wrong)) : null;
  const idx = rep.lines.indexOf(line);
  const next = rep.lines.length > 1 ? rep.lines[(idx + 1) % rep.lines.length] : null;
  const allMoves = fromStart ? extra : [...line.moves, ...extra];
  useEffect(() => warmTraps(data.repertoires), [data.repertoires]);
  // Openings that win something if the bot falls for them soon first, biggest win first (see trapValue).
  const possible = phase === 'free' ? stillPossible(data.repertoires, allMoves, user).map((p) => ({ ...p, trap: trapValue(p.rep, allMoves) })).sort((a, b) => (b.trap?.score ?? 0) - (a.trap?.score ?? 0)) : [];
  function drillOpening(r: Repertoire, lineId: string) {
    if (r.id === rep.id) start(lineId);
    else actions.selectRep(r.id);
  }
  // Take back your last move (and the bot's reply to it), so it's your move again.
  function undo() {
    const theirs = extra.length && (free.chess.turn() === user) ? 2 : 1;
    setBotSearch(null);
    setExtra((x) => x.slice(0, Math.max(0, x.length - theirs)));
  }
  function playBot(side: 'w' | 'b') {
    setBotSide(side);
    setExtra([]);
    setBotSearch(null);
    setBotScore(undefined);
    setMiss(null);
    setFromStart(true);
    setPhase('free');
    talk('free');
  }
  const lastOpp = ply > 0 && !userTurn(ply - 1) ? moveLabel(ply - 1, line.moves[ply - 1]) : null;

  return (
    <main className="main">
      <BotButtons onPlay={playBot} />
      <section className="left">
        <div className="titlebar">
          <div className="titles">
            <span className="kicker">
              {onExit ? 'NO OPENING PICKED' : rep.eco + ' · ' + rep.name.toUpperCase()} · YOU PLAY {sideName(user).toUpperCase()}
            </span>
            <h1>{line.name}</h1>
          </div>
          <div className="title-side">
            <RepSelect data={data} actions={actions} />
            {rep.lines.length > 1 && (
              <select className="select" value={line.id} onChange={(e) => start(e.target.value)} aria-label="Line">
                {rep.lines.map((l, i) => (
                  <option key={l.id} value={l.id}>
                    {i + 1}. {l.name}
                  </option>
                ))}
              </select>
            )}
            {!onExit && <span className="muted small">
              Line {idx + 1} of {rep.lines.length}{accuracy != null && ` · ${accuracy}% accuracy`}
            </span>}
          </div>
        </div>

        <div className="board-row">
          <EvalBar
            score={phase === 'free' ? botScore : undefined}
            flipped={(user === 'w') === flipped}
          />
          <Board config={config} apiRef={cgApi} className={flash} />
          {phase === 'done' && mistakes === 0 && <Confetti key={line.id} />}
        </div>

        <div className="controls">
          {!onExit && (
            <>
              <button type="button" className="btn" onClick={() => start(line.id)}>
                Restart line
              </button>
              <button type="button" className="btn" onClick={() => next && start(next.id)} disabled={!next}>
                Next line
              </button>
            </>
          )}
          <button type="button" className="btn ghost" onClick={() => setFlipped((f) => !f)}>
            Flip board
          </button>
        </div>
      </section>

      <aside className="right">
        <Gambo says={say} />
        {phase === 'miss' && miss && (
          <div className="card miss" role="alert">
            <span className="card-title">Off book: {moveLabel(ply, miss.san)}</span>
            {missNote && <p>{missNote}</p>}
            <p>
              Book move: <strong className="mono">{moveLabel(ply, bookSan)}</strong>
              {bookNote ? `. ${bookNote}` : '.'}
            </p>
            {facts.map((f) => (
              <p key={f}>{f}</p>
            ))}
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
            <div className="controls">
              <button type="button" className="btn primary" onClick={() => { setPhase('free'); talk('free'); }}>
                Keep playing vs a 1500 bot
              </button>
              {next && (
                <button type="button" className="btn" onClick={() => start(next.id)}>
                  Next line: {next.name}
                </button>
              )}
            </div>
          </div>
        )}
        {phase === 'free' && <FreePlay chess={free.chess} botTurn={botTurn} user={user} moves={allMoves} onBack={onExit ?? (() => start(line.id))} backLabel={onExit ? 'Pick an opening' : 'Back to the line'} onUndo={undo} canUndo={extra.some((_, i) => (base + i) % 2 === (user === 'w' ? 0 : 1))} />}
        {phase === 'free' && possible.length > 0 && (
          <div className="panel">
            <span className="panel-title">
              {possible.length} opening{possible.length > 1 ? 's' : ''} for {sideName(user)} still possible
            </span>
            <ul className="possible">
              {possible.slice(0, 12).map(({ rep: r, line: l, count, trap }) => (
                <li key={r.id}>
                  <span>
                    {r.name} {trap && <span className="tag trap">{trap.wins === 'a winning attack' ? 'winning attack' : `wins ${trap.wins}`}</span>} <span className="muted small">{count} line{count > 1 ? 's' : ''}</span>
                  </span>
                  <button type="button" className="btn ghost small" onClick={() => drillOpening(r, l.id)}>
                    Drill
                  </button>
                </li>
              ))}
            </ul>
            {possible.length > 12 && <p className="muted small">…and {possible.length - 12} more. Search for them in the opening menu.</p>}
          </div>
        )}

        <Counters rep={rep} />

        <div className="panel">
          <span className="panel-title">Moves</span>
          <MoveList sans={phase === 'free' ? allMoves : line.moves.slice(0, ply)} pending={phase === 'play' && userTurn(ply) && ply < n} />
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

// "Counter": where you went wrong in your own reviewed games of this opening.
function Counters({ rep }: { rep: Repertoire }) {
  const counters = useCounters();
  const [open, setOpen] = useState(false);
  const slips = useMemo(() => {
    const seen = new Map<string, { s: NonNullable<(typeof counters)[string]>; n: number }>();
    for (const [k, s] of Object.entries(counters)) {
      const [color, moves] = k.split('|');
      if (!s || color !== rep.color || s.ply < 2) continue; // a first-move slip belongs to no one opening
      const sans = moves.split(' ');
      // The game played this opening: it followed one of its lines for 2 moves each (4 plies), or up to the slip.
      const need = Math.min(4, s.ply);
      if (!rep.lines.some((l) => l.moves.length > need && sans.slice(0, need).every((m, i) => l.moves[i] === m))) continue;
      const at = sans.slice(0, s.ply + 1).join(' ');
      seen.set(at, { s, n: (seen.get(at)?.n ?? 0) + 1 });
    }
    return [...seen.values()].sort((a, b) => a.s.ply - b.s.ply);
  }, [counters, rep]);
  if (!slips.length) return null;
  return (
    <div className="panel">
      <span className="panel-title">Your games in this opening</span>
      <button type="button" className="btn ghost small-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        Counter ({slips.length})
      </button>
      {open &&
        slips.map(({ s, n }, i) => (
          <div key={i} className="row-item">
            <SlipNote s={s} />
            {n > 1 && <span className="muted small">in {n} games</span>}
          </div>
        ))}
    </div>
  );
}

export function RepSelect({ data, actions }: { data: Data; actions: Actions }) {
  const [q, setQ] = useState('');
  // Accents ignored, so "samisch" finds "Sämisch". The chosen opening always stays in the list.
  const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const shown = (r: Repertoire) => r.id === data.repId || fold(r.name).includes(fold(q.trim()));
  const option = (r: Repertoire) => (
    <option key={r.id} value={r.id}>
      {r.rank ? `#${r.rank} ` : ''}
      {r.name} ({sideName(r.color)})
    </option>
  );
  const reps = data.repertoires.filter(shown);
  const gambits = reps.filter((r) => r.rank);
  const folders = [...new Set(reps.flatMap((r) => r.folder ?? []))];
  const first = reps.find((r) => r.id !== data.repId);
  return (
    <div className="rep-select">
      <input
        className="rep-filter"
        type="search"
        placeholder="Search openings"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && q && first && (actions.selectRep(first.id), setQ(''))}
        aria-label="Search openings"
      />
      <select className="select" value={data.repId} onChange={(e) => (actions.selectRep(e.target.value), setQ(''))} aria-label="Repertoire">
        <option value="">{q ? `${reps.filter((r) => r.id !== data.repId).length} found…` : 'Select an opening…'}</option>
        {reps.filter(isOwn).map(option)}
        {folders.map((f) => (
          <optgroup key={f} label={f}>
            {reps.filter((r) => r.folder === f).map(option)}
          </optgroup>
        ))}
        {gambits.length > 0 && <optgroup label="Gambits, most played first">{gambits.map(option)}</optgroup>}
      </select>
    </div>
  );
}

// Status card while playing on against the bot, and the result with a link to the full review.
function FreePlay({ chess, botTurn, user, moves, onBack, backLabel, onUndo, canUndo }: { chess: Chess; botTurn: boolean; user: 'w' | 'b'; moves: string[]; onBack: () => void; backLabel: string; onUndo: () => void; canUndo: boolean }) {
  const over = chess.isGameOver();
  const result = chess.isCheckmate() ? (chess.turn() === user ? 'Checkmate. The bot wins.' : 'Checkmate. You win! ✓') : 'Draw.';
  const review = `#snap?pgn=${encodeURIComponent(movetext(moves))}&color=${user}`;
  return (
    <div className="card ready">
      <span className="card-title">{over ? result : botTurn ? 'Bot is thinking…' : `Your move, ${sideName(user)}`}</span>
      {!over && <p>Playing on against a bot of about 1500. It follows master games while the opening is well known, then plays on its own.</p>}
      <div className="controls">
        <button type="button" className="btn" onClick={onUndo} disabled={!canUndo}>
          Undo move
        </button>
        <a className="btn primary" href={review}>
          Review this game
        </a>
        <button type="button" className="btn" onClick={onBack}>
          {backLabel}
        </button>
      </div>
    </div>
  );
}
