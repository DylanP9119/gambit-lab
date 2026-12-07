import { createElement, useEffect, useMemo, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { setSoundOn, soundOn } from './sound.ts';
import type React from 'react';
import type { Api } from 'chessground/api';
import { Chess, SQUARES } from 'chess.js';
import type { Key, Role } from 'chessground/types';
import { searchKey, MULTI_PV, type Engine, type EngineState, type Search } from './engine.ts';
import { forWhite, formatScore, pvToSan, whitePercent, type PvLine, type Score } from './uci.ts';
import { moveLabel } from './pgn.ts';

export type Mode = 'drill' | 'explore' | 'snap' | 'games' | 'analysis' | 'repertoires';
export const MODES: [Mode, string][] = [
  ['drill', 'Drill'],
  ['explore', 'Explore tree'],
  ['snap', 'Snap & Check'],
  ['games', 'My games'],
  ['analysis', 'Free analysis'],
  ['repertoires', 'Repertoires'],
];

export interface EngineProps {
  engine: Engine | null;
  engineState: EngineState | null;
}

// Runs a search while the screen shows it; returns its lines once they belong to that search.
export function useSearch({ engine, engineState }: EngineProps, search: Search | null): PvLine[] {
  const key = search ? searchKey(search) : null;
  useEffect(() => {
    if (!engine) return;
    if (search) engine.analyze(search);
    else engine.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, key]);
  return key && engineState?.key === key ? engineState.lines.filter(Boolean) : [];
}

export function engineStatus(state: EngineState | null, lines: PvLine[]): string {
  if (!state) return 'starting';
  if (state.status === 'loading') return `loading engine${state.loaded != null ? ` ${Math.round(state.loaded * 100)}%` : '…'}`;
  return `depth ${lines[0]?.depth ?? 0} · ${MULTI_PV} lines · ${state.threads} thread${state.threads > 1 ? 's' : ''}`;
}

export function dests(chess: Chess): Map<Key, Key[]> {
  const map = new Map<Key, Key[]>();
  for (const sq of SQUARES) {
    const to = chess.moves({ square: sq, verbose: true }).map((m) => m.to as Key);
    if (to.length) map.set(sq, to);
  }
  return map;
}

export function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="none" stroke="#C6FF3D" strokeWidth="2.5" />
      <path d="M11 22h10M13 22l1-7h4l1 7M14 15l-2-4h8l-2 4M16 11V7" fill="none" stroke="#C6FF3D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Header({ mode, onHome }: { mode: Mode; onHome: () => void }) {
  return (
    <header className="top">
      {/* Home: the Drill screen with no opening picked, so you choose one from the menu. */}
      <a className="brand" href="#drill" onClick={onHome}>
        <Logo />
        <span>Gambit Lab</span>
      </a>
      <nav className="modes" aria-label="Mode">
        {/* Snap & Check has no tab of its own: it's the game review, opened from My games. */}
        {MODES.filter(([id]) => id !== 'snap').map(([id, label]) => {
          const on = mode === id || (id === 'games' && mode === 'snap');
          return (
          <a key={id} href={`#${id}`} className={`pill ${on ? 'active' : ''}`} aria-current={on ? 'page' : undefined}>
            {label}
          </a>
          );
        })}
      </nav>
      <div className="top-side">
        <span id="header-actions" className="header-actions" />
        <SoundToggle />
      </div>
    </header>
  );
}

// White's share of the bar; turned over with the board.
export function EvalBar({ score, flipped }: { score?: Score; flipped: boolean }) {
  return (
    <div className={`evalbar ${flipped ? 'flipped' : ''}`} role="img" aria-label={score ? `Evaluation ${formatScore(score)}` : 'Evaluation pending'}>
      <div className="evalbar-white" style={{ height: `${score ? whitePercent(score) : 50}%` }} />
    </div>
  );
}

export function EnginePanel({ status, children }: { status: string; children: ReactNode }) {
  return (
    <div className="panel">
      <div className="panel-head">
        <span className="panel-title">Stockfish 19</span>
        <span className="mono muted small">{status}</span>
      </div>
      {children}
    </div>
  );
}

// Engine lines with White-relative evals. tags: label shown before a line, by its first UCI move.
export function EngineLines({ fen, lines, tags }: { fen: string; lines: PvLine[]; tags?: Record<string, string> }) {
  const turn = fen.split(' ')[1] as 'w' | 'b';
  if (!lines.length) return <p className="muted">Thinking…</p>;
  return (
    <>
      {lines.map((l) => {
        const s = forWhite(l.score, turn);
        const good = 'mate' in s ? s.mate > 0 : s.cp >= 0;
        const tag = tags?.[l.pv[0]];
        return (
          <div key={l.multipv} className="line">
            <span className={`chip ${good ? '' : 'dark'}`}>{formatScore(s)}</span>
            {tag && <span className={`tag ${tag}`}>{tag}</span>}
            <span className="mono">{pvToSan(fen, l.pv)}</span>
          </div>
        );
      })}
    </>
  );
}

// Move list from the start position; pending adds a lime "?" for the move being asked.
// current: index into sans of the move shown on the board (default the last one).
export function MoveList({ sans, pending, startFen, current }: { sans: string[]; pending?: boolean; startFen?: string; current?: number }) {
  const start = new Chess(startFen);
  const offset = start.turn() === 'b' ? 1 : 0;
  const cells = [...(offset ? ['…'] : []), ...sans, ...(pending ? ['?'] : [])];
  if (!sans.length && !pending) return <p className="muted">No moves yet. Make one on the board.</p>;
  const rows: string[][] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(cells.slice(i, i + 2));
  const last = offset + (current ?? sans.length - 1);
  return (
    <div className="moves">
      {rows.map((r, i) => (
        <div key={i} className="move-row">
          <span className="num">{start.moveNumber() + i}.</span>
          {[0, 1].map((k) => {
            const idx = i * 2 + k;
            const cls = r[k] === '?' && idx === cells.length - 1 && pending ? 'cur' : idx === last && idx >= offset ? 'cur' : '';
            return (
              <span key={k} className={cls}>
                {r[k] ?? ''}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export const sideName = (c: 'w' | 'b') => (c === 'w' ? 'White' : 'Black');
export { moveLabel };

const ROLES: Role[] = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];

// Piece trays for a board editor: drag a new piece onto the board.
export function SpareTrays({ apiRef }: { apiRef: RefObject<Api | null> }) {
  return (
    <div className="spares">
      {(['white', 'black'] as const).map((color) => (
        <div key={color} className="cg-wrap spare-row">
          {ROLES.map((role) =>
            // <piece> is the tag chessground's piece CSS targets (React warns about it in dev only).
            createElement('piece', {
              key: role,
              className: `${role} ${color}`,
              title: `Drag a ${color} ${role} onto the board`,
              onMouseDown: (e: React.MouseEvent) => apiRef.current?.dragNewPiece({ role, color }, e.nativeEvent, true),
              onTouchStart: (e: React.TouchEvent) => apiRef.current?.dragNewPiece({ role, color }, e.nativeEvent, true),
            }),
          )}
        </div>
      ))}
    </div>
  );
}

function SoundToggle() {
  const [on, setOn] = useState(soundOn);
  return (
    <button type='button' className='btn ghost sound' aria-pressed={on} onClick={() => { setSoundOn(!on); setOn(!on); }}>
      Sound {on ? 'on' : 'off'}
    </button>
  );
}

const CONFETTI = ['#C6FF3D', '#3DD9FF', '#FF8A3D', '#E8ECF4'];

// Celebration over the board for a perfect line. CSS only; hidden for reduced motion.
export function Confetti() {
  const bits = useMemo(
    () => Array.from({ length: 48 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 0.5, dur: 1.4 + Math.random(), drift: (Math.random() - 0.5) * 140, spin: (Math.random() - 0.5) * 900, color: CONFETTI[i % CONFETTI.length] })),
    [],
  );
  return (
    <div className='confetti' aria-hidden='true'>
      {bits.map((b, i) => (
        <i key={i} style={{ left: `${b.left}%`, background: b.color, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`, '--drift': `${b.drift}px`, '--spin': `${b.spin}deg` } as CSSProperties} />
      ))}
    </div>
  );
}
