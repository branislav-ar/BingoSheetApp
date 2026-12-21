/**
 * The card as data: its shape, the rules for a valid one, where it is kept,
 * and the file it exports to.
 *
 * Pure in the sense that matters here — no React, and no knowledge of any
 * feature. Nothing in this folder may import from `@/features` or `@/app`;
 * the dependency runs lib <- core <- features <- app, and `npm run lint`
 * enforces it.
 */

export {
  DEFAULT_SIZE,
  GRID_SIZES,
  isGridSize,
  MAX_SQUARE_LENGTH,
  MAX_TITLE_LENGTH,
  maxSquareLength,
  squareCount,
  type BingoCard,
  type GridSize,
} from './types'

export {
  createEmptyCard,
  filledCount,
  isCardEmpty,
  normalizeCard,
  resizeCard,
  resizeOverflow,
  sanitizeSquareText,
  sanitizeTitle,
} from './card'

export { findCompletedLines, playableCount, squaresInLines } from './lines'

export { loadCard, saveCard } from './storage'

export {
  CARD_FILE_ACCEPT,
  downloadCardFile,
  parseCardFile,
  type ParsedCardFile,
} from './cardFile'
