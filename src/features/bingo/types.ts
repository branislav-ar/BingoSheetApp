/** The grid is always square. These are the only sizes the app offers. */
export type GridSize = 3 | 4 | 5 | 6 | 7

/**
 * The whole card, as plain serializable JSON — no Dates, no Maps, no class
 * instances — because it is encoded into a share URL.
 */
export interface BingoCard {
  version: 2
  /** Columns and rows. squares.length is always size * size. */
  size: GridSize
  /** Free text shown above the grid. May be empty. */
  title: string
  /** Always exactly squareCount(size) entries, row-major (left to right, top to bottom). */
  squares: string[]
  /** Epoch milliseconds of the last edit; 0 means "unknown". */
  updatedAt: number
}

/** The shape of the STORED card. Deliberately not the share-link wire version. */
export const CARD_VERSION = 2

export const GRID_SIZES = [3, 4, 5, 6, 7] as const

export const MIN_SIZE: GridSize = 3
export const MAX_SIZE: GridSize = 7

/**
 * What a brand-new card starts as.
 *
 * Deliberately not the size the old share format implies: share.ts pins that
 * to a literal 5 of its own, so this number can move without disturbing a
 * single link already in someone's hands.
 */
export const DEFAULT_SIZE: GridSize = 4

/** Hard cap on the card title. */
export const MAX_TITLE_LENGTH = 80

/**
 * What the editor lets you TYPE into a square, by grid size. It has to shrink
 * as the grid grows: a 7x7 tile on a 360px phone is about 42px wide, where 60
 * characters is not legible at any font size. It also keeps a full 7x7 share
 * link near 1900 characters instead of 4259.
 */
const MAX_SQUARE_LENGTH_BY_SIZE: Record<GridSize, number> = {
  3: 100,
  4: 80,
  5: 60,
  6: 40,
  7: 25,
}

export function maxSquareLength(size: GridSize): number {
  return MAX_SQUARE_LENGTH_BY_SIZE[size]
}

/**
 * What a square is allowed to HOLD, at any size — the most generous of the
 * typing caps above.
 *
 * Held apart from them because the grid can be resized with text already in
 * it. If storage applied the per-size cap, growing a 3x3 into a 7x7 would saw
 * every 100-character square down to 25 on the way, and the user would never
 * be asked. The typing cap guides what you write; this one only stops abuse.
 */
export const MAX_SQUARE_LENGTH = Math.max(...Object.values(MAX_SQUARE_LENGTH_BY_SIZE))

export function squareCount(size: GridSize): number {
  return size * size
}

export function isGridSize(value: unknown): value is GridSize {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_SIZE &&
    value <= MAX_SIZE
  )
}
