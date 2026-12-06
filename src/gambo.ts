// Gambo, the gambit-loving knight who talks to you during drills. Fixed lines per event, so it works offline and
// never makes up chess advice: the facts stay in the cards next to him, Gambo only reacts.
export type GamboEvent = 'start' | 'book' | 'sac' | 'miss' | 'perfect' | 'trap' | 'done' | 'free' | 'win' | 'lose' | 'draw';

const LINES: Record<GamboEvent, string[]> = {
  start: [
    "Cards on the table, kid. Let's see if you remember this one.",
    'New line. Same rules: no peeking, no fear.',
    'Shuffle up. Your move.',
    "I've got a good feeling about this hand.",
  ],
  book: [
    'Book move. Smooth.',
    "That's the one. Keep it rolling.",
    'Clean. The masters would nod.',
    "Right out of the playbook. I like it.",
    'Yes! Next card.',
  ],
  sac: [
    "Now THAT'S my kind of move. Throw it in!",
    'Free material for the taking... or is it? Love it.',
    "A sacrifice! Fortune favours the bold, baby.",
    "Giving it away with a smile. That's the gambit spirit.",
  ],
  miss: [
    "Ooh, that's not the card I'd have played.",
    "Bad beat. Shake it off and try again.",
    'Close, but the house wins this round.',
    "Not quite, kid. Check the notes, then hit me again.",
    "Even I fold sometimes. Try again.",
  ],
  perfect: [
    "Perfect line! Drinks are on me.",
    'Flawless. You played it like you wrote it.',
    "Jackpot! Not a single wrong move.",
    "Royal flush. Nothing more to say.",
  ],
  trap: [
    'Trap sprung! Somebody just walked into a very bad night.',
    'And the door slams shut. Beautiful.',
    "That's how you punish greed. I'm almost proud.",
  ],
  done: [
    'Line done. A few bruises, but you got there.',
    "Finished! Run it again and make it clean.",
    "Not bad. Next time, no slip-ups.",
  ],
  free: [
    "Let's play it out. I'll go easy on you... maybe.",
    "Off the script now. Show me what you've got.",
    'Real chess time. My bot buddy is about 1500, play sharp.',
  ],
  win: ["Checkmate! Remind me never to bet against you.", "You took the whole pot. Respect."],
  lose: ["Ouch. The bot cashed in. Review it and come back stronger.", "Mated. It happens to the best gamblers."],
  draw: ['A draw. Everyone keeps their chips.', "Split pot. Fair enough."],
};

// A line for the event, never the one he just said.
export function gamboSays(event: GamboEvent, last?: string, rand = Math.random): string {
  const pool = LINES[event].filter((l) => l !== last);
  return pool[Math.floor(rand() * pool.length)];
}
