// Runs on Gambit Lab pages only (never on chess.com). Gambit Lab posts its repertoires to its own page;
// this keeps a copy in extension storage for the coach, plus the site's address for "Open full review".
const isLine = (l) => l && typeof l.name === 'string' && Array.isArray(l.moves) && l.moves.every((m) => typeof m === 'string');
const isRep = (r) => r && typeof r.id === 'string' && typeof r.name === 'string' && (r.color === 'w' || r.color === 'b') && Array.isArray(r.lines) && r.lines.every(isLine) &&
  (r.own === undefined || typeof r.own === 'boolean') && (r.rank === undefined || typeof r.rank === 'number') && (r.folder === undefined || typeof r.folder === 'string');

addEventListener('message', (e) => {
  const d = e.data;
  if (e.source !== window || d?.type !== 'gambit-lab-repertoires' || !Array.isArray(d.reps) || !d.reps.every(isRep)) return;
  (globalThis.browser ?? chrome).storage.local.set({ reps: d.reps, labUrl: location.origin + location.pathname });
});
postMessage({ type: 'gambit-lab-coach-hello' }, location.origin);
