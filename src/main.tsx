import { createRoot } from 'react-dom/client';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.cburnett.css';
import './styles.css';
import { App } from './App.tsx';

// No StrictMode: its double mount would start two 94 MB engines in dev.
createRoot(document.getElementById('root')!).render(<App />);

// Installable on phones, and works offline once opened. Not in dev: a cached page would hide your edits.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
