import { defineConfig } from 'vite';

// Builds the Chrome extension into extension/dist (load that folder unpacked). Separate from the site build.
// public/ (manifest.json, sync.js) is copied as-is; content.ts becomes coach.js.
export default defineConfig({
  root: 'extension',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    minify: false, // readable for Chrome Web Store review
    lib: { entry: 'content.ts', formats: ['iife'], name: 'gambitLabCoach', fileName: () => 'coach.js' },
  },
});
