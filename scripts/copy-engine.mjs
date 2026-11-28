// Copies the Stockfish 19 WASM engines into public/ so they are served as-is (the .js finds its .wasm by name).
import { cpSync, mkdirSync } from 'node:fs';

// The lite builds (smaller net, ~2 MB) are for phones; see src/engine.ts.
const files = ['stockfish-19.js', 'stockfish-19.wasm', 'stockfish-19-single.js', 'stockfish-19-single.wasm'];
files.push(...files.map((f) => f.replace('stockfish-19', 'stockfish-19-lite')));
mkdirSync('public/stockfish', { recursive: true });
for (const f of files) cpSync(`node_modules/stockfish/bin/${f}`, `public/stockfish/${f}`);
