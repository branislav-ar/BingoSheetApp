import type { GridSize } from './types'

/**
 * What a tile looks like, for both the editor and the play view, so the two
 * cannot drift apart.
 *
 * Almost nothing here depends on the grid size any more. The board is the
 * largest square that fits the viewport and every cell is a square share of
 * it, so a cell already knows how big it is; the padding, corner, tick and
 * type are all written in `cqi` against the cell itself (`.bingo-tile*` in
 * index.css). What used to be five hand-tuned scales is now one set of rules
 * that holds at every size and on every screen.
 */

/**
 * COMPLETE literal class strings: Tailwind v4 scans this file but matches
 * literals only, so these can never be built by interpolation.
 */
const TRACKS: Record<GridSize, string> = {
  3: 'grid-cols-3 grid-rows-3',
  4: 'grid-cols-4 grid-rows-4',
  5: 'grid-cols-5 grid-rows-5',
  6: 'grid-cols-6 grid-rows-6',
  7: 'grid-cols-7 grid-rows-7',
}

/** Equal columns AND equal rows: that is what keeps each cell square. */
export function boardTracks(size: GridSize): string {
  return TRACKS[size]
}

/**
 * Whether a marked square gets a tick.
 *
 * At 7x7 it would sit on top of the text, so those squares carry an inset ring
 * instead — colour alone is no use to a red-green colour-blind player.
 */
export function hasCheck(size: GridSize): boolean {
  return size < 7
}

/** The size container that solves for the biggest square the viewport allows. */
export const BOARD_STAGE = 'bingo-stage'

/** The square board itself. Needs `boardTracks(size)` alongside it. */
export const BOARD = 'bingo-board'

/** One cell: an inline-size container everything inside it is measured against. */
export const TILE = 'bingo-tile'

/** Border, corner, focus ring and touch behaviour every tile shares. */
export const TILE_SHELL =
  'bingo-tile-shell border transition-[color,background-color,border-color,scale] duration-100 outline-none select-none touch-manipulation focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:border-ring'

/** Press feedback, on anything tappable. */
export const TILE_PRESS = 'active:scale-95'

/** The box the text has to fit inside. Carries `--fit` from useFitText. */
export const TILE_TEXT = 'bingo-tile-text'

/** The text itself: uppercase on screen only, never clipped, never clamped. */
export const TILE_INK = 'bingo-tile-ink'

/** The play view's tick. */
export const TILE_CHECK = 'bingo-tile-check'

/** The desktop in-place editor, in exactly the box the tile occupied. */
export const TILE_FIELD = 'bingo-tile-field'
