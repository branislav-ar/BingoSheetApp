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
 * The corner badge: the play view's tick when a square is marked, the editor's
 * pencil when it has text. The text box leaves this corner free in every cell,
 * marked or not, so the two never collide and ticking a square cannot re-wrap
 * its words.
 *
 * Shown at every grid size now. It used to be dropped at 7x7 because it landed
 * on the text and an inset ring stood in for it; with the corner reserved there
 * is nothing to collide with, and a tick is a plainer signal than a ring for a
 * player who cannot rely on the colour.
 */
export const TILE_BADGE = 'bingo-tile-badge'

/**
 * The editor's pencil. It shares the badge's corner but is deliberately much
 * smaller: the tick is a state you read across the whole board at a glance,
 * while the pencil only hints that a square can be changed, and at the tick's
 * size it shouted. Geometry is in `--pencil-*` in index.css.
 */
export const TILE_PENCIL = 'bingo-tile-pencil'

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

/** The desktop in-place editor, in exactly the box the tile occupied. */
export const TILE_FIELD = 'bingo-tile-field'
