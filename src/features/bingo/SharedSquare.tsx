import { Check } from 'lucide-react'
import { cn } from 'cn'
import { fitStyle, TILE_PRESS, TILE_SHELL, TILE_WRAP, TILE_WRAPPER, tileScale } from './tile'
import type { GridSize } from './types'

interface SharedSquareProps {
  index: number
  text: string
  size: GridSize
  isMarked: boolean
  /** Part of a completed row, column or diagonal. */
  isWinning: boolean
  hasBackground: boolean
  onToggle: () => void
}

/**
 * One tile of a shared card. There is no edit mode here at all — not a
 * disabled one, not a hidden one. The only thing a tile can do is record that
 * it happened.
 */
export function SharedSquare({
  index,
  text,
  size,
  isMarked,
  isWinning,
  hasBackground,
  onToggle,
}: SharedSquareProps) {
  const label = `Square ${index + 1}`
  const scale = tileScale(size)

  // Nothing written means nothing to watch for, so a blank tile is scenery.
  if (text === '') {
    return (
      <div className={cn(TILE_WRAPPER, scale.vars)}>
        <div
          aria-hidden="true"
          className={cn(
            TILE_SHELL,
            'border-dashed',
            hasBackground ? 'border-border/40 bg-background/30' : 'border-border/50 bg-card/30',
          )}
        />
      </div>
    )
  }

  return (
    <div className={cn(TILE_WRAPPER, scale.vars)}>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={isMarked}
        aria-label={`${label}: ${text}`}
        className={cn(
          TILE_SHELL,
          TILE_PRESS,
          'flex cursor-pointer items-center justify-center',
          isMarked
            ? 'border-success bg-success text-success-foreground'
            : hasBackground
              ? 'border-border/70 bg-background/70 text-foreground backdrop-blur-sm hover:bg-background/90 active:bg-background/90'
              : 'border-border bg-card text-card-foreground hover:bg-accent hover:text-accent-foreground active:bg-accent',
          // At 7x7 the tick is hidden (it would land on the text), so an
          // inner ring carries the state as well as the fill does (a ring, not
          // border-2: a thicker border would shrink the text box and could
          // re-wrap it, making the row jump when you tap) —
          // colour alone is no good to a red-green colour-blind viewer.
          isMarked && scale.check === null && 'ring-1 ring-success-foreground/60 ring-inset',
          // A finished line reads differently from its individual squares.
          // Inside the border a 2px ring would sit on the first and last letters of a full-width
          // word at 6x6 and 7x7, where the text is within 2px of the edge; out in the gap it cannot.
          isWinning && (size >= 6 ? 'ring-2 ring-foreground/80' : 'ring-2 ring-success-foreground/70 ring-inset'),
        )}
      >
        <span className={TILE_WRAP} style={fitStyle(text)}>
          {text}
        </span>
        {/* Colour alone must not carry the state. At 7x7 a tick would land on
            the text, so the heavier border above stands in for it. */}
        {isMarked && scale.check ? (
          <Check className={cn('absolute', scale.check)} aria-hidden="true" />
        ) : null}
      </button>
    </div>
  )
}
