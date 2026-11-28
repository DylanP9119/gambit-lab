// Small synthesized sound effects (Web Audio, no files). Off switch kept in localStorage.
export type Sfx = 'move' | 'capture' | 'good' | 'miss' | 'perfect';

const KEY = 'gambit-lab-sound';
export const soundOn = () => localStorage.getItem(KEY) !== 'off';
export const setSoundOn = (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off');

// [frequency Hz, start s, length s] per note
const NOTES: Record<Sfx, [number, number, number][]> = {
  move: [[520, 0, 0.05]],
  capture: [[380, 0, 0.06], [300, 0.04, 0.07]],
  good: [[660, 0, 0.08], [990, 0.07, 0.12]],
  miss: [[220, 0, 0.16], [180, 0.12, 0.2]],
  perfect: [[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.12], [1047, 0.3, 0.3]],
};

let ctx: AudioContext | null = null;

export function sfx(kind: Sfx) {
  if (!soundOn()) return;
  ctx ??= new AudioContext();
  const t0 = ctx.currentTime;
  for (const [f, start, len] of NOTES[kind]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'miss' ? 'sawtooth' : 'triangle';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, t0 + start);
    gain.gain.exponentialRampToValueAtTime(0.12, t0 + start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + len);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0 + start);
    osc.stop(t0 + start + len + 0.02);
  }
}

// Move sound for a SAN: captures sound different.
export const moveSfx = (san: string) => sfx(san.includes('x') ? 'capture' : 'move');
