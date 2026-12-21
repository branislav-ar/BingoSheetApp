/**
 * The board: the grid, the tiles and the title above them.
 *
 * The one slice both screens share. `BingoSquare` (editable) and
 * `SharedSquare` (markable) are deliberate twins — they take their geometry
 * from the same `tile.ts` class names and `board.css`, so the editor and the
 * play view cannot drift apart.
 */

export { BingoGrid } from './BingoGrid'
export { BingoTitle } from './BingoTitle'
export { SharedSquare } from './SharedSquare'
export { BOARD, BOARD_STAGE, boardTracks } from './tile'
