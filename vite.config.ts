import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Cross-origin isolation unlocks SharedArrayBuffer, which multi-threaded Stockfish needs.
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [react()],
  base: './', // relative paths, so it also works from a sub-folder such as GitHub Pages' /gambit-lab/
  server: { headers },
  preview: { headers },
});
