import { useState } from 'react';

const KEY = 'gambit-lab-gambo';

// Gambo's face: a pawn in shades with a gambler's smirk.
function Face() {
  return (
    <svg className="gambo-face" width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
      <defs>
        <linearGradient id="gb-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E6FF9E" />
          <stop offset="0.55" stopColor="#C6FF3D" />
          <stop offset="1" stopColor="#8FC21A" />
        </linearGradient>
        <linearGradient id="gb-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1B2410" />
          <stop offset="1" stopColor="#11160A" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="54" height="54" rx="16" fill="url(#gb-bg)" stroke="#2E3B10" strokeWidth="1.5" />
      <ellipse cx="28" cy="49.5" rx="15" ry="2" fill="#000" opacity="0.35" />
      <path d="M12.5 47.5c0-2.2 1.8-4 4-4h23c2.2 0 4 1.8 4 4v0.5h-31z" fill="url(#gb-body)" />
      <path d="M20 34.5c0.6 3.6-0.8 6.6-3.8 9h23.6c-3-2.4-4.4-5.4-3.8-9z" fill="url(#gb-body)" />
      <rect x="16.5" y="30" width="23" height="5" rx="2.5" fill="url(#gb-body)" />
      <circle cx="28" cy="19" r="11.5" fill="url(#gb-body)" />
      <path d="M18.2 25a11.5 11.5 0 0 0 19.6 0a12.5 12.5 0 0 1-19.6 0z" fill="#6E9A10" opacity="0.35" />
      <ellipse cx="23.5" cy="12.5" rx="4" ry="2.2" fill="#fff" opacity="0.45" transform="rotate(-25 23.5 12.5)" />
      <path d="M16.6 17.2h22.8" stroke="#0B0D12" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="18" y="16" width="9" height="6" rx="2.6" fill="#0B0D12" />
      <rect x="29" y="16" width="9" height="6" rx="2.6" fill="#0B0D12" />
      <path d="M19.8 18.2l2.6-1.2M30.8 18.2l2.6-1.2" stroke="#3DD9FF" strokeWidth="1.2" strokeLinecap="round" opacity="0.9" />
      <path d="M24 25.2c2.2 1.9 5.6 2 8.6-0.6" fill="none" stroke="#0B0D12" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M32.6 24.6l0.9-1.1" stroke="#0B0D12" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

// Gambo in a speech bubble. He can be sent away; the choice is remembered in this browser.
export function Gambo({ says }: { says: string }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(KEY) === 'off');
  const toggle = (off: boolean) => {
    localStorage.setItem(KEY, off ? 'off' : 'on');
    setHidden(off);
  };
  if (hidden) {
    return (
      <button type="button" className="btn ghost gambo-back" onClick={() => toggle(false)}>
        Bring Gambo back
      </button>
    );
  }
  return (
    <div className="gambo">
      <Face />
      <div className="gambo-bubble">
        <span className="gambo-name">Gambo</span>
        <p key={says} aria-live="polite">
          {says}
        </p>
      </div>
      <button type="button" className="gambo-close" onClick={() => toggle(true)} aria-label="Hide Gambo">
        ×
      </button>
    </div>
  );
}
