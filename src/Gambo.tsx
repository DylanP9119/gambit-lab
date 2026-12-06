import { useState } from 'react';

const KEY = 'gambit-lab-gambo';

// Gambo's face: a knight in shades.
function Face() {
  return (
    <svg className="gambo-face" width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
      <rect x="1" y="1" width="54" height="54" rx="16" fill="#151c08" stroke="#3a4a14" strokeWidth="2" />
      <path
        d="M16 47h25l-2-7c5-5 7-12 4-19-2-6-7-10-12-11l-2-4-3 5c-5 2-9 6-11 11l-3 7 3 3 6-2 5-3c0 4-2 7-6 10l-4 10z"
        fill="#C6FF3D"
      />
      <path d="M20 22h20l-1 5c-1 2-4 2-6 0l-1-2h-2l-1 2c-2 2-5 2-6 0z" fill="#0B0D12" />
      <path d="M24 23l3 0" stroke="#3DD9FF" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M24 34c2 1 5 1 7-1" fill="none" stroke="#0B0D12" strokeWidth="2" strokeLinecap="round" />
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
