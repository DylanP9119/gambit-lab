import { createElement, useEffect, useRef, type RefObject } from 'react';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { DrawBrushes } from 'chessground/draw';
import { material, type Kind } from './material.ts';

const brushes = {
  lime: { key: 'lime', color: '#C6FF3D', opacity: 0.55, lineWidth: 9 }, // light enough to see the piece under it
} as unknown as DrawBrushes; // chessground deep-merges these over its defaults

// Thin wrapper: chessground owns the DOM, React only pushes config. Pass a memoized config.
export function Board({ config, apiRef, className }: { config: Config; apiRef?: RefObject<Api | null>; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const cg = useRef<Api | null>(null);

  useEffect(() => {
    // No premoves: a click during the drill opponent's reply would queue a move nobody plays.
    cg.current = Chessground(el.current!, { premovable: { enabled: false }, ...config, drawable: { ...config.drawable, brushes } });
    if (apiRef) apiRef.current = cg.current;
    // chessground caches the board's screen position and refreshes it only on scroll or resize. When something above
    // the board changes height (a title wrapping), grabs would land on the wrong square, so refresh it on every press.
    const fresh = () => cg.current?.state.dom.bounds.clear();
    for (const ev of ['mousedown', 'touchstart']) el.current!.addEventListener(ev, fresh, { capture: true, passive: true });
    return () => cg.current?.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    cg.current?.set(config);
  }, [config]);

  // The frame carries our classes: chessground owns the class list of the inner element.
  const m = config.fen ? material(config.fen) : null;
  const bottom = config.orientation === 'black' ? 'b' : 'w';
  const top = bottom === 'w' ? 'b' : 'w';
  return (
    <div className={`board-frame ${className ?? ''}`}>
      {m && <Captured side={top} m={m} />}
      <div ref={el} className="board" />
      {m && <Captured side={bottom} m={m} />}
    </div>
  );
}

const NAME: Record<Kind, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

// The pieces this side has taken, and its lead in points if it's ahead. Uses chessground's own piece pictures.
function Captured({ side, m }: { side: 'w' | 'b'; m: ReturnType<typeof material> }) {
  const taken = m.lost[side === 'w' ? 'b' : 'w'];
  const lead = side === 'w' ? m.diff : -m.diff;
  const color = side === 'w' ? 'black' : 'white';
  const label = `${side === 'w' ? 'White' : 'Black'} has taken ${taken.length ? taken.map((k) => NAME[k]).join(', ') : 'nothing'}${lead > 0 ? `, +${lead}` : ''}`;
  return (
    <div className="captured" aria-label={label} role="img">
      <span className="cg-wrap">
        {taken.map((k, i) =>
          // <piece>: the tag chessground's piece pictures are styled on.
          createElement('piece', { key: i, className: `${NAME[k]} ${color}${taken[i + 1] !== k ? ' last' : ''}` }),
        )}
      </span>
      {lead > 0 && <span className="lead">+{lead}</span>}
    </div>
  );
}
