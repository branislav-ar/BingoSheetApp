import { squareCount, type GridSize } from './types'

/** Lines never change for a size, and the play view asks on every tap. */
const lineCache = new Map<GridSize, number[][]>()

/**
 * Every winning line of an N x N grid as row-major square indexes: N rows,
 * then N columns, then the two diagonals — 2N + 2 lines in all.
 */
export function getLines(size: GridSize): number[][] {
  const cached = lineCache.get(size)
  if (cached) return cached

  const lines: number[][] = []

  for (let row = 0; row < size; row++) {
    lines.push(Array.from({ length: size }, (_, column) => row * size + column))
  }
  for (let column = 0; column < size; column++) {
    lines.push(Array.from({ length: size }, (_, row) => row * size + column))
  }
  lines.push(Array.from({ length: size }, (_, step) => step * size + step))
  lines.push(Array.from({ length: size }, (_, step) => step * size + (size - 1 - step)))

  lineCache.set(size, lines)
  return lines
}

/**
 * The lines this viewer has completed.
 *
 * A square counts only if it has text AND is marked. Blank squares are inert
 * in the play view — there is nothing to watch for, so they cannot be tapped —
 * which means a line through a blank is simply unwinnable. The alternative,
 * treating blanks as free spaces, would hand a half-filled 7x7 card a fistful
 * of instant wins its author never intended.
 */
export function findCompletedLines(
  squares: string[],
  marks: boolean[],
  size: GridSize,
): number[][] {
  return getLines(size).filter((line) =>
    line.every((index) => squares[index] !== '' && marks[index] === true),
  )
}

/** Flattened, so a tile can ask "am I part of a win?" in constant time. */
export function squaresInLines(lines: number[][]): Set<number> {
  return new Set(lines.flat())
}

/** How many squares could still, in principle, be marked. */
export function playableCount(squares: string[], size: GridSize): number {
  return squares.slice(0, squareCount(size)).filter((text) => text !== '').length
}
