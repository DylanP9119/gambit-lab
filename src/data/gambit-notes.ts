// Why each well-known gambit is played: the plan behind the sacrifice, written by hand. scripts/extend-gambits.ts puts
// these in front of the engine facts (what you give up, Stockfish's verdict at move 12) in each gambit's ideas.
// Keyed by gambit id. Only established ideas: a gambit without a note shows the engine facts alone.
export const NOTES: Record<string, string> = {
  'gambit-queen-s-gambit':
    "Not a real sacrifice: if Black takes on c4 White regains the pawn easily (e3 and Bxc4, or Qa4+). The point is to pull Black's d-pawn away from the centre so White can build it with e4.",
  'gambit-benko-gambit':
    'Black gives the b-pawn for open a- and b-files. With Bg7, Qa5 and rooks on a8 and b8, Black presses on the queenside for the whole game, often happy to trade into an endgame a pawn down.',
  'gambit-king-s-gambit':
    "White gives the f-pawn to pull Black's e-pawn away from the centre, then plays d4 and opens the f-file against f7. Black's best tries hold the pawn with ...g5 or hit back in the centre with ...d5.",
  'gambit-sicilian-defense-smith-morra-gambit':
    "White gives a pawn for quick development: Nc3, Bc4, Nf3, O-O, Qe2 and Rd1 aim at d6 and f7 while Black's queenside sleeps. Black should develop calmly and not grab more.",
  'gambit-indian-defense-budapest-gambit':
    'Black gives the e-pawn and wins it back with ...Ng4xe5 in most lines, attacking with ...Bb4+ and ...Qe7 along the way. White can keep the pawn only by playing carefully.',
  'gambit-scotch-game-scotch-gambit':
    "White leaves the d4 pawn and develops with Bc4, aiming at f7. If Black takes on d4 or plays ...Nf6, White gets e5 and fast attacks; Black's safe answer is ...Bc5 or ...Nf6 with ...d5.",
  'gambit-italian-game-scotch-gambit':
    "White plays d4 early and leaves the pawn: after ...exd4 comes O-O and e5, chasing Black's knight while the Bc4 eyes f7. The Max Lange Attack is the sharpest branch.",
  'gambit-semi-slav-defense-marshall-gambit':
    'White plays e4 and, after ...Bb4+ and ...Qxd4, gives a pawn for the dark squares: Black has no dark-squared bishop and the d6 and f6 squares are weak.',
  'gambit-italian-game-evans-gambit':
    "White gives the b-pawn to deflect Black's bishop, then c3 and d4 build a big centre with tempo. The diagonal to f7 and quick castling give lasting pressure.",
  'gambit-queen-s-gambit-declined-albin-countergambit':
    'Black gives the e-pawn for a cramping pawn on d4. The trap 4.e3? Bb4+ 5.Bd2 dxe3 6.Bxb4 exf2+ 7.Ke2 fxg1=N+ is the famous point; against best play White keeps the pawn.',
  'gambit-vienna-game-vienna-gambit':
    "White plays f4 after Nc3 to open the f-file and push e5 with tempo on Black's knight. Black's sound answer is ...d5, hitting back in the centre at once.",
  'gambit-scandinavian-defense-portuguese-gambit':
    "Black gives the d5 pawn for very quick development: ...Bg4, ...Nxd5 and ...Nc6 hit d4 and pin White's pieces before White can castle.",
  'gambit-dutch-defense-staunton-gambit':
    "White gives the e-pawn against the Dutch to open lines toward Black's loosened king: Nc3, Bg5 and f3 aim to win it back with an attack.",
  'gambit-king-s-gambit-declined-falkbeer-countergambit':
    "Black answers the King's Gambit by giving a pawn back at once with ...d5 and ...e4, cramping White and leaving White's king exposed after f4.",
  'gambit-sicilian-defense-wing-gambit':
    "White gives the b-pawn to deflect Black's c-pawn, then a3 and d4 aim for a big centre. Black usually returns the pawn with ...d5 and gets free play.",
  'gambit-blackmar-diemer-gambit':
    'White gives the e-pawn (then often f3 for another) to open the f-file and develop fast for a kingside attack with Bd3, Qe1-h4 and Rf1.',
  'gambit-danish-gambit':
    'White gives two pawns for two long diagonals: Bc4 hits f7 and Bb2 rakes the long diagonal at g7 and the king. Black can return material with ...d5 to defuse it.',
  'gambit-elephant-gambit':
    'Black hits back in the centre at move 2 with ...d5. The pawn usually stays lost, and White gets a clear plus with simple development.',
  'gambit-latvian-gambit':
    "Black plays ...f5 against Nf3, a King's Gambit with colours reversed and a tempo down. White's Nxe5 and Qh5+ ideas exploit the weak e8-h5 diagonal.",
  'gambit-englund-gambit':
    'Black gives the e-pawn after 1.d4 and hopes for traps such as ...Qe7, ...Qb4+ and ...Qxb2. White keeps a clean extra pawn by developing normally (Nf3, Nc3, Bd2).',
  'gambit-bird-opening-from-s-gambit':
    "Black gives the e-pawn against 1.f4 to open lines at White's king: ...d6, ...Bd6 and ...g5 or ...Qh4+ go straight at the weakened e1-h4 diagonal.",
  'gambit-four-knights-game-halloween-gambit':
    'White gives a knight on e5 for two centre pawns: d4, e4, then pawns chase Black\'s knights. It is a shock weapon; a calm defender keeps the extra piece.',
  'gambit-italian-game-jerome-gambit':
    "White gives a bishop on f7 and a knight on e5 to drag Black's king out. Against good defence it simply loses a piece; it wins only quick games against unprepared opponents.",
  'gambit-petrov-s-defense-stafford-gambit':
    "Black gives the e-pawn after 3.Nxe5 Nc6 4.Nxc6 dxc6 for open lines and many traps around f2 and e4 (...Bc5, ...Ng4). With d3, Be2 and careful play White keeps a clean extra pawn.",
  'gambit-irish-gambit':
    "White gives a knight for a pawn with 3.Nxe5 Nxe5, then d4 and f4 to chase the knight and take the centre. The two centre pawns aren't worth a piece: Black keeps it with simple moves like ...Nc6 and ...Nf6.",
  'gambit-petrov-s-defense-cochrane-gambit':
    "White gives a knight on f7 to drag Black's king into the centre, then d4, Nc3 and Bc4 against it. It is a dangerous practical try, but Black keeps the piece with careful defence.",
  'gambit-king-s-gambit-accepted-muzio-gambit':
    "White leaves the knight on f3 to be taken by ...g4 and castles instead: two pieces and the open f-file aim at f7. Wild and only for players who know it.",
  'gambit-ruy-lopez-schliemann-defense-jaenisch-gambit':
    "Black plays ...f5 against the Ruy Lopez to open the f-file and fight for e4, a reversed King's Gambit with extra tempo. White's main reply is 4.Nc3.",
  'gambit-italian-game-rousseau-gambit':
    "Black plays ...f5 against Bc4, attacking e4 and opening the f-file. White's Bc4 already eyes the weakened g8 square and the e6 diagonal, so it is risky.",
  'gambit-zukertort-opening-tennison-gambit':
    "White gives the e-pawn after 1.Nf3 d5 2.e4 for quick piece play: Ng5 hits e4 and f7, and Bc4 adds to it. Black keeps the pawn with ...Nf6 and ...e6.",
  'gambit-vienna-gambit':
    "White plays f4 after Nc3 to open the f-file and push e5 with tempo on Black's knight. Black's sound answer is ...d5, hitting back in the centre at once.",
  'gambit-bishop-s-opening-urusov-gambit':
    'White leaves the d4 pawn after Bc4 and d4, developing fast with Nf3 and O-O against Black\'s centre king. Black can keep the pawn but must be careful around f7 and e5.',
  'gambit-scandinavian-defense-icelandic-palme-gambit':
    "Black gives a second pawn with ...e6 after 1.e4 d5 2.exd5 Nf6 3.c4 for a big lead in development and open lines against White's king.",
  'gambit-grob-opening-grob-gambit':
    "White plays 1.g4 and after ...d5 2.Bg2 gives the g-pawn for pressure on the long diagonal at b7 and d5. It weakens White's own king, so it is mostly a surprise.",
  'gambit-king-s-gambit-accepted-kieseritzky-gambit':
    "After ...g5 White plays h4 and Ne5, breaking Black's pawn chain on the kingside and aiming at f7 and the weakened g5 and h5 squares.",
};
