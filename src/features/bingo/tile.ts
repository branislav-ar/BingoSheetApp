import type { CSSProperties } from 'react'
import type { GridSize } from './types'

/**
 * Everything about a tile that depends on how many of them are on screen.
 *
 * All values are COMPLETE literal class strings. Tailwind v4 scans this file
 * but matches literals only — never build one with interpolation.
 *
 * The editor's display mode, its textarea edit mode and the play view all read
 * the same entry, so text does not jump when a square is opened.
 *
 * The rule behind every number below: a tile may be TALLER than its minimum,
 * never clipped. Rows are `grid-auto-rows: auto`, so a row grows to the tallest
 * tile in it and its neighbours stretch with it; the aspect ratio is only the
 * floor. Nothing in a tile has `overflow-hidden` or a line clamp.
 */
export interface TileScale {
  /** The grid container: columns, gutter, and (from md up) how far it may widen
   *  past the 640px page column so tiles get bigger on a desktop. */
  grid: string
  /** On each tile's wrapper: padding and type-size inputs, read by the
   *  `.tile-box` and `.tile-fit` rules in index.css. */
  vars: string
  /** Position and size of the play view's tick, or null to leave it off. */
  check: string | null
}

/**
 * Page column is 344px at a 360px viewport (px-2), 374px at 390, 414px at 430.
 * From md up the grid widens past the 640px page column (see each `grid`
 * string: 608, 640, 680, 720, 760px for 3x3..7x7, never wider than the
 * viewport less 3rem) and tiles go square.
 *
 * `--tile-px` / `--tile-py`  padding inside the tile. The vertical padding on
 *    3x3-6x6 also reserves the strip the play view's tick sits in, so the tick
 *    never lands on a letter (and the editor reserves it too, so a square does
 *    not change shape between the two views). 7x7 has no tick and 4px.
 * `--tile-r`  the MINIMUM tile height as a multiple of its width (portrait on
 *    a phone: phones have spare height, not spare width). `--tile-sr` is its
 *    square root, which `.tile-fit` needs and CSS cannot take of a length.
 * `--tile-min` / `--tile-max`  the font-size floor and ceiling, in rem so they follow the
 *    reader's own text-size setting like every other piece of text on the page.
 *
 * The font is the ceiling unless the text needs less to fit: `.tile-fit`
 * takes the smaller of "the longest unbreakable word fits across the tile"
 * and "all the text fits inside the minimum tile", never below the floor. Only
 * below the floor does the row grow.
 */
const TILE_SCALES: Record<GridSize, TileScale> = {
  3: {
    grid:
      'grid-cols-3 gap-2 sm:gap-3 md:mx-[calc((100%_-_min(608px,100vw_-_3rem))_/_2)]',
    vars:
      '[--tile-px:10px] md:[--tile-px:12px] [--tile-py:18px] [--tile-min:0.6875rem] [--tile-max:0.9375rem] sm:[--tile-max:1.0625rem] md:[--tile-max:1.1875rem] [--tile-r:1.3] [--tile-sr:1.140] sm:[--tile-r:1.15] sm:[--tile-sr:1.072] md:[--tile-r:1] md:[--tile-sr:1]',
    check: 'top-1 right-1 size-3.5',
  },
  4: {
    grid:
      'grid-cols-4 gap-1.5 sm:gap-3 md:mx-[calc((100%_-_min(640px,100vw_-_3rem))_/_2)]',
    vars:
      '[--tile-px:6px] md:[--tile-px:10px] [--tile-py:14px] [--tile-min:0.625rem] [--tile-max:0.8125rem] sm:[--tile-max:0.9375rem] md:[--tile-max:1.0625rem] [--tile-r:1.4] [--tile-sr:1.183] sm:[--tile-r:1.15] sm:[--tile-sr:1.072] md:[--tile-r:1] md:[--tile-sr:1]',
    check: 'top-0.5 right-0.5 size-3',
  },
  5: {
    grid:
      'grid-cols-5 gap-1 sm:gap-2.5 md:mx-[calc((100%_-_min(680px,100vw_-_3rem))_/_2)]',
    vars:
      '[--tile-px:4px] md:[--tile-px:8px] [--tile-py:12px] [--tile-min:0.5625rem] [--tile-max:0.71875rem] sm:[--tile-max:0.8125rem] md:[--tile-max:0.9375rem] [--tile-r:1.3] [--tile-sr:1.140] sm:[--tile-r:1.15] sm:[--tile-sr:1.072] md:[--tile-r:1] md:[--tile-sr:1]',
    check: 'top-0.5 right-0.5 size-2.5',
  },
  6: {
    grid:
      'grid-cols-6 gap-1 sm:gap-2 md:mx-[calc((100%_-_min(720px,100vw_-_3rem))_/_2)]',
    vars:
      '[--tile-px:1px] md:[--tile-px:6px] [--tile-py:12px] [--tile-min:0.5rem] [--tile-max:0.65625rem] sm:[--tile-max:0.75rem] md:[--tile-max:0.875rem] [--tile-r:1.35] [--tile-sr:1.162] sm:[--tile-r:1.15] sm:[--tile-sr:1.072] md:[--tile-r:1] md:[--tile-sr:1]',
    check: 'top-0.5 right-0.5 size-2.5',
  },
  7: {
    grid:
      'grid-cols-7 -mx-1 gap-0.5 sm:mx-0 sm:gap-1.5 md:gap-2 md:mx-[calc((100%_-_min(760px,100vw_-_3rem))_/_2)]',
    vars:
      '[--tile-px:0px] md:[--tile-px:6px] [--tile-py:4px] [--tile-min:0.4375rem] [--tile-max:0.59375rem] sm:[--tile-max:0.6875rem] md:[--tile-max:0.8125rem] [--tile-r:1.4] [--tile-sr:1.183] sm:[--tile-r:1.15] sm:[--tile-sr:1.072] md:[--tile-r:1] md:[--tile-sr:1]',
    check: null,
  },
}

export function tileScale(size: GridSize): TileScale {
  return TILE_SCALES[size]
}

/**
 * What every tile wrapper shares: a one-cell grid (a flex box with an aspect
 * ratio will not grow with its content; a grid does) so the button inside
 * stretches to the full, possibly grown, height, `w-full` because an aspect
 * ratio item that grows would otherwise derive its WIDTH from its new height
 * and spill out of its column, `self-stretch` so every tile
 * in a row takes the tallest one's height, and a size container so `cqw` in
 * `.tile-fit` means "this tile's width".
 */
export const TILE_WRAPPER = 'relative grid w-full min-w-0 grid-cols-[minmax(0,1fr)] self-stretch [aspect-ratio:calc(1/var(--tile-r))] @container'

/**
 * Border, radius, focus ring and touch behaviour every tile shares. Not
 * `overflow-hidden` and not positioned out of flow: the button is what gives
 * the row its height, so text can never be sliced.
 * `touch-manipulation` kills the double-tap-to-zoom delay, and `select-none`
 * stops a tap turning into a text selection on the play view.
 */
export const TILE_SHELL =
  'tile-box w-full min-w-0 rounded-lg border transition-[color,background-color,border-color,scale] duration-100 outline-none select-none touch-manipulation focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

/** Press feedback, on anything tappable. */
export const TILE_PRESS = 'active:scale-95'

/**
 * Wrapping rules for the text inside a tile.
 *
 * `overflow-wrap: anywhere` is the safety net for a word wider than the tile
 * at the font floor, and nothing more: `.tile-fit` shrinks the font first so
 * that every word the estimate says fits does fit, with ~6% slack. (Plain
 * `break-words` fired on a 0.4px overrun once and rendered "Flashbac / k".)
 *
 * `hyphens-auto` with `hyphenate-limit-chars: 8 4 3` lets real devices, which
 * ship hyphenation dictionaries, split only words of 8+ characters, keeping 4
 * before the hyphen and 3 after. That spares "moment" (6) — the "a serious mo- /
 * ment" a screenshot caught.
 *
 * `block` and no clamp: the text is as tall as it needs to be.
 */
export const TILE_WRAP =
  'tile-fit block w-full text-center leading-tight text-pretty [overflow-wrap:anywhere] hyphens-auto [hyphenate-limit-chars:8_4_3]'

// ---------------------------------------------------------------------------
// Fit-to-width. CSS does the sizing (`.tile-fit` in index.css, from the tile's
// own width); this works out the one number it needs: how wide, in em, the
// widest piece of text is that the browser cannot split. No measuring, no
// layout reads, so there is no flicker and it works in the first paint.
// ---------------------------------------------------------------------------

/** Advance of each printable ASCII character (U+0020 to U+007E), in thousandths of an em,
 *  measured from the system UI font at 100px. */
const ASCII_EM = [
  278, 267, 403, 605, 605, 808, 669, 254, 322, 322, 400, 605,
  215, 429, 215, 279, 607, 443, 566, 592, 605, 585, 617, 547,
  600, 617, 215, 215, 605, 605, 605, 489, 875, 635, 605, 686,
  679, 552, 528, 707, 699, 225, 495, 601, 525, 831, 699, 732,
  578, 732, 599, 593, 581, 696, 631, 924, 635, 612, 617, 322,
  279, 322, 605, 527, 500, 502, 554, 501, 554, 512, 304, 549,
  539, 206, 205, 485, 204, 803, 527, 531, 549, 549, 308, 465,
  301, 527, 483, 715, 468, 486, 468, 322, 216, 322, 605,
]
const CYRILLIC_LOWER_EM = 0.555
const CYRILLIC_UPPER_EM = 0.715
const OTHER_EM = 0.6
/** CJK, kana, hangul, Thai/Lao/Burmese/Khmer (no spaces between words), pictographs: the browser may break between any two. */
const BREAKS_ANYWHERE =
  /[\u2E80-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF\u0E00-\u0EFF\u1000-\u109F\u1780-\u17FF]|\p{Extended_Pictographic}/u
const MARK = /\p{M}|\u200D|\uFE0E|\uFE0F/u
const CYRILLIC = /[\u0400-\u04FF]/

/** Width of one character in em. Accented Latin counts as its base letter. */
function glyphEm(char: string): number {
  const code = char.codePointAt(0) ?? 0
  if (code >= 32 && code < 127) return ASCII_EM[code - 32] / 1000
  const base = char.normalize('NFD')[0]
  const baseCode = base.codePointAt(0) ?? 0
  if (baseCode >= 32 && baseCode < 127) return ASCII_EM[baseCode - 32] / 1000
  if (CYRILLIC.test(char)) {
    return char === char.toLowerCase() ? CYRILLIC_LOWER_EM : CYRILLIC_UPPER_EM
  }
  return OTHER_EM
}

/** Pieces the browser may put on separate lines: whitespace, and after a hyphen or slash. */
const PIECES = /[^\s\u2010\u2011\u2013\u2014/-]*[\u2010\u2011\u2013\u2014/-]?/gu

/**
 * Width in em of the widest unbreakable run in `text`, plus 4% slack, never
 * below 1. A run of CJK or emoji counts as one glyph, because it wraps between
 * glyphs anyway.
 */
export function longestPieceEm(text: string): number {
  let widest = 1
  for (const piece of text.match(PIECES) ?? []) {
    let run = 0
    for (const char of piece) {
      if (MARK.test(char)) continue
      if (BREAKS_ANYWHERE.test(char)) {
        widest = Math.max(widest, run, 1)
        run = 0
      } else {
        run += glyphEm(char)
      }
    }
    widest = Math.max(widest, run)
  }
  return Math.round(widest * 1.04 * 100) / 100
}

/** Width in em of all of `text` laid on one line. */
export function totalEm(text: string): number {
  let total = 0
  for (const char of text) {
    if (MARK.test(char)) continue
    total += BREAKS_ANYWHERE.test(char) ? 1 : glyphEm(char)
  }
  return total
}

/**
 * Area fit: ink needs roughly `totalEm * size^2 * 1.25` (line height) times a
 * waste factor for ragged line ends and the UI font's loose small-size
 * spacing. `--tile-q` is 1 / sqrt(totalEm * that), the part of the font size
 * formula that depends on the text; `.tile-fit` supplies the tile's own width.
 */
const AREA_WASTE = 1.56

/** The inline style that hands a tile's text to `.tile-fit`. */
export function fitStyle(text: string): CSSProperties {
  const q = 1 / Math.sqrt(Math.max(totalEm(text), 1) * AREA_WASTE)
  return {
    ['--tile-units' as string]: longestPieceEm(text),
    ['--tile-q' as string]: Math.round(q * 1000) / 1000,
  }
}

/** The inline textarea: same box, same type, same wrapping as the tile it replaces. */
export const TILE_FIELD =
  'tile-box tile-fit tile-field absolute inset-0 h-full w-full rounded-lg text-center text-pretty [overflow-wrap:anywhere] hyphens-auto [hyphenate-limit-chars:8_4_3]'
