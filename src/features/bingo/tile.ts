import type { GridSize } from './types'

/**
 * Everything about a tile that depends on how many of them are on screen.
 *
 * All values are COMPLETE literal class strings. Tailwind v4 scans this file
 * (verified: `.text-\[10px\]` from here reaches dist/assets/*.css), but it
 * matches literals only — never build one with interpolation.
 *
 * The editor's display mode, its textarea edit mode and the play view all read
 * the same entry, so text does not jump when a square is opened.
 */
export interface TileScale {
  /** Column count and gutter, on the grid container. */
  grid: string
  /** Padding inside the tile. */
  box: string
  /** Font size and leading. */
  text: string
  /** Clamp set to the lines that actually FIT, so the ellipsis appears instead
   *  of overflow-hidden slicing the text top and bottom. */
  clamp: string
  /** Position and size of the play view's tick, or null to leave it off. */
  check: string | null
}

/**
 * Measured against a 360px viewport (328px of content inside the page's px-4).
 * Track widths there: 105, 78, 61, 50 and 42px.
 *
 * `md:text-sm` is deliberately absent above 5x5: the container is capped at
 * 640px so the tile stops growing, and a bigger font past that point only
 * removes room for text.
 */
const TILE_SCALES: Record<GridSize, TileScale> = {
  3: {
    grid: 'grid-cols-3 gap-2',
    box: 'px-2 py-2',
    text: 'text-sm leading-tight',
    clamp: 'line-clamp-4',
    check: 'top-1.5 right-1.5 size-4',
  },
  4: {
    grid: 'grid-cols-4 gap-2',
    box: 'px-1.5 py-1.5',
    text: 'text-xs leading-tight sm:text-sm',
    clamp: 'line-clamp-4',
    check: 'top-1.5 right-1.5 size-4',
  },
  5: {
    grid: 'grid-cols-5 gap-1.5 sm:gap-2',
    box: 'px-1 py-1 sm:px-1.5 sm:py-1.5',
    text: 'text-[10px] leading-tight sm:text-xs',
    clamp: 'line-clamp-4',
    check: 'top-1 right-1 size-3.5',
  },
  6: {
    grid: 'grid-cols-6 gap-1 sm:gap-1.5',
    box: 'px-0.5 py-0.5 sm:px-1 sm:py-1',
    text: 'text-[9px] leading-tight sm:text-[11px]',
    clamp: 'line-clamp-4',
    check: 'top-0.5 right-0.5 size-3',
  },
  7: {
    grid: 'grid-cols-7 gap-1',
    // No side padding below sm: at 44px wide, 2px each side is the difference
    // between "Sunglasses" fitting and losing its last letter. The glyphs'
    // own side bearing keeps it off the border.
    box: 'px-0 py-0.5 sm:px-1',
    text: 'text-[8px] leading-tight sm:text-[10px]',
    clamp: 'line-clamp-3',
    // A 42px tile has no corner to spare — the green fill carries the state,
    // and the button still reports it through aria-pressed.
    check: null,
  },
}

export function tileScale(size: GridSize): TileScale {
  return TILE_SCALES[size]
}

/**
 * Border, radius, focus ring and touch behaviour every tile shares.
 * `touch-manipulation` kills the double-tap-to-zoom delay, and `select-none`
 * stops a tap turning into a text selection on the play view.
 */
export const TILE_SHELL =
  'absolute inset-0 overflow-hidden rounded-lg border transition-[color,background-color,border-color,scale] duration-100 outline-none select-none touch-manipulation focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

/** Press feedback, on anything tappable. */
export const TILE_PRESS = 'active:scale-95'

/**
 * Wrapping rules for the text inside a tile.
 *
 * No `break-words`. Measured in a 37.4px box at 8px: "Flashback" needs 37.8px,
 * so `overflow-wrap: break-word` fired on a four-tenths-of-a-pixel overrun and
 * rendered "Flashbac / k". Without it the word stays whole and the sliver is
 * clipped by the tile's own `overflow-hidden`, which is invisible.
 *
 * `hyphens-auto` with `hyphenate-limit-chars: 8 4 3` is the long-word safety
 * net on real devices, which ship hyphenation dictionaries: only words of 8+
 * characters may break, keeping 4 before the hyphen and 3 after. That spares
 * "moment" (6) — the "a serious mo- / ment" the screenshot caught — while
 * still breaking "Flash-back" if it ever has to.
 */
export const TILE_WRAP =
  'w-full text-center text-pretty hyphens-auto [hyphenate-limit-chars:8_4_3]'
