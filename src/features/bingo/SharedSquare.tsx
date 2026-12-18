import { Check } from 'lucide-react'
import { cn } from 'cn'
import {
  hasCheck,
  TILE,
  TILE_CHECK,
  TILE_INK,
  TILE_PRESS,
  TILE_SHELL,
  TILE_TEXT,
} from './tile'
import { useFitText } from './useFitText'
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
  const showsCheck = hasCheck(size)
  const { boxRef, inkRef } = useFitText(text)

  // Nothing written means nothing to watch for, so a blank tile is scenery.
  if (text === '') {
    return (
      <div className={TILE}>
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
    <div className={TILE}>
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
          // At 7x7 there is no tick (it would land on the text), so an inner
          // ring carries the state as well as the fill does — colour alone is
          // no good to a red-green colour-blind viewer.
          isMarked && !showsCheck && 'ring-1 ring-success-foreground/60 ring-inset',
          // A finished line reads differently from its individual squares.
          isWinning && (size >= 6 ? 'ring-2 ring-foreground/80' : 'ring-2 ring-success-foreground/70 ring-inset'),
        )}
      >
        <span ref={boxRef} className={TILE_TEXT}>
          <span ref={inkRef} className={TILE_INK}>
            {text}
          </span>
        </span>

        {isMarked && showsCheck ? (
          <Check className={TILE_CHECK} aria-hidden="true" />
        ) : null}
      </button>
    </div>
  )
}
