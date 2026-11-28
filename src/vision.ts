// Board detection in screenshots: find the 8×8 grid, cut out the squares, match each piece silhouette
// against templates. Works on raw RGBA pixels, so it runs in the browser and in node tests.

export type PieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
export const TYPES: PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

export interface Img {
  width: number;
  height: number;
  data: Uint8ClampedArray; // RGBA rows, like ImageData
}
export interface Grid {
  x: number; // left edge of the board, px
  y: number;
  sx: number; // square width, px
  sy: number;
}
export interface Feat {
  empty: boolean;
  bg: number; // brightness of the square itself
  shape: Float32Array; // piece silhouette cropped to its bounding box, SHAPE×SHAPE
  h: number; // silhouette height as a share of the square
  bright: number; // median brightness of the piece: high for white pieces, low for black
}
export interface Template {
  type: PieceType;
  shape: Float32Array;
  z: number; // height on its set's scale: 0 = pawn, 1 = tallest piece
}
export interface Detected {
  grid: Grid;
  squares: (string | null)[]; // 64, image order (top-left first): 'K', 'p', ... or null
  unsure: boolean[];
  feats: Feat[];
  scale: Scale;
  whiteBottom: boolean;
  confidence: number; // share of pieces read without doubt, 0..1
}

const N = 48; // squares are resampled to N×N
const SHAPE = 16;
const MIN_AREA = 0.04 * N * N; // smaller blobs are coordinates or specks, not pieces

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

// ---- Grid ----

export const findGrid = (img: Img): Grid | null => findBoard(img)?.grid ?? null;

// The grid plus each square's features. Text and other UI can also look like evenly spaced lines,
// so a candidate only counts if its squares alternate light and dark; otherwise blank it and look again.
function findBoard(img: Img): { grid: Grid; feats: Feat[] } | null {
  const { width: w, height: h, data } = img;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = lum(data[4 * i], data[4 * i + 1], data[4 * i + 2]);
  const vertical = profile(g, w, h, true, 0, h);
  for (let attempt = 0; attempt < 5; attempt++) {
    const cols = bestLines(vertical, 12, w / 8);
    if (!cols) return null;
    const rows = bestLines(profile(g, w, h, false, cols.start, cols.start + 8 * cols.size), cols.size * 0.97, cols.size * 1.03);
    if (rows) {
      // Once the rows are known, measure the columns again on the board's band only.
      const c2 = bestLines(profile(g, w, h, true, rows.start, rows.start + 8 * rows.size), rows.size * 0.97, rows.size * 1.03) ?? cols;
      // A board's outer edge can pass for an inner line (an eval bar or glow beside it), so also try the grid
      // one square over each way and keep the one whose squares best match their light/dark colour.
      // A boundary index i sits between pixels i and i+1.
      let best: { grid: Grid; feats: Feat[]; fit: number } | null = null;
      for (const dy of [0, -1, 1]) {
        for (const dx of [0, -1, 1]) {
          const grid = { x: c2.start + 1 + dx * c2.size, y: rows.start + 1 + dy * rows.size, sx: c2.size, sy: rows.size };
          const feats: Feat[] = [];
          for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) feats.push(squareFeat(img, grid.x + f * grid.sx, grid.y + r * grid.sy, grid.sx, grid.sy));
          const fit = checkerFit(feats);
          if (!best || fit > best.fit) best = { grid, feats, fit };
        }
      }
      if (best!.fit >= 40) return best!; // some squares may be highlighted or covered by arrows
    }
    vertical.fill(0, Math.max(0, Math.floor(cols.start)), Math.max(0, Math.ceil(cols.start + 8 * cols.size)));
  }
  return null;
}

const MIN_RUN = 8; // px: board lines run a whole square; text strokes and piece outlines are shorter

// Edge strength at each pixel boundary along one axis, over the band [from, to) of the other axis, counting only
// long straight runs of one sign. Inner board lines step both ways along their length (light→dark, dark→light),
// so score √(up·down).
function profile(g: Float32Array, w: number, h: number, vertical: boolean, from: number, to: number): Float64Array {
  const len = (vertical ? w : h) - 1;
  const up = new Float64Array(len);
  const down = new Float64Array(len);
  const a = Math.max(0, Math.floor(from));
  const b = Math.min(vertical ? h : w, Math.ceil(to));
  const step = vertical ? 1 : w;
  for (let i = 0; i < len; i++) {
    let sign = 0, run = 0, sum = 0;
    const flush = () => {
      if (run >= MIN_RUN) {
        if (sign > 0) up[i] += sum;
        else down[i] += sum;
      }
      run = sum = 0;
    };
    for (let j = a; j < b; j++) {
      const p = vertical ? j * w + i : i * w + j;
      const d = g[p + step] - g[p];
      const s = d > 3 ? 1 : d < -3 ? -1 : 0; // ignore JPEG noise
      if (s !== sign) {
        flush();
        sign = s;
      }
      if (s) {
        run++;
        sum += Math.abs(d);
      }
    }
    flush();
  }
  return up.map((u, i) => Math.sqrt(u * down[i]));
}

// Start and spacing of the 7 evenly spaced inner lines with the most edge: start + k·size, k = 1..7.
function bestLines(p: Float64Array, sMin: number, sMax: number) {
  const L = p.length;
  const q = p.map((v, i) => Math.max(v, p[i - 1] ?? 0, p[i + 1] ?? 0)); // tolerate rounding by a pixel
  let best: { start: number; size: number; score: number } | null = null;
  for (let size = sMin; size <= sMax; size += 0.25) {
    for (let start = Math.ceil(-size / 2); start + 7 * size < L - 1; start++) {
      let score = 0;
      for (let k = 1; k <= 7; k++) score += q[Math.round(start + k * size)];
      if (!best || score > best.score) best = { start, size, score };
    }
  }
  if (!best || best.score <= 0) return null;
  // Sub-pixel fit: snap each line to its local peak, then least squares over k.
  const xs = [1, 2, 3, 4, 5, 6, 7].map((k) => {
    const c = Math.round(best.start + k * best.size);
    let at = c;
    for (let d = -2; d <= 2; d++) if ((p[c + d] ?? -1) > p[at]) at = c + d;
    return at;
  });
  const size = xs.reduce((a, x, i) => a + (i - 3) * (x - xs[3]), 0) / 28; // Σ(k-4)² over k=1..7 is 28
  return { start: xs.reduce((a, b) => a + b) / 7 - 4 * size, size, score: best.score };
}

// ---- Squares ----

export function squareFeat(img: Img, x: number, y: number, sw: number, sh: number): Feat {
  const { width: w, height: h, data } = img;
  // Box-average the square down to N×N.
  const px = new Float32Array(N * N * 3);
  for (let i = 0; i < N; i++) {
    const y0 = Math.max(0, Math.floor(y + (i * sh) / N));
    const y1 = Math.min(h, Math.max(y0 + 1, Math.floor(y + ((i + 1) * sh) / N)));
    for (let j = 0; j < N; j++) {
      const x0 = Math.max(0, Math.floor(x + (j * sw) / N));
      const x1 = Math.min(w, Math.max(x0 + 1, Math.floor(x + ((j + 1) * sw) / N)));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const k = 4 * (yy * w + xx);
          r += data[k];
          g += data[k + 1];
          b += data[k + 2];
          n++;
        }
      }
      const o = 3 * (i * N + j);
      px[o] = r / (n || 1);
      px[o + 1] = g / (n || 1);
      px[o + 2] = b / (n || 1);
    }
  }

  // The square's own colour: median of a 2-pixel ring (works on highlighted squares too).
  const ring: number[] = [];
  for (let p = 0; p < N * N; p++) {
    const i = Math.floor(p / N), j = p % N;
    if (Math.min(i, j, N - 1 - i, N - 1 - j) < 2) ring.push(p);
  }
  const med = (c: number) => ring.map((p) => px[3 * p + c]).sort((a, b) => a - b)[ring.length >> 1];
  const bg = [med(0), med(1), med(2)];
  const dist = (p: number) => Math.max(...[0, 1, 2].map((c) => Math.abs(px[3 * p + c] - bg[c])));
  // Still the square's own colour: a few times its noise (JPEG, texture), so dark pieces on dark squares separate.
  const spread = ring.map(dist).sort((a, b) => a - b)[ring.length >> 1];
  const tolerance = Math.min(40, Math.max(14, 4 * spread + 8));
  const isBg = (p: number) => dist(p) < tolerance;

  // Background = what the border reaches through square-coloured pixels; the rest is the piece (holes filled).
  const seen = new Uint8Array(N * N);
  const stack = ring.filter((p) => Math.min(Math.floor(p / N), p % N, N - 1 - Math.floor(p / N), N - 1 - (p % N)) === 0 && isBg(p));
  for (const p of stack) seen[p] = 1;
  while (stack.length) {
    const p = stack.pop()!;
    for (const q of neighbours(p)) {
      if (!seen[q] && isBg(q)) {
        seen[q] = 1;
        stack.push(q);
      }
    }
  }

  // Keep the biggest blob: drops coordinate letters and specks.
  let blob: number[] = [];
  const label = new Uint8Array(N * N);
  for (let p = 0; p < N * N; p++) {
    if (seen[p] || label[p]) continue;
    const comp = [p];
    label[p] = 1;
    for (let k = 0; k < comp.length; k++) {
      for (const q of neighbours(comp[k])) {
        if (!seen[q] && !label[q]) {
          label[q] = 1;
          comp.push(q);
        }
      }
    }
    if (comp.length > blob.length) blob = comp;
  }

  const bgLum = lum(bg[0], bg[1], bg[2]);
  const shape = new Float32Array(SHAPE * SHAPE);
  const central = blob.some((p) => Math.abs(Math.floor(p / N) - N / 2) < N / 6 && Math.abs((p % N) - N / 2) < N / 6);
  if (blob.length < MIN_AREA || !central) return { empty: true, bg: bgLum, shape, h: 0, bright: 0 };

  let r0 = N, r1 = 0, c0 = N, c1 = 0;
  const inBlob = new Uint8Array(N * N);
  for (const p of blob) {
    inBlob[p] = 1;
    const i = Math.floor(p / N), j = p % N;
    [r0, r1, c0, c1] = [Math.min(r0, i), Math.max(r1, i), Math.min(c0, j), Math.max(c1, j)];
  }
  const bh = r1 - r0 + 1, bw = c1 - c0 + 1;
  for (let u = 0; u < SHAPE; u++) {
    for (let v = 0; v < SHAPE; v++) {
      shape[u * SHAPE + v] = inBlob[(r0 + Math.floor(((u + 0.5) * bh) / SHAPE)) * N + c0 + Math.floor(((v + 0.5) * bw) / SHAPE)];
    }
  }
  // Colour from the inside of the piece: outlines (dark on white pieces) would otherwise swing small pieces.
  let inner = blob;
  for (let k = 0; k < 2; k++) {
    const keep = new Uint8Array(N * N);
    for (const p of inner) keep[p] = 1;
    const next = inner.filter((p) => neighbours(p).length === 4 && neighbours(p).every((q) => keep[q]));
    if (next.length < 10) break;
    inner = next;
  }
  const lums = inner.map((p) => lum(px[3 * p], px[3 * p + 1], px[3 * p + 2])).sort((a, b) => a - b);
  return { empty: false, bg: bgLum, shape, h: bh / N, bright: lums[lums.length >> 1] };
}

function neighbours(p: number): number[] {
  const i = Math.floor(p / N), j = p % N;
  const out: number[] = [];
  if (i > 0) out.push(p - N);
  if (i < N - 1) out.push(p + N);
  if (j > 0) out.push(p - 1);
  if (j < N - 1) out.push(p + 1);
  return out;
}

// ---- Reading the board ----

// Piece sets differ in proportions, but pawns are always the shortest pieces: measure height from pawn (0) to tallest (1).
export interface Scale {
  low: number;
  high: number;
}
const zOf = (h: number, s: Scale) => (s.high > s.low ? (h - s.low) / (s.high - s.low) : 0.5);

export const makeTemplate = (f: Feat, type: PieceType, scale: Scale): Template => ({ type, shape: f.shape, z: zOf(f.h, scale) });

function similarity(f: Feat, t: Template, scale: Scale): number {
  let inter = 0, union = 0;
  for (let i = 0; i < f.shape.length; i++) {
    inter += Math.min(f.shape[i], t.shape[i]);
    union += Math.max(f.shape[i], t.shape[i]);
  }
  return inter / (union || 1) - 0.3 * Math.abs(zOf(f.h, scale) - t.z);
}

export function readBoard(img: Img, templates: Template[]): Detected | null {
  const found = findBoard(img);
  if (!found) return null;
  const { grid, feats } = found;

  const occ = feats.flatMap((f, i) => (f.empty ? [] : [i]));
  if (occ.length < 2) return null;
  // Pawn height: the short end of the pieces on the board (openings have plenty of pawns).
  const heights = occ.map((i) => feats[i].h).sort((a, b) => a - b);
  const scale = { low: heights[Math.floor(heights.length * 0.2)], high: heights.at(-1)! };

  // Colour: split piece brightness in two (2-means).
  const brights = occ.map((i) => feats[i].bright);
  let thr = (Math.min(...brights) + Math.max(...brights)) / 2;
  for (let k = 0; k < 10; k++) {
    const hi = brights.filter((b) => b >= thr), lo = brights.filter((b) => b < thr);
    if (!hi.length || !lo.length) break;
    thr = (hi.reduce((a, b) => a + b) / hi.length + lo.reduce((a, b) => a + b) / lo.length) / 2;
  }
  const spread = Math.max(...brights) - Math.min(...brights);
  const white = (i: number) => feats[i].bright >= thr;

  // Type scores, best template per type.
  const scores = new Map<number, Record<PieceType, number>>();
  for (const i of occ) {
    const s = Object.fromEntries(TYPES.map((t) => [t, -Infinity])) as Record<PieceType, number>;
    for (const t of templates) s[t.type] = Math.max(s[t.type], similarity(feats[i], t, scale));
    scores.set(i, s);
  }
  const ranked = (i: number, not: PieceType[] = []) => TYPES.filter((t) => !not.includes(t)).sort((a, b) => scores.get(i)![b] - scores.get(i)![a]);
  const type = new Map(occ.map((i) => [i, ranked(i)[0]]));

  // Chess rules the matcher doesn't know: one king a side, no pawns on the first or last rank.
  for (const side of [true, false]) {
    const mine = occ.filter((i) => white(i) === side);
    if (!mine.length) continue;
    // The king is the piece that looks most like a king compared with anything else it could be
    // (the real one may be under an arrow, so this can pick a piece whose best guess was something else).
    const pref = (i: number) => scores.get(i)!.k - scores.get(i)![ranked(i, ['k'])[0]];
    const king = mine.reduce((a, b) => (pref(b) > pref(a) ? b : a));
    for (const i of mine) if (i === king) type.set(i, 'k');
    for (const i of mine) if (i !== king && type.get(i) === 'k') type.set(i, ranked(i, ['k'])[0]);
  }
  for (const i of occ) if ((i < 8 || i >= 56) && type.get(i) === 'p') type.set(i, ranked(i, ['p', 'k'])[0]);

  const row = (i: number) => Math.floor(i / 8);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  const whiteBottom = mean(occ.filter(white).map(row)) >= mean(occ.filter((i) => !white(i)).map(row));

  const squares: (string | null)[] = feats.map(() => null);
  const unsure = feats.map(() => false);
  for (const i of occ) {
    const t = type.get(i)!;
    squares[i] = white(i) ? t.toUpperCase() : t;
    const s = scores.get(i)!;
    const margin = s[t] - Math.max(...TYPES.filter((x) => x !== t).map((x) => s[x]));
    unsure[i] = margin < 0.04 || Math.abs(feats[i].bright - thr) < spread * 0.15;
  }
  const confidence = 1 - unsure.filter(Boolean).length / occ.length;
  return { grid, squares, unsure, feats, scale, whiteBottom, confidence };
}

// How many squares sit close to their colour (light or dark, alternating). 0 if the two colours don't differ.
function checkerFit(feats: Feat[]): number {
  const parity = (i: number) => (Math.floor(i / 8) + (i % 8)) % 2;
  const m = [0, 1].map((k) => {
    const xs = feats.filter((_, i) => parity(i) === k).map((f) => f.bg).sort((a, b) => a - b);
    return xs[xs.length >> 1];
  });
  const gap = Math.abs(m[0] - m[1]);
  if (gap < 5) return 0;
  return feats.filter((f, i) => Math.abs(f.bg - m[parity(i)]) < gap * 0.3).length;
}

// Image-order squares to a FEN board. Image index i is board index i (a8 first) with White at the bottom,
// 63 - i with Black at the bottom.
export const boardIndex = (i: number, whiteBottom: boolean) => (whiteBottom ? i : 63 - i);

export function toPlacement(squares: (string | null)[], whiteBottom: boolean): string {
  const b = whiteBottom ? squares : [...squares].reverse();
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let s = '', gap = 0;
    for (const sq of b.slice(r * 8, r * 8 + 8)) {
      if (!sq) gap++;
      else {
        s += (gap || '') + sq;
        gap = 0;
      }
    }
    rows.push(s + (gap || ''));
  }
  return rows.join('/');
}

export function fromPlacement(placement: string): (string | null)[] {
  return placement.split('/').flatMap((r) => [...r].flatMap((ch) => (/\d/.test(ch) ? Array(+ch).fill(null) : [ch])));
}
