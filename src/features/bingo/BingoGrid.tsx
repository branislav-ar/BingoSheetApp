import { cn } from 'cn'
import { BingoSquare } from './BingoSquare'
import { BOARD, BOARD_STAGE, boardTracks } from './tile'
import type { GridSize } from './types'

interface BingoGridProps {
  squares: string[]
  size: GridSize
  inlineEdit: boolean
  hasBackground: boolean
  onSquareChange: (index: number, text: string) => void
  onRequestEdit: (index: number) => void
}

/**
 * The N x N board: the largest square that fits what is left of the viewport,
 * centred, with square cells. The stage around it is what the CSS measures
 * against, so it has to stay the grid's only parent.
 */
export function BingoGrid({
  squares,
  size,
  inlineEdit,
  hasBackground,
  onSquareChange,
  onRequestEdit,
}: BingoGridProps) {
  return (
    <div className={BOARD_STAGE}>
      <div role="group" aria-label="Bingo squares" className={cn(BOARD, boardTracks(size))}>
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
    </div>
  )
}
