import type { RepertoireDef } from '../repertoire.ts';

// The "Traps for beginners" folder: one repertoire per trap. Each line is the trap as it goes when a newer player
// falls for it, so the drill plays their natural-looking mistake and you find the punishment.
// Line names say only what the opponent does, so the title never gives the answer away.
// Every line is checked to be legal, and the mating lines to end in mate (traps.test.ts).
export const TRAPS_FOLDER = 'Traps for beginners';

const trap = (d: Omit<RepertoireDef, 'folder'>): RepertoireDef => ({ ...d, folder: TRAPS_FOLDER });

export const TRAPS: RepertoireDef[] = [
  // ---- As White ----
  trap({
    id: 'trap-fried-liver',
    name: 'Fried Liver Attack',
    eco: 'C57',
    color: 'w',
    ideas: 'Two Knights Defence: after 4.Ng5 d5 5.exd5, the natural recapture 5…Nxd5? lets White sacrifice on f7 and drag the king into the open.',
    lines: [
      {
        name: 'Black takes back 5…Nxd5',
        pgn: `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 {Knight and bishop both hit f7, the weakest square near Black's king.}
          d5 5.exd5 Nxd5 {Natural, and a mistake: 5…Na5 is the safe move.}
          6.Nxf7 {The knight sacrifice. If the king doesn't take, the knight forks queen and rook.}
          Kxf7 7.Qf3+ {Check, and the d5 knight is pinned to the king.}
          Ke6 8.Nc3 {Pile up on the pinned knight. Black's king is stuck in the middle and White's attack keeps coming.}`,
      },
    ],
  }),
  trap({
    id: 'trap-legal-mate',
    name: "Légal's Mate",
    eco: 'C41',
    color: 'w',
    ideas: 'The pin on your knight is fake: give up the queen, and two minor pieces and a knight mate the king on e7.',
    lines: [
      {
        name: 'Black grabs the queen',
        pgn: `1.e4 e5 2.Nf3 d6 3.Bc4 Bg4 {Pins the f3 knight to the queen, or so it seems.}
          4.Nc3 g6 {A slow move. Now the trap works.}
          5.Nxe5 {Breaks the pin anyway and offers the queen.}
          Bxd1 {Greedy: the queen is bait.}
          6.Bxf7+ Ke7 7.Nd5# {Mate with three minor pieces.}`,
      },
      {
        name: 'Black takes the knight instead',
        pgn: `1.e4 e5 2.Nf3 d6 3.Bc4 Bg4 4.Nc3 g6 5.Nxe5
          dxe5 {Black sees the mate and takes the knight instead.}
          6.Qxg4 {The bishop was hanging all along: White is a pawn up.}`,
      },
    ],
  }),
  trap({
    id: 'trap-damiano',
    name: 'Punishing the Damiano Defence',
    eco: 'C40',
    color: 'w',
    ideas: '2…f6? weakens the e8–h5 diagonal. Take on e5 at once; if Black takes back, Qh5+ wins material or traps the king.',
    lines: [
      {
        name: 'Black blocks with 4…g6',
        pgn: `1.e4 e5 2.Nf3 f6 {Defends e5 with a pawn, but opens the king's diagonal.}
          3.Nxe5 {Take it anyway.}
          fxe5 4.Qh5+ g6 5.Qxe5+ {Check, and the queen now eyes the h8 rook.}
          Qe7 6.Qxh8 {A whole rook up.}`,
      },
      {
        name: 'Black steps up with 4…Ke7',
        pgn: `1.e4 e5 2.Nf3 f6 3.Nxe5 fxe5 4.Qh5+
          Ke7 5.Qxe5+ Kf7 6.Bc4+ {The king is caught in the middle with every White piece joining the hunt.}`,
      },
    ],
  }),
  trap({
    id: 'trap-caro-smothered',
    name: 'Caro-Kann Smothered Mate',
    eco: 'B17',
    color: 'w',
    ideas: 'With your queen on e2 the e7 pawn is pinned, so if …Ngf6 takes the f6 square from the king, Nd6 is smothered mate.',
    lines: [
      {
        name: 'Black develops 5…Ngf6',
        pgn: `1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7
          5.Qe2 {Sets the trap: the queen lines up with Black's king behind the e4 knight.}
          Ngf6 {The normal developing move, and a blunder here.}
          6.Nd6# {The e7 pawn is pinned, so it can't take, and the king is boxed in by its own pieces.}`,
      },
    ],
  }),
  trap({
    id: 'trap-qga-b5',
    name: "Queen's Gambit Accepted: holding the pawn with …b5",
    eco: 'D20',
    color: 'w',
    ideas: 'Beginners grab c4 and try to keep it with …b5. a4 breaks the chain, and Qf3 hits the a8 rook down the long diagonal.',
    lines: [
      {
        name: 'Black holds the pawn with 3…b5',
        pgn: `1.d4 d5 2.c4 dxc4 3.e3 {Opens the bishop's path to c4 to win the pawn back.}
          b5 {Tries to keep the extra pawn.}
          4.a4 {Attacks the pawn chain from the side.}
          c6 5.axb5 cxb5 6.Qf3 {The long diagonal is empty: the a8 rook is attacked and Black can't save both it and the queenside.}`,
      },
    ],
  }),

  trap({
    id: 'trap-scholars-mate',
    name: "Scholar's Mate",
    eco: 'C20',
    color: 'w',
    ideas: 'Queen and bishop both hit f7, which only the king defends. Many beginners develop a knight to f6 without seeing it.',
    lines: [
      {
        name: 'Black blocks with …Nf6 too late',
        pgn: `1.e4 e5 2.Bc4 {Aims at f7.} Nc6 3.Qh5 {Hits f7 and e5.}
          Nf6 {Attacks the queen, but leaves f7 to its fate. 3…g6 or 3…Qe7 holds.} 4.Qxf7# {Mate.}`,
      },
      {
        name: 'Queen first',
        pgn: `1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6 4.Qxf7#`,
      },
    ],
  }),
  trap({
    id: 'trap-petrov',
    name: "Petrov's Trap",
    eco: 'C42',
    color: 'w',
    ideas: 'In the Petrov, copying White with 3…Nxe4? is a mistake: after 4.Qe2 the e-file is open, and a knight move uncovers check from the queen.',
    lines: [
      {
        name: 'Black retreats the knight',
        pgn: `1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nxe4 {Copies White. The right move is 3…d6 first.}
          4.Qe2 {Pins the e4 knight to the king.} Nf6 {Gets out of the pin, but opens the e-file.}
          5.Nc6+ {Discovered check from the queen, and the knight hits the d8 queen.}`,
      },
    ],
  }),
  trap({
    id: 'trap-mortimer',
    name: 'Mortimer Trap',
    eco: 'C65',
    color: 'b',
    ideas: 'Ruy Lopez with …Nf6 and …Ne7: the e5 pawn looks free. After Nxe5, …c6 and …Qa5+ fork the king and the knight.',
    lines: [
      {
        name: 'White grabs e5',
        pgn: `1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 4.d3 Ne7 {Looks passive, and leaves e5 unprotected on purpose.}
          5.Nxe5 c6 {Hits the bishop.} 6.Bc4 Qa5+ {Check, and the queen hits the e5 knight.}
          7.c3 Qxe5 {Wins the knight.}`,
      },
    ],
  }),
  trap({
    id: 'trap-noahs-ark',
    name: "Noah's Ark Trap",
    eco: 'C77',
    color: 'b',
    ideas: 'Ruy Lopez: the b3 bishop has few squares. After …b5, …c5 and …c4, the pawns box it in and it is lost.',
    lines: [
      {
        name: 'White takes back with the queen',
        pgn: `1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 d6 5.d4 b5 6.Bb3 Nxd4 7.Nxd4 exd4
          8.Qxd4 {Natural, and a mistake: 8.c3 is right.} c5 {Kicks the queen.}
          9.Qd5 {Hits the a8 rook.} Be6 10.Qc6+ Bd7 11.Qd5 c4 {The b3 bishop is trapped: a pawn on every square it could go to.}`,
      },
    ],
  }),
  trap({
    id: 'trap-fishing-pole',
    name: 'Fishing Pole Trap',
    eco: 'C65',
    color: 'b',
    ideas: 'Ruy Lopez Berlin with …Ng4 and …h5: the knight is bait. If White takes it, the h-file opens and the queen mates on h2 or h1.',
    lines: [
      {
        name: 'White takes the knight',
        pgn: `1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 4.O-O Ng4 {Odd-looking: it walks into h3.}
          5.h3 h5 {Leave it there.} 6.hxg4 {Takes the bait.} hxg4 {The h-file is open.}
          7.Ne1 {The knight runs.} Qh4 {Threatens …Qh2#.} 8.f3 g3 {Mate on h2 can't be stopped.}`,
      },
    ],
  }),
  trap({
    id: 'trap-halosar',
    name: 'Halosar Trap',
    eco: 'D00',
    color: 'w',
    ideas: 'Blackmar-Diemer Gambit: White gives the d- and e-pawns for fast development and castles long. Black’s queen grabs pawns, and the d-file and the c7 square become the weak spots.',
    lines: [
      {
        name: 'Black pins the queen with …Bg4',
        pgn: `1.d4 d5 2.e4 dxe4 3.Nc3 Nf6 4.f3 {The Blackmar-Diemer Gambit.} exf3 5.Qxf3 Qxd4 {Takes a second pawn.}
          6.Be3 {Develops with tempo on the queen.} Qb4 7.O-O-O {The rook lands on the open d-file.}
          Bg4 {Attacks the queen. It looks like it wins it.}
          8.Nb5 {Ignores the threat: Nxc7 is mate, and taking the queen allows it.} Bxf3 9.Nxc7# {The d1 rook guards d7 and d8.}`,
      },
    ],
  }),
  trap({
    id: 'trap-bdg',
    name: 'Blackmar-Diemer Gambit Traps',
    eco: 'D00',
    color: 'w',
    ideas: 'After 1.d4 d5 2.e4 dxe4 3.Nc3 Nf6 4.f3, White is a pawn down for open lines on the f- and d-files. Natural-looking Black moves (taking d4, pinning the knight, saving the e4 pawn) walk into tactics on b7, f5 and f7.',
    lines: [
      {
        name: 'Teichmann: Black takes on d4 after …Bxf3',
        pgn: `1.d4 d5 2.e4 dxe4 3.Nc3 Nf6 4.f3 exf3 5.Nxf3 Bg4 6.h3 Bxf3 7.Qxf3 {Two bishops and a queen aimed at b7.}
          Qxd4 {Grabs a second pawn.} 8.Qxb7 {Hits the a8 rook: White wins it back with interest.}`,
      },
      {
        name: '4…Bf5: Black takes on c3, then d4',
        pgn: `1.d4 d5 2.e4 dxe4 3.Nc3 Nf6 4.f3 Bf5 {Holds on to e4.} 5.fxe4 Nxe4 6.Qf3 {Hits f5 and e4.}
          Nxc3 7.Qxf5 {Takes the bishop, and the c3 knight is still hanging.} Qxd4 {Grabs a pawn and hits b2.}
          8.Qc8+ {A skewer: the queen checks through the d8 square.} Qd8 9.Qxd8+ Kxd8 10.bxc3 {A piece up.}`,
      },
      {
        name: '4…Bf5: Black grabs d4 after 6.Bd3',
        pgn: `1.d4 d5 2.e4 dxe4 3.Nc3 Nf6 4.f3 Bf5 5.fxe4 Nxe4 6.Bd3 {Pins nothing yet, but lines up on e4 and b5.}
          Qxd4 {Takes the pawn.} 7.Bb5+ {Check: the only good block costs the queen.} Qd7 8.Bxd7+ Nxd7 9.Nxe4 {Queen for a bishop.}`,
      },
      {
        name: '4…Bf5 5.g4: Black takes on f3',
        pgn: `1.d4 d5 2.e4 dxe4 3.Nc3 Nf6 4.f3 Bf5 5.g4 {Hits the bishop.} exf3 {Takes a pawn instead of saving the bishop.}
          6.gxf5 f2+ 7.Kxf2 {Black's pawn is gone and White is a piece up.}`,
      },
      {
        name: '4…e5: Black opens the f-file',
        pgn: `1.d4 d5 2.e4 dxe4 3.Nc3 Nf6 4.f3 e5 {Hits back in the centre.} 5.dxe5 exf3 {Takes the pawn and leaves f6 to be hit.}
          6.Qxd8+ Kxd8 7.exf6 fxg2 8.Bxg2 {White is a piece up.}`,
      },
      {
        name: '4…e5: Black trades queens first',
        pgn: `1.d4 d5 2.e4 dxe4 3.Nc3 Nf6 4.f3 e5 5.dxe5 Qxd1+ 6.Kxd1 exf3 {The same greed.}
          7.exf6 fxg2 8.Bxg2 {A piece up again: the knight on f6 is gone and Black's pawn grab got only two pawns.}`,
      },
    ],
  }),
  trap({
    id: 'trap-icbm',
    name: 'ICBM Gambit',
    eco: 'A06',
    color: 'w',
    ideas: 'Tennison Gambit: White gives the e-pawn, then 4.d3 opens the d-file. Once the bishop has left d3, the d1 queen stares at the d8 queen. If Black wastes a move on the kingside (…h6, …g6), Nxf7 and a bishop check on g6 pull the king away from the queen, and Qxd8 takes it: a queen for a knight and bishop.',
    lines: [
      {
        name: 'Black kicks the knight with 5…h6 and takes on g6',
        pgn: `1.e4 d5 2.Nf3 dxe4 3.Ng5 {Hits the e4 pawn and eyes f7.} Nf6 4.d3 {Gives a second pawn to open the d-file.}
          exd3 5.Bxd3 h6 {Looks natural: it kicks the knight. It's the mistake.}
          6.Nxf7 {The knight takes f7 and forks the queen and the h8 rook.} Kxf7
          7.Bg6+ {The bishop sacrifice: the king has to leave the f7 square, and the d-file stays open.} Kxg6
          8.Qxd8 {Queen for a knight and bishop, and White is clearly winning.}`,
      },
      {
        name: 'Black kicks the knight with 5…h6 and steps away',
        pgn: `1.e4 d5 2.Nf3 dxe4 3.Ng5 Nf6 4.d3 exd3 5.Bxd3 h6 6.Nxf7 Kxf7
          7.Bg6+ Ke6 {Declining the bishop doesn't help: the d-file is still open.}
          8.Qxd8 {The queen falls anyway, and White is a piece up with Black's king in the middle.}`,
      },
      {
        name: 'Black plays 5…g6',
        pgn: `1.e4 d5 2.Nf3 dxe4 3.Ng5 Nf6 4.d3 exd3 5.Bxd3 g6 {Also a kingside move that ignores the d-file.}
          6.Nxf7 {Same idea.} Kxf7 7.Bxg6+ {The bishop takes with check and draws the h-pawn away.} hxg6
          8.Qxd8 {Queen for a knight and bishop again.}`,
      },
      {
        name: '1.Nf3 first: Black kicks the knight with 5…h6 and takes on g6',
        pgn: `1.Nf3 {Knight first: …d5 is Black's most common reply to 1.Nf3, far more than to 1.e4.} d5 2.e4 {Now the gambit.} dxe4 3.Ng5 {Hits the e4 pawn and eyes f7.} Nf6 4.d3 {Gives a second pawn to open the d-file.}
          exd3 5.Bxd3 h6 {Looks natural: it kicks the knight. It's the mistake.}
          6.Nxf7 {The knight takes f7 and forks the queen and the h8 rook.} Kxf7
          7.Bg6+ {The bishop sacrifice: the king has to leave the f7 square, and the d-file stays open.} Kxg6
          8.Qxd8 {Queen for a knight and bishop, and White is clearly winning.}`,
      },
      {
        name: '1.Nf3 first: Black kicks the knight with 5…h6 and steps away',
        pgn: `1.Nf3 d5 2.e4 dxe4 3.Ng5 Nf6 4.d3 exd3 5.Bxd3 h6 6.Nxf7 Kxf7
          7.Bg6+ Ke6 {Declining the bishop doesn't help: the d-file is still open.}
          8.Qxd8 {The queen falls anyway, and White is a piece up with Black's king in the middle.}`,
      },
      {
        name: '1.Nf3 first: Black plays 5…g6',
        pgn: `1.Nf3 d5 2.e4 dxe4 3.Ng5 Nf6 4.d3 exd3 5.Bxd3 g6 {Also a kingside move that ignores the d-file.}
          6.Nxf7 {Same idea.} Kxf7 7.Bxg6+ {The bishop takes with check and draws the h-pawn away.} hxg6
          8.Qxd8 {Queen for a knight and bishop again.}`,
      },
    ],
  }),
  // ---- As Black ----
  trap({
    id: 'trap-elephant',
    name: 'Elephant Trap',
    eco: 'D51',
    color: 'b',
    ideas: "Queen's Gambit Declined: the d5 pawn looks loose, but if White takes it, …Bb4+ wins back the queen with a piece to spare.",
    lines: [
      {
        name: 'White grabs the d5 pawn',
        pgn: `1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Nbd7 {Looks like it leaves d5 short of defenders.}
          5.cxd5 exd5 6.Nxd5 {The pawn grab. White thinks the f6 knight is pinned.}
          Nxd5 {It isn't really: give up the queen.}
          7.Bxd8 Bb4+ {Check, and the only block costs White the queen.}
          8.Qd2 Bxd2+ 9.Kxd2 Kxd8 {Black has won a whole piece.}`,
      },
    ],
  }),
  trap({
    id: 'trap-englund',
    name: 'Englund Gambit Trap',
    eco: 'A40',
    color: 'b',
    ideas: 'After 1.d4 e5, White keeps the pawn and develops naturally, and the queen raid on b2 ends in mate on c1.',
    lines: [
      {
        name: 'White keeps the extra pawn',
        pgn: `1.d4 e5 {The gambit: a pawn for quick play.}
          2.dxe5 Nc6 3.Nf3 Qe7 {Hits e5, and gets ready for …Qb4+.}
          4.Bf4 Qb4+ {Forks the king and the b2 pawn.}
          5.Bd2 Qxb2 6.Bc3 {Attacks the queen, but walks into the trap.}
          Bb4 {Pins the c3 bishop to the king.}
          7.Qd2 Bxc3 8.Qxc3 Qc1# {The queen left d1, so c1 is unguarded.}`,
      },
      {
        name: 'White takes back with the knight',
        pgn: `1.d4 e5 2.dxe5 Nc6 3.Nf3 Qe7 4.Bf4 Qb4+ 5.Bd2 Qxb2 6.Bc3 Bb4 7.Qd2 Bxc3
          8.Nxc3 {Avoids the mate, but the back rank is empty now.}
          Qxa1+ {The rook goes with check.}`,
      },
      {
        name: 'White blocks the check with the queen',
        pgn: `1.d4 e5 2.dxe5 Nc6 3.Nf3 Qe7 4.Bf4 Qb4+
          5.Qd2 Qxb2 6.Qc3 {Offers a queen trade and hits the b2 queen.}
          Bb4 {Pins the queen to the king: it can't leave the diagonal.}
          7.Qxb4 Nxb4 {A queen for a bishop, and …Qxa1 or …Nxc2+ comes next.}`,
      },
    ],
  }),
  trap({
    id: 'trap-stafford',
    name: 'Stafford Gambit',
    eco: 'C42',
    color: 'b',
    ideas: 'Petrov with …Nc6: give the e5 pawn for open lines. The natural Bg5 pin loses to …Nxe4!, which gives up the queen for mate.',
    lines: [
      {
        name: 'White pins with 6.Bg5',
        pgn: `1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nc6 {The gambit.}
          4.Nxc6 dxc6 {Black's pieces fly out on the open lines.}
          5.d3 Bc5 6.Bg5 {Pins the f6 knight to the queen. It looks strong.}
          Nxe4 {Ignore the pin and offer the queen.}
          7.Bxd8 Bxf2+ 8.Ke2 Bg4# {The king has nowhere to go.}`,
      },
      {
        name: 'White pins with 6.Bg5 and takes the knight',
        pgn: `1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nc6 4.Nxc6 dxc6 5.d3 Bc5 6.Bg5 Nxe4
          7.dxe4 {Wins a knight, but opens the d-file to White's own queen.}
          Bxf2+ {Drags the king away from the queen.} 8.Kxf2 Qxd1 {Queen for a knight and bishop.}`,
      },
      {
        name: 'White pushes 5.e5',
        pgn: `1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nc6 4.Nxc6 dxc6 5.e5 {Kicks the knight.} Ne4
          6.d3 {Attacks the knight again.} Bc5 {Leaves it: f2 is the target.}
          7.dxe4 {Takes the knight.} Bxf2+ 8.Kxf2 Qxd1 {The d-file opened, and the queen falls.}`,
      },
      {
        name: 'White pushes 5.e5 and steps up with the king',
        pgn: `1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nc6 4.Nxc6 dxc6 5.e5 Ne4 6.d3 Bc5 7.dxe4 Bxf2+
          8.Ke2 {Keeps the king next to the queen, so …Qxd1 isn't check-free.} Bg4+ {Check, and the bishop hits the queen too.}
          9.Kxf2 Qxd1 {The queen still falls.}`,
      },
      {
        name: 'White castles into …h5 and …Ng4',
        pgn: `1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nc6 4.Nxc6 dxc6 5.Nc3 Bc5 6.Bc4 Ng4 {Eyes f2 with knight and bishop.}
          7.O-O Qh4 {Threatens …Qxh2#.} 8.h3 {Hits the knight.}
          h5 {Leave it there: if White takes, the h-file opens onto the king.}
          9.hxg4 hxg4 {Now …Qh1# is the threat, and White can't stop the attack.}`,
      },
    ],
  }),
  trap({
    id: 'trap-lasker',
    name: 'Lasker Trap',
    eco: 'D08',
    color: 'b',
    ideas: 'Albin Countergambit: the d4 pawn marches on, and promotes to a knight with check to win the queen.',
    lines: [
      {
        name: 'White takes the bishop',
        pgn: `1.d4 d5 2.c4 e5 {The Albin Countergambit.}
          3.dxe5 d4 4.e3 {Natural, but it lets the pawn advance with tempo.}
          Bb4+ 5.Bd2 dxe3 6.Bxb4 {Takes the bishop. Now the pawn runs.}
          exf2+ 7.Ke2 fxg1=N+ {Underpromote to a knight with check! A queen on g1 could just be taken by the rook with no check.}
          8.Rxg1 Bg4+ {Skewers king and queen: the d1 queen is lost.}`,
      },
    ],
  }),
  trap({
    id: 'trap-kieninger',
    name: 'Kieninger Trap',
    eco: 'A52',
    color: 'b',
    ideas: 'Budapest Gambit: with the queen on e7 the e2 pawn is pinned, so if White grabs the b4 bishop, …Nd3 is mate.',
    lines: [
      {
        name: 'White grabs the bishop',
        pgn: `1.d4 Nf6 2.c4 e5 {The Budapest Gambit.}
          3.dxe5 Ng4 4.Nf3 Nc6 5.Bf4 Bb4+ 6.Nbd2 Qe7 {Lines the queen up with the king on the e-file.}
          7.a3 Ngxe5 {Wins the pawn back and leaves the bishop hanging on purpose.}
          8.axb4 Nd3# {Smothered: e2 is pinned and the king is walled in by its own pieces.}`,
      },
    ],
  }),
  trap({
    id: 'trap-siberian',
    name: 'Siberian Trap',
    eco: 'B21',
    color: 'b',
    ideas: "Smith-Morra Gambit: with Black's queen on c7 and knight on g4, h3 to kick the knight loses: …Nd4 hits the e2 queen, and taking it allows …Qh2#.",
    lines: [
      {
        name: 'White kicks the knight with h3',
        pgn: `1.e4 c5 2.d4 cxd4 3.c3 dxc3 4.Nxc3 Nc6 5.Nf3 e6 6.Bc4 Qc7 7.O-O Nf6 8.Qe2 Ng4 {Aims at h2 with the queen.}
          9.h3 {Kicks the knight, and opens the b8–h2 diagonal.} Nd4 {Hits the queen.}
          10.Nxd4 {Takes the knight.} Qh2# {The g4 knight guards h2.}`,
      },
    ],
  }),
  trap({
    id: 'trap-blackburne-shilling',
    name: 'Blackburne Shilling Gambit',
    eco: 'C50',
    color: 'b',
    ideas: "Italian Game: 3…Nd4 leaves e5 'hanging'. If White grabs it, …Qg5 hits the knight and g2 and the attack mates.",
    lines: [
      {
        name: 'White grabs the e5 pawn',
        pgn: `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4 {Offers the e5 pawn.}
          4.Nxe5 {Greedy.}
          Qg5 {Forks the knight and the g2 pawn.}
          5.Nxf7 {Forks queen and rook, but it's too late.}
          Qxg2 6.Rf1 Qxe4+ 7.Be2 Nf3# {Smothered by White's own pieces.}`,
      },
    ],
  }),
];
