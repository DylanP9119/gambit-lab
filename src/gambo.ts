// Gambo, the pawn who comments during drills. Fixed lines per event, so it works offline and never makes up chess
// advice: the facts stay in the cards next to him. He stays quiet on ordinary book moves.
export type GamboEvent = 'start' | 'sac' | 'miss' | 'perfect' | 'trap' | 'done' | 'free' | 'win' | 'lose' | 'draw';

const LINES: Record<GamboEvent, string[]> = {
  start: ['Your move.', 'New line. Play it from memory.'],
  sac: ['Nice sacrifice.', 'Good, that sacrifice is book.'],
  miss: ['Not the book move. Check the notes.', 'Not quite. Try again.'],
  perfect: ['Perfect line.', 'No mistakes. Well done.'],
  trap: ['Trap complete.', 'Trap sprung.'],
  done: ['Line done. Run it again for a clean one.', 'Finished. Try it once more.'],
  free: ['Playing on against the bot.', 'Off the line now. Good luck.'],
  win: ['Checkmate. You win.', 'You won.'],
  lose: ['The bot won. Review the game.', 'Lost this one. Review it.'],
  draw: ['Draw.', 'A draw.'],
};

// A line for the event, never the one he just said.
export function gamboSays(event: GamboEvent, last?: string, rand = Math.random): string {
  const pool = LINES[event].filter((l) => l !== last);
  return pool[Math.floor(rand() * pool.length)];
}
