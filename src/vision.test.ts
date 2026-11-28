import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findGrid, readBoard, squareFeat, makeTemplate, toPlacement, fromPlacement, TYPES, type Img, type PieceType } from './vision.ts';

type RGB = [number, number, number];

function canvas(w: number, h: number, c: RGB): Img {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...c, 255], 4 * i);
  return { width: w, height: h, data };
}
function fill(img: Img, inside: (x: number, y: number) => boolean, c: RGB, x0: number, y0: number, x1: number, y1: number) {
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(img.height, Math.ceil(y1)); y++)
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(img.width, Math.ceil(x1)); x++) if (inside(x + 0.5, y + 0.5)) img.data.set(c, 4 * (y * img.width + x));
}

// Stand-in pieces: one simple silhouette per type, in unit-square coordinates.
const SHAPES: Record<PieceType, (u: number, v: number) => boolean> = {
  p: (u, v) => (u - 0.5) ** 2 + (v - 0.42) ** 2 < 0.015 || (v > 0.55 && v < 0.8 && Math.abs(u - 0.5) < 0.1 + (v - 0.55) * 0.5),
  r: (u, v) => u > 0.27 && u < 0.73 && v > 0.18 && v < 0.85 && !(v < 0.28 && Math.abs(u - 0.5) < 0.06),
  n: (u, v) => u > 0.3 && u < 0.7 && v > 0.15 && v < 0.85 && !(u < 0.45 && v < 0.45 && v > 0.25),
  b: (u, v) => ((u - 0.5) / 0.14) ** 2 + ((v - 0.45) / 0.32) ** 2 < 1 || (v > 0.72 && v < 0.85 && Math.abs(u - 0.5) < 0.25),
  q: (u, v) => v > 0.2 && v < 0.85 && Math.abs(u - 0.5) < 0.14 + (v - 0.2) * 0.35 && !(v < 0.35 && Math.abs(u - 0.5) % 0.12 < 0.05),
  k: (u, v) => (u > 0.3 && u < 0.7 && v > 0.3 && v < 0.85) || (Math.abs(u - 0.5) < 0.04 && v > 0.07 && v < 0.3) || (Math.abs(u - 0.5) < 0.12 && Math.abs(v - 0.17) < 0.035),
};

function piece(img: Img, x: number, y: number, s: number, ch: string) {
  const t = ch.toLowerCase() as PieceType;
  const at = (k: number) => (px: number, py: number) => SHAPES[t](0.5 + ((px - x) / s - 0.5) / k, 0.5 + ((py - y) / s - 0.5) / k);
  if (ch === t) fill(img, at(1), [40, 38, 36], x, y, x + s, y + s);
  else {
    fill(img, at(1), [50, 50, 50], x, y, x + s, y + s); // outline
    fill(img, at(0.88), [249, 249, 249], x, y, x + s, y + s);
  }
}

function drawBoard(img: Img, x: number, y: number, sq: number, placement: string, whiteBottom: boolean) {
  const squares = fromPlacement(placement);
  for (let i = 0; i < 64; i++) {
    const r = Math.floor(i / 8), f = i % 8;
    const light = (r + f) % 2 === 0;
    fill(img, () => true, light ? [235, 236, 208] : [119, 149, 86], x + f * sq, y + r * sq, x + (f + 1) * sq, y + (r + 1) * sq);
    const p = squares[whiteBottom ? i : 63 - i];
    if (p) piece(img, x + f * sq, y + r * sq, sq, p);
  }
}

function noise(img: Img, amount: number) {
  let seed = 7;
  for (let i = 0; i < img.data.length; i++) {
    if (i % 4 === 3) continue;
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    img.data[i] += ((seed % (2 * amount + 1)) - amount) | 0;
  }
}

function templates() {
  const out = [];
  for (const color of ['w', 'b']) {
    const feats = TYPES.map((t) => {
      const img = canvas(64, 64, [128, 128, 128]);
      piece(img, 0, 0, 64, color === 'w' ? t.toUpperCase() : t);
      return squareFeat(img, 0, 0, 64, 64);
    });
    const scale = { low: feats[TYPES.indexOf('p')].h, high: Math.max(...feats.map((f) => f.h)) };
    out.push(...feats.map((f, k) => makeTemplate(f, TYPES[k], scale)));
  }
  return out;
}

// A cluttered "screenshot": side panel with text-like stripes, board at an odd offset with a fractional square size.
function screenshot(placement: string, whiteBottom: boolean): Img {
  const img = canvas(1100, 760, [38, 36, 33]);
  for (let k = 0; k < 30; k++) fill(img, () => true, [200, 200, 200], 700, 40 + k * 22, 700 + 60 + ((k * 37) % 200), 52 + k * 22);
  drawBoard(img, 83, 57, 79.5, placement, whiteBottom);
  noise(img, 6);
  return img;
}

const ITALIAN = 'r1bqk2r/pppp1ppp/2n2n2/2b5/2BNP3/2P5/PP3PPP/RNBQK2R';

test('findGrid locates a board in a cluttered screenshot', () => {
  const g = findGrid(screenshot(ITALIAN, true))!;
  assert.ok(Math.abs(g.x - 83) <= 1.5 && Math.abs(g.y - 57) <= 1.5, `corner ${g.x},${g.y}`);
  assert.ok(Math.abs(g.sx - 79.5) < 0.3 && Math.abs(g.sy - 79.5) < 0.3, `square ${g.sx}x${g.sy}`);
});

test('readBoard reads the position, either way up', () => {
  const tpl = templates();
  for (const whiteBottom of [true, false]) {
    const d = readBoard(screenshot(ITALIAN, whiteBottom), tpl)!;
    assert.equal(d.whiteBottom, whiteBottom);
    assert.equal(toPlacement(d.squares, d.whiteBottom), ITALIAN);
    assert.ok(d.confidence > 0.9, `confidence ${d.confidence}`);
  }
});

test('no board, no position', () => {
  const img = canvas(400, 300, [30, 30, 30]);
  fill(img, () => true, [220, 220, 220], 50, 50, 350, 80);
  assert.equal(readBoard(img, templates()), null);
});

test('placement round trip', () => {
  assert.equal(toPlacement(fromPlacement(ITALIAN), true), ITALIAN);
});
