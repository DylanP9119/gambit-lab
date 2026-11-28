import { useEffect, useRef, type RefObject } from 'react';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { DrawBrushes } from 'chessground/draw';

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
  return (
    <div className={`board-frame ${className ?? ''}`}>
      <div ref={el} className="board" />
    </div>
  );
}
