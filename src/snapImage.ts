import cburnett from 'chessground/assets/chessground.cburnett.css?raw';
import { squareFeat, makeTemplate, TYPES, type Img, type Template } from './vision.ts';

export async function fileToImg(file: Blob): Promise<Img> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error("That file isn't an image the browser can read. Use a PNG or JPG.");
  }
  const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!;
  ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, bmp.width, bmp.height);
}

const ROLE = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
let builtIn: Promise<Template[]> | null = null;

// Templates from the board's own piece set (cburnett), drawn on a neutral square and read the same way as a screenshot.
export function builtInTemplates(): Promise<Template[]> {
  builtIn ??= (async () => {
    const S = 96;
    const out: Template[] = [];
    for (const color of ['white', 'black']) {
      const feats = await Promise.all(
        TYPES.map(async (t) => {
          const url = new RegExp(`piece\\.${ROLE[t]}\\.${color}\\s*\\{[^}]*url\\('([^']+)'\\)`).exec(cburnett)![1];
          const img = new Image();
          img.src = url;
          await img.decode();
          const ctx = new OffscreenCanvas(S, S).getContext('2d')!;
          ctx.fillStyle = '#808080';
          ctx.fillRect(0, 0, S, S);
          ctx.drawImage(img, 0, 0, S, S);
          return squareFeat(ctx.getImageData(0, 0, S, S), 0, 0, S, S);
        }),
      );
      const scale = { low: feats[TYPES.indexOf('p')].h, high: Math.max(...feats.map((f) => f.h)) };
      out.push(...feats.map((f, k) => makeTemplate(f, TYPES[k], scale)));
    }
    return out;
  })();
  return builtIn;
}
