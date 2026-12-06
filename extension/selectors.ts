// Every chess.com page detail the coach depends on. chess.com changes its markup: fix it here.
// Checked on https://www.chess.com/play/computer, Dec 2026.
export const SELECTORS = {
  moveList: 'wc-simple-move-list', // the move list beside the board
  ply: '.main-line-ply', // one half-move; its text is the SAN, e.g. "Nf3 "
  // Figurine notation: the piece is an icon with data-figurine="N" (read in plySan, coach.ts).
  result: '.game-result', // appears at the end of the move list when the game is over, e.g. "0-1"
  flippedBoard: 'wc-chess-board.flipped', // board drawn with Black at the bottom: you play Black
};
