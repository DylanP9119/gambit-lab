import type { RepertoireDef } from '../repertoire.ts';

// Starter repertoires. Every move is checked against the Lichess masters database (scripts/check-starters.ts);
// the Blackburne Shilling line is the one exception: a club-level trap masters almost never allow.
// Notes describe the idea of the book move; a "(move? {note})" variation explains a known wrong move.
export const STARTERS: RepertoireDef[] = [
  {
    id: 'najdorf-w',
    name: 'Sicilian Najdorf: English Attack',
    eco: 'B90',
    color: 'w',
    ideas:
      'White: Be3, f3, Qd2, O-O-O and a g4–g5 pawn storm. Black: …e5 or …e6, …b5 queenside expansion, counterplay against c3 and e4.',
    lines: [
      {
        name: '6…e5 7.Nb3 Be6',
        pgn: `1.e4 c5 2.Nf3 d6 3.d4 {Open Sicilian: give the d-pawn for Black's c-pawn to get quick development and the d-file.}
          cxd4 4.Nxd4 Nf6 5.Nc3 {Defends e4 against the knight.} a6
          6.Be3 {The English Attack. The bishop covers d4 and b6 and fits the plan f3, Qd2, O-O-O and g4.}
          (6.Bd3? {Rare and passive here: the bishop blocks the d-file, where White's queen and rook want to press against d6.})
          e5 7.Nb3 {Retreat; from b3 the knight still watches d4 and c5. Nf3 is the other main move.}
          Be6 8.f3 {Supports e4 and takes g4 away from Black's knight, which would otherwise hit the e3 bishop.}
          Be7 9.Qd2 {Queen and bishop share the c1–h6 diagonal, and d1 is cleared for castling long.}
          O-O 10.O-O-O {Opposite-side castling: both sides now race their pawns towards the enemy king.}
          Nbd7 11.g4 {The storm starts: g5 will drive the f6 knight away from d5 and e4.}`,
      },
      {
        name: '6…e6 7.f3',
        pgn: `1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be3
          e6 7.f3 {Same plan as against …e5: f3 holds e4 and stops …Ng4.}
          b5 8.Qd2 {Connects queen and bishop and prepares O-O-O.}
          Nbd7 9.g4 {Gains space; g5 next will dislodge the f6 knight.}
          h6 10.O-O-O {King to the queenside so the g- and h-pawns are free to advance.}`,
      },
      {
        name: '6…Ng4 7.Bg5',
        pgn: `1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be3
          Ng4 7.Bg5 {Sidestep the knight. Black usually chases the bishop with …h6 and …g5, which loosens Black's kingside.}
          h6 8.Bh4 g5 9.Bg3 Bg7 10.h3 {Kicks the knight off g4.}
          Ne5 11.Nf5 {The knight jumps to f5, hitting the g7 bishop and the d6 pawn.}
          Bxf5 12.exf5 Nbc6 13.Nd5 {The other knight lands on d5, eyeing c7, e7 and f6.}`,
      },
    ],
  },
  {
    id: 'italian-w',
    name: 'Italian Game',
    eco: 'C50',
    color: 'w',
    ideas:
      'White: c3 and d3, castle, Re1, then Nbd2–f1–g3 and a well-prepared d4. Black: …d6, …a6 and …Ba7 to keep the bishop, sometimes …d5 to hit the centre.',
    lines: [
      {
        name: 'Giuoco Pianissimo',
        pgn: `1.e4 e5 2.Nf3 {Develops and attacks e5.} Nc6
          3.Bc4 {The Italian: the bishop aims at f7, the weakest point in Black's camp.}
          Bc5 4.c3 {Prepares d4, and frees c2 so the bishop can later drop back via b3 to c2.}
          Nf6 5.d3 {Giuoco Pianissimo: defend e4 calmly and play d4 only when it is well prepared.}
          d6 6.O-O {King safety first.}
          O-O 7.Re1 {Backs up e4 and clears f1 for the knight route Nbd2–f1–g3.}
          a6 8.a4 {Gains queenside space and stops …b5, which would chase the bishop.}
          Ba7 9.h3 {Stops …Bg4 pinning the f3 knight, and …Ng4.}`,
      },
      {
        name: 'Two Knights: 4.d3 Bc5',
        pgn: `1.e4 e5 2.Nf3 Nc6 3.Bc4
          Nf6 4.d3 {The quiet answer to the Two Knights: protect e4 and keep the game positional.}
          Bc5 5.c3 d6 6.O-O O-O 7.Re1 a6 8.a4 Ba7 9.h3`,
      },
      {
        name: 'Two Knights: 4.d3 Be7',
        pgn: `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3
          Be7 5.O-O O-O 6.Re1 d6 7.c3 {Prepares d4 and gives the bishop the b3–c2 retreat.}`,
      },
      {
        name: 'Blackburne Shilling trap',
        pgn: `1.e4 e5 2.Nf3 Nc6 3.Bc4
          Nd4 4.Nxd4 {Just take the knight.}
          (4.Nxe5? {Greedy. 4…Qg5! hits the e5 knight and g2, and 5.Nxf7? Qxg2 6.Rf1 Qxe4+ 7.Be2 Nf3# is mate.}
            Qg5 5.Nxf7 Qxg2 6.Rf1 Qxe4+ 7.Be2 Nf3#)
          exd4 5.c3 {Challenges the d4 pawn at once and builds a full centre.}`,
      },
    ],
  },
  {
    id: 'caro-b',
    name: 'Caro-Kann Defence',
    eco: 'B12',
    color: 'b',
    ideas:
      'Black: solid pawns on c6 and d5, the light-squared bishop out to f5 or g4 before …e6, then …c5 or …Nd7 and …Ngf6. White: space with e5 in the Advance, or quick development and h4–h5 against the bishop in the Classical.',
    lines: [
      {
        name: 'Advance: Short system',
        pgn: `1.e4 c6 {The Caro-Kann: prepare …d5 so that e4 is challenged by a supported pawn.}
          2.d4 d5 {Hit e4 straight away.}
          3.e5 Bf5 {Develop the light-squared bishop outside the pawn chain before …e6 shuts it in.}
          4.Nf3 e6 {Now …e6 costs nothing: the bishop is already out.}
          5.Be2 c5 {Hit d4, the base of White's pawn chain.}
          6.Be3 cxd4 7.Nxd4 Ne7 {Develops towards c6 or g6, where the knight pressures the centre.}`,
      },
      {
        name: 'Advance: 4.Nc3 e6 5.g4',
        pgn: `1.e4 c6 2.d4 d5 3.e5 Bf5
          4.Nc3 e6 5.g4 Bg6 {Retreat: on g6 the bishop is safe and keeps its diagonal.}
          6.Nge2 c5 {Counterattack the centre while White spends time on the kingside.}`,
      },
      {
        name: 'Classical: 4…Bf5',
        pgn: `1.e4 c6 2.d4 d5 3.Nc3 dxe4 {Take on e4, then develop with tempo against the knight.}
          4.Nxe4 Bf5 {Develops the bishop and hits the e4 knight.}
          5.Ng3 Bg6 6.h4 h6 {Makes h7 available: when h5 comes, the bishop steps back to h7 and stays on its diagonal.}
          7.Nf3 Nd7 {Controls e5 and prepares …Ngf6.}
          8.h5 Bh7 9.Bd3 Bxd3 {Trade off White's light-squared bishop.}
          10.Qxd3 e6 {A solid centre; development with …Ngf6 comes next.}`,
      },
      {
        name: 'Exchange: 4.Bd3',
        pgn: `1.e4 c6 2.d4 d5 3.exd5 cxd5 {Recapture with the c-pawn: a symmetrical structure with an open c-file.}
          4.Bd3 Nc6 5.c3 Nf6 6.Bf4 Bg4 {Develops with tempo: the bishop hits the d1 queen before …e6 closes its diagonal.}`,
      },
      {
        name: 'Panov: 4.c4',
        pgn: `1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 {Develops and defends d5.}
          5.Nc3 e6 {Supports d5 and opens the way for the f8 bishop.}
          6.Nf3 Be7`,
      },
      {
        name: 'Two Knights: 3.Nf3',
        pgn: `1.e4 c6 2.Nc3 d5 3.Nf3 Bg4 {Develops the bishop actively before …e6.}
          4.h3 Bxf3 5.Qxf3 e6 {Holds d5 and opens the f8 bishop.}`,
      },
    ],
  },
];
