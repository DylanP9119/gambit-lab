import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTERS } from '../src/data/starters.ts';
import { GAMBITS } from '../src/data/gambits.ts';
import { parseGame } from '../src/game.ts';
import { buildRepertoire, type Repertoire } from '../src/repertoire.ts';
import { isBotGame, judge, makeBook, plySan, possibleOpenings, reviewUrl, trapChance } from './coach.ts';
import { TRAPS } from '../src/data/traps.ts';

const reps = STARTERS.map(buildRepertoire);
const white = makeBook(reps, 'w');
const black = makeBook(reps, 'b');
const play = (s: string) => s.split(' ').filter(Boolean);

test('the gate opens for chess.com computer games only', () => {
  for (const ok of ['https://www.chess.com/play/computer', 'https://www.chess.com/play/computer/discover?x=1', 'https://www.chess.com/play/computer#'])
    assert.ok(isBotGame(ok), ok);
  for (const off of [
    'https://www.chess.com/play/online',
    'https://www.chess.com/game/live/123',
    'https://www.chess.com/game/daily/123',
    'https://www.chess.com/game/computer/123',
    'https://www.chess.com/play/computerfoo',
    'https://www.chess.com/analysis?url=/play/computer',
    'http://www.chess.com/play/computer',
    'https://chess.com.evil.example/play/computer',
  ])
    assert.ok(!isBotGame(off), off);
});

test('book moves, across every repertoire of your colour', () => {
  assert.equal(judge(white, []).text, 'Coach on. Your move.');
  assert.match(judge(white, play('e4')).text, /^Book move ✓ · /); // both White repertoires start 1.e4
  assert.equal(judge(white, play('e4 e5')).text, 'The bot stayed in book · Italian Game');
  assert.equal(judge(white, play('e4 c5 Nf3')).text, 'Book move ✓ · Sicilian Najdorf: English Attack'); // the other White repertoire
  assert.equal(judge(black, play('e4')).text, 'The bot stayed in book · Caro-Kann Defence');
  assert.equal(judge(black, play('e4 c6')).tone, 'ok');
});

test('a wrong move gets the book move; the hint before your move is the piece type only', () => {
  const v = judge(white, play('e4 e5 Nf3 Nc6 Nc3'));
  assert.equal(v.tone, 'warn');
  assert.equal(v.text, "Not in your opening. The book move is Bc4. Use chess.com's undo and try again.");
  assert.equal(judge(white, play('e4 e5 Nf3 Nc6 Nc3 Nf6')).text, 'Off: you left your lines at move 3 (book: Bc4).');
  // Hints: before your move, piece type only, never a square.
  assert.equal(judge(white, play('e4 e5 Nf3 Nc6')).hint, 'Hint: think about a bishop move.');
  assert.equal(judge(black, play('e4')).hint, 'Hint: think about a pawn move.');
  assert.equal(judge(white, []).hint, 'Hint: think about a pawn move.');
  assert.equal(judge(white, play('e4')).hint, undefined); // the bot's turn
  for (const sans of [play('e4 e5 Nf3 Nc6'), play('e4'), play('e4 c6 d4 d5 e5')]) {
    const h = judge(sans.length % 2 ? black : white, sans).hint ?? '';
    assert.doesNotMatch(h, /[a-h][1-8]/);
  }
});

test('the coach turns off when the game leaves the opening', () => {
  assert.equal(judge(white, play('e4 e5 Nf3 Nc6 Nc3 Nf6')).text, 'Off: you left your lines at move 3 (book: Bc4).');
  assert.equal(judge(white, play('e4 d5')).text, 'Off: the bot left your lines.');
  const pianissimo = play('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 a4 Ba7 h3');
  assert.match(judge(white, pianissimo).text, /end of your prepared line/);
  assert.equal(judge(white, [...pianissimo, 'Re8']).text, 'Off: your prepared line ends here.');
  // A 32-ply line: in book through move 15, off from move 16 on.
  const dance = Array.from({ length: 8 }, () => play('Nf3 Nf6 Ng1 Ng8')).flat();
  const long: Repertoire = { id: 'x', name: 'Dance', eco: '', color: 'w', ideas: '', notes: {}, lines: [{ id: 'l', name: 'l', moves: dance }] };
  const book = makeBook([long], 'w');
  assert.equal(judge(book, dance.slice(0, 30)).tone, 'ok');
  assert.equal(judge(book, dance.slice(0, 31)).text, 'Off: past move 15, the opening is over.');
});

test('no repertoire, misread moves', () => {
  assert.match(judge(makeBook([], 'b'), []).text, /No Black repertoire/);
  assert.throws(() => judge(white, play('e4 Ke7')));
});

test('review link carries the game to Snap & Check', () => {
  const sans = play('e4 c5 Nf3 d6 Bb5+ Nd7');
  const url = reviewUrl('http://localhost:5173/', sans, '0-1');
  assert.ok(url.startsWith('http://localhost:5173/#snap?pgn='));
  const pgn = new URLSearchParams(url.split('?')[1]).get('pgn')!;
  assert.equal(pgn, '1.e4 c5 2.Nf3 d6 3.Bb5+ Nd7 0-1');
  assert.deepEqual(parseGame(pgn), sans);
});

test('still possible: openings for your side (gambits too); the book check uses your own lines or the one you pick', () => {
  const all = [...reps.map((r) => ({ ...r, own: true })), ...GAMBITS.map((d) => ({ ...buildRepertoire(d), own: false }))];
  const list = possibleOpenings(all, play('e4'), 'b');
  assert.equal(list[0].name, 'Caro-Kann Defence');
  assert.ok(list.some((p) => p.name.startsWith('Scandinavian') && p.lines > 0));
  assert.equal(makeBook(all, 'b').reps.length, makeBook(reps, 'b').reps.length);
  assert.deepEqual(possibleOpenings(all, play('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O a4 a5 Re1 h6 h3 Be6 Nbd2 Re8 Bb5 Bd7 Nf1 Qc8 Ng3 Nh7 d4 exd4 cxd4 Bb6 Be3'), 'w'), []);
  // Picking the Danish Gambit: its moves are book, the Italian's aren't.
  const danish = makeBook(all, 'w', 'gambit-danish-gambit');
  assert.deepEqual(danish.reps.map((r) => r.name), ['Danish Gambit']);
  assert.equal(judge(danish, play('e4 e5 d4')).tone, 'ok');
  assert.equal(judge(danish, play('e4 e5 Nf3')).tone, 'warn');
});

test('plySan reads chess.com moves in text and figurine notation', () => {
  const text = (t: string) => ({ nodeType: 3, textContent: t, childNodes: [] });
  const fig = (p: string) => ({ nodeType: 1, textContent: '', childNodes: [], getAttribute: (a: string) => (a === 'data-figurine' ? p : null) });
  const span = (...kids: object[]) => ({ nodeType: 1, textContent: null, childNodes: kids, getAttribute: () => null });
  const ply = (...kids: object[]) => span(text(' '), span(...kids), text(' '));
  assert.equal(plySan(ply(text('e4 '))), 'e4');
  assert.equal(plySan(ply(text('Nf3 '))), 'Nf3');
  assert.equal(plySan(ply(fig('N'), text('f3 '))), 'Nf3'); // figurine: used to read as "N"
  assert.equal(plySan(ply(fig('B'), text('xc6+ '))), 'Bxc6+');
  assert.equal(plySan(ply(text('e8='), fig('Q'), text(' '))), 'e8=Q');
  assert.equal(plySan(ply(text('O-O '))), 'O-O');
});

test('trap chance: named on your move when the bot can fall for a trap that mates or wins material', () => {
  const reps = [...TRAPS, ...GAMBITS].map(buildRepertoire);
  const sans = 'e4 e5 Nf3 d6 Bc4 Bg4'.split(' ');
  assert.match(trapChance(reps, sans, 'w')?.name ?? '', /Légal/);
  assert.equal(trapChance(reps, sans, 'w')?.wins, 'checkmate');
  assert.equal(trapChance(reps, sans.slice(0, 5), 'w'), null); // the bot's move
  assert.equal(trapChance(reps, ['e4', 'e5'], 'w')?.name, "Scholar's Mate"); // not a gambit that only wins material back
  assert.equal(trapChance(reps, 'e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6'.split(' '), 'b'), null); // Stafford: taking back the knight is no win
  assert.equal(trapChance(reps, 'e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 d3'.split(' '), 'b')?.wins, 'checkmate');
});

test('trap chance: the Fried Liver counts as a winning attack once the bot takes back on d5', () => {
  const reps = TRAPS.map(buildRepertoire);
  const sans = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5'.split(' ');
  assert.deepEqual(trapChance(reps, sans, 'w'), { name: 'Fried Liver Attack', wins: 'a winning attack' });
  assert.equal(trapChance(reps, sans.slice(0, 8), 'w'), null);
});
