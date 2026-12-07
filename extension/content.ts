// Bot Coach content script. Injected only on https://www.chess.com/play/computer* (manifest), and it re-checks the
// URL on every page update because chess.com navigates without reloading. It reads the move list and draws a small
// panel. It never clicks, moves pieces or presses undo, and has no engine: book lookup only.
import type { Repertoire } from '../src/repertoire.ts';
import { isBotGame, judge, trapChance, makeBook, plySan, possibleOpenings, reviewUrl, type Book, type Color, type Possible, type Trap, type Verdict } from './coach.ts';
import { SELECTORS as S } from './selectors.ts';

interface ExtApi {
  storage: {
    local: { get(keys: string[]): Promise<Record<string, any>>; set(items: Record<string, unknown>): Promise<void> };
    onChanged: { addListener(f: () => void): void };
  };
}
// Firefox's promise-based `browser`, else Chrome's `chrome` (promises in Manifest V3).
declare const chrome: ExtApi;
const ext: ExtApi = (globalThis as { browser?: ExtApi }).browser ?? chrome;

const DEFAULT_LAB = 'http://localhost:5173/';
let stored: { reps: Repertoire[]; labUrl: string; hints: boolean } = { reps: [], labUrl: DEFAULT_LAB, hints: false };
let book: Book | null = null;
let focus = ''; // the opening picked in the panel's dropdown; '' = all your own. Cleared when a new game starts.

async function loadStored() {
  const s = await ext.storage.local.get(['reps', 'labUrl', 'hints']);
  stored = { reps: s.reps ?? [], labUrl: s.labUrl ?? DEFAULT_LAB, hints: !!s.hints };
  book = null;
  shown = '';
  schedule();
}

// --- panel (shadow DOM so chess.com's CSS can't touch it) ---
const host = document.createElement('div');
const root = host.attachShadow({ mode: 'open' });
root.innerHTML = `<style>
  .box { position: fixed; top: 10px; right: 10px; z-index: 2147483647; width: min(320px, 90vw);
    background: #12161F; color: #E8ECF4; border: 1px solid #222938; border-left: 4px solid #AEB6C6; border-radius: 10px;
    padding: 10px 12px; font: 13px/1.4 Inter, system-ui, sans-serif; box-shadow: 0 8px 24px #0008; }
  .box[data-tone=ok] { border-left-color: #C6FF3D; } .box[data-tone=ok] .text { color: #C6FF3D; }
  .box[data-tone=warn] { border-left-color: #FF8A3D; } .box[data-tone=warn] .text { color: #FF8A3D; }
  .box[data-tone=off] .text { color: #AEB6C6; }
  .title { cursor: move; user-select: none; touch-action: none; font: 600 11px/1.2 'Space Grotesk', system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #AEB6C6; margin-bottom: 4px; }
  .trap { margin-top: 6px; padding: 6px 8px; border-radius: 6px; background: #3DD9FF1A; color: #3DD9FF; font-weight: 600; }
  .text { font-weight: 600; } .hint { margin-top: 4px; color: #E8ECF4; }
  select { margin-top: 8px; width: 100%; background: #0B0D12; color: #3DD9FF; border: 1px solid #222938; border-radius: 6px; padding: 5px 6px; font: 12px Inter, system-ui, sans-serif; }
  .row { display: flex; gap: 10px; align-items: center; justify-content: space-between; margin-top: 8px; }
  label { color: #AEB6C6; font-size: 12px; display: flex; gap: 6px; align-items: center; cursor: pointer; }
  button { background: #C6FF3D; color: #0B0D12; border: 0; border-radius: 6px; padding: 6px 10px; font: 600 12px Inter, system-ui, sans-serif; cursor: pointer; }
  button:focus-visible, input:focus-visible { outline: 2px solid #3DD9FF; outline-offset: 2px; }
  [hidden] { display: none !important; }
</style>
<div class="box" data-tone="off">
  <div class="title" title="Drag to move">Gambit Lab · Bot Coach</div>
  <div class="text" role="status" aria-live="polite"></div>
  <div class="hint" hidden></div>
  <div class="trap" hidden></div>
  <select class="possible" aria-label="Openings still possible" hidden></select>
  <div class="row">
    <label><input type="checkbox" class="hints"> Hint before your move</label>
    <button type="button" class="review" hidden>Open full review in Gambit Lab</button>
  </div>
</div>`;
const $ = <T extends Element>(sel: string) => root.querySelector(sel) as T;
const box = $<HTMLElement>('.box');
const hintsBox = $<HTMLInputElement>('.hints');
const reviewBtn = $<HTMLButtonElement>('.review');
let review = ''; // URL for the button, set only once the game is over
// Show or hide the hint at once; saving it is only so it's remembered next time.
hintsBox.addEventListener('change', () => {
  stored.hints = hintsBox.checked;
  shown = '';
  schedule();
  ext.storage.local.set({ hints: hintsBox.checked });
});
reviewBtn.addEventListener('click', () => review && window.open(review, '_blank', 'noopener'));
const pick = $<HTMLSelectElement>('.possible');
pick.addEventListener('change', () => {
  focus = pick.value;
  book = null;
  shown = '';
  schedule();
});

// Drag by the title, in case the panel covers something on your screen layout.
const title = $<HTMLElement>('.title');
title.addEventListener('pointerdown', (e) => {
  const r = box.getBoundingClientRect();
  const move = (m: PointerEvent) => Object.assign(box.style, { left: `${m.clientX - e.clientX + r.left}px`, top: `${m.clientY - e.clientY + r.top}px`, right: 'auto' });
  title.setPointerCapture(e.pointerId);
  title.addEventListener('pointermove', move);
  title.addEventListener('pointerup', () => title.removeEventListener('pointermove', move), { once: true });
});

let shown = '';
function render(v: Verdict, gameOver: boolean, botGame: boolean, possible: Possible[] = [], trap: Trap | null = null) {
  const key = JSON.stringify([v, gameOver, botGame, stored.hints, review, possible, focus, trap]);
  if (key === shown) return;
  shown = key;
  box.dataset.tone = v.tone;
  $('.text').textContent = v.text;
  const hint = $<HTMLElement>('.hint');
  hint.hidden = !(stored.hints && v.hint);
  hint.textContent = v.hint ?? '';
  const t = $<HTMLElement>('.trap');
  t.hidden = !trap;
  t.textContent = trap ? `Trap chance: ${trap.name} ${trap.wins === 'a winning attack' ? 'gives you' : 'wins'} ${trap.wins} if the bot falls for it. Pick it in the list below to be coached through it.` : '';
  // The picked opening stays in the list even once the game has left it.
  const picked = focus && !possible.some((p) => p.id === focus) ? stored.reps.find((r) => r.id === focus) : undefined;
  pick.hidden = !possible.length && !focus;
  pick.replaceChildren(
    new Option(`${possible.length} opening${possible.length === 1 ? '' : 's'} still possible · checking your own`, ''),
    ...possible.map((p) => new Option(`${p.name} (${p.lines} line${p.lines === 1 ? '' : 's'})`, p.id)),
    ...(picked ? [new Option(`${picked.name} (left it)`, picked.id)] : []),
  );
  pick.value = focus;
  $<HTMLElement>('.row').hidden = !botGame;
  hintsBox.checked = stored.hints;
  reviewBtn.hidden = !gameOver;
}

// --- reading chess.com ---
function readMoves(): string[] {
  return [...document.querySelectorAll(`${S.moveList} ${S.ply}`)].map(plySan);
}

const userColor = (): Color => (document.querySelector(S.flippedBoard) ? 'b' : 'w');

function update() {
  // The gate, on every update: anything but a bot game gets no reading and no analysis.
  if (!isBotGame(location.href)) {
    review = '';
    return render({ tone: 'off', text: 'Off: not a bot game.' }, false, false);
  }
  const sans = readMoves();
  const result = document.querySelector(`${S.moveList} ${S.result}`)?.textContent?.trim();
  const user = userColor();
  review = result ? reviewUrl(stored.labUrl, sans, result) : '';
  let v: Verdict;
  let possible: Possible[] = [];
  let trap: Trap | null = null;
  if (!sans.length && focus) [focus, book] = ['', null]; // new game
  try {
    if (book?.user !== user) book = makeBook(stored.reps, user, focus);
    v = judge(book, sans);
    if (!result) [possible, trap] = [possibleOpenings(stored.reps, sans, user), trapChance(stored.reps, sans, user)];
  } catch {
    v = { tone: 'off', text: "Off: couldn't read the move list. chess.com may have changed its page (see selectors.ts)." };
  }
  render(v, !!result, true, possible, trap);
}

let pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    update();
  }, 150);
}

document.documentElement.append(host);
new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
addEventListener('popstate', schedule);
ext.storage.onChanged.addListener(loadStored);
loadStored();
