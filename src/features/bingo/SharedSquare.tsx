import { Check } from 'lucide-react'
import { cn } from 'cn'
import { TILE_PRESS, TILE_SHELL, TILE_WRAP, tileScale } from './tile'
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
      <div className="relative aspect-square">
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
    <div className="relative aspect-square">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={isMarked}
        aria-label={`${label}: ${text}`}
        className={cn(
          TILE_SHELL,
          TILE_PRESS,
          scale.box,
          'flex cursor-pointer items-center justify-center',
          isMarked
            ? 'border-success bg-success text-success-foreground'
            : hasBackground
              ? 'border-border/70 bg-background/70 text-foreground backdrop-blur-sm hover:bg-background/90 active:bg-background/90'
              : 'border-border bg-card text-card-foreground hover:bg-accent hover:text-accent-foreground active:bg-accent',
          // At 7x7 the tick is hidden (it would land on the text), so a
          // heavier border carries the state as well as the fill does —
          // colour alone is no good to a red-green colour-blind viewer.
          isMarked && scale.check === null && 'border-2',
          // A finished line reads differently from its individual squares.
          isWinning && 'ring-2 ring-success-foreground/70 ring-inset',
        )}
      >
        <span className={cn(scale.text, scale.clamp, TILE_WRAP)}>{text}</span>
        {/* Colour alone must not carry the state. At 7x7 a tick would land on
            the text, so the heavier border above stands in for it. */}
        {isMarked && scale.check ? (
          <Check className={cn('absolute', scale.check)} aria-hidden="true" />
        ) : null}
      </button>
    </div>
  )
}
