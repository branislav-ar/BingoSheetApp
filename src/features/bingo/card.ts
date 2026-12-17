import {
  CARD_VERSION,
  DEFAULT_SIZE,
  GRID_SIZES,
  MAX_SIZE,
  MAX_SQUARE_LENGTH,
  MAX_TITLE_LENGTH,
  isGridSize,
  squareCount,
  type BingoCard,
  type GridSize,
} from './types'

/** A fresh card of the given size: no title, all squares empty. */
export function createEmptyCard(size: GridSize = DEFAULT_SIZE): BingoCard {
  return {
    version: CARD_VERSION,
    size,
    title: '',
    squares: Array.from({ length: squareCount(size) }, () => ''),
    updatedAt: Date.now(),
  }
}

/**
 * Coerce anything into a valid BingoCard: a blob parsed out of localStorage, a
 * payload decoded from a share URL, a file off someone's disk, or garbage.
 * Never throws, and the result always has exactly size * size string squares.
 *
 * Pure on purpose — a missing or corrupt timestamp becomes 0 rather than "now",
 * so the same input always normalizes to the same card.
 */
export function normalizeCard(value: unknown): BingoCard {
  const source = isRecord(value) ? value : {}
  const size = resolveSize(source)

  return {
    version: CARD_VERSION,
    size,
    title: typeof source.title === 'string' ? sanitizeTitle(source.title) : '',
    squares: normalizeSquares(source.squares, size),
    updatedAt:
      typeof source.updatedAt === 'number' && Number.isFinite(source.updatedAt)
        ? source.updatedAt
        : 0,
  }
}

/**
 * Change the grid size, carrying as much text across as the new grid can hold.
 *
 * Growing pads with empty squares. Shrinking keeps every square that still
 * fits, then rehomes the text from the squares being cut into whatever empty
 * slots are left over — so a card with six scattered entries survives 5x5 to
 * 3x3 intact instead of losing whichever happened to sit past square nine.
 *
 * Text is only ever lost when there are genuinely more filled squares than the
 * new grid has cells. resizeOverflow counts that in advance, so the caller can
 * ask first rather than discover it afterwards.
 */
export function resizeCard(card: BingoCard, size: GridSize): BingoCard {
  if (card.size === size) return card

  const cells = squareCount(size)
  const squares = Array.from({ length: cells }, (_, index) => card.squares[index] ?? '')
  const displaced = card.squares.slice(cells).filter((text) => text !== '')

  for (const text of displaced) {
    const slot = squares.indexOf('')
    // Out of room. The overflow was counted and agreed to before we got here.
    if (slot === -1) break
    squares[slot] = text
  }

  return { ...card, size, squares, updatedAt: Date.now() }
}

/** How many filled squares a resize to `size` could not keep. 0 means none. */
export function resizeOverflow(card: BingoCard, size: GridSize): number {
  return Math.max(0, filledCount(card) - squareCount(size))
}

/** True when nothing has been written in any square. The title does not count. */
export function isCardEmpty(card: BingoCard): boolean {
  return card.squares.every((text) => text === '')
}

export function filledCount(card: BingoCard): number {
  return card.squares.filter((text) => text !== '').length
}

/**
 * A square holds one line. Runs of control characters — newlines and tabs
 * included, which paste can introduce — collapse to a single space so the
 * stored text matches what the tile renders.
 *
 * The cap here is the absolute one, not the current grid's typing cap: this
 * also runs over text arriving from storage, a link, a file or a resize, none
 * of which the textarea's maxLength ever touched, and cutting those down to
 * the size of today's grid would be throwing away work nobody agreed to lose.
 */
export function sanitizeSquareText(text: string): string {
  return stripControlCharacters(text).slice(0, MAX_SQUARE_LENGTH)
}

/** Same treatment for the title, with its own cap. */
export function sanitizeTitle(text: string): string {
  return stripControlCharacters(text).slice(0, MAX_TITLE_LENGTH)
}

/**
 * An explicit, valid `size` is intent and wins outright. With no size — an old
 * v1 card, or a file exported before sizes existed — infer it from how many
 * squares there are: the smallest grid that holds them all. So 25 squares land
 * on 5x5 exactly, 16 on 4x4, and a file truncated to 24 opens as a 5x5 with
 * one blank rather than a 4x4 with eight squares of text discarded.
 */
function resolveSize(source: Record<string, unknown>): GridSize {
  if (isGridSize(source.size)) return source.size

  if (Array.isArray(source.squares) && source.squares.length > 0) {
    for (const size of GRID_SIZES) {
      if (squareCount(size) >= source.squares.length) return size
    }
    return MAX_SIZE
  }

  return DEFAULT_SIZE
}

function stripControlCharacters(text: string): string {
  return text.replace(/\p{Cc}+/gu, ' ')
}

/** Pad, truncate and de-garbage an unknown value into exactly size * size clean strings. */
function normalizeSquares(value: unknown, size: GridSize): string[] {
  const source: unknown[] = Array.isArray(value) ? value : []

  return Array.from({ length: squareCount(size) }, (_, index) => {
    const entry = source[index]
    return typeof entry === 'string' ? sanitizeSquareText(entry) : ''
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
