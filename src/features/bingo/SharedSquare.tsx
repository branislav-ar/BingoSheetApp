import { Check } from 'lucide-react'
import { cn } from 'cn'
import {
  TILE,
  TILE_BADGE,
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
          // A finished line reads differently from its individual squares.
          isWinning && (size >= 6 ? 'ring-2 ring-foreground/80' : 'ring-2 ring-success-foreground/70 ring-inset'),
        )}
      >
        <span ref={boxRef} className={TILE_TEXT}>
          <span ref={inkRef} className={TILE_INK}>
            {text}
          </span>
        </span>

        {/* Colour alone must not carry the state, so the tick shows at every
            grid size; the corner it sits in is reserved whether or not it is
            there, so marking a square never moves its text. */}
        {isMarked ? <Check className={TILE_BADGE} aria-hidden="true" /> : null}
      </button>
    </div>
  )
}
