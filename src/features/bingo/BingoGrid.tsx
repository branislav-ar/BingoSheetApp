import { cn } from 'cn'
import { BingoSquare } from './BingoSquare'
import { tileScale } from './tile'
import type { GridSize } from './types'

interface BingoGridProps {
  squares: string[]
  size: GridSize
  inlineEdit: boolean
  hasBackground: boolean
  onSquareChange: (index: number, text: string) => void
  onRequestEdit: (index: number) => void
}

/** The N x N grid. Width is capped by its container; tiles stay square at any size. */
export function BingoGrid({
  squares,
  size,
  inlineEdit,
  hasBackground,
  onSquareChange,
  onRequestEdit,
}: BingoGridProps) {
  return (
    <div role="group" aria-label="Bingo squares" className={cn('grid', tileScale(size).grid)}>
      {squares.map((text, index) => (
        <BingoSquare
          key={index}
          index={index}
          text={text}
          size={size}
          inlineEdit={inlineEdit}
          hasBackground={hasBackground}
          onChange={(next) => onSquareChange(index, next)}
          onRequestEdit={() => onRequestEdit(index)}
        />
      ))}
    </div>
  )
}
