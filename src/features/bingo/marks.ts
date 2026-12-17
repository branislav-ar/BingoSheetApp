import { squareCount, type GridSize } from './types'

/**
 * Marks are keyed by the card's fingerprint, so one browser can follow several
 * shared cards at once without them bleeding into each other — and so they
 * never collide with the single editable card.
 */
const MARKS_KEY_PREFIX = 'bingo:marks:v1:'

export function noMarks(size: GridSize): boolean[] {
  return Array.from({ length: squareCount(size) }, () => false)
}

/** Stored as the indexes that are ticked: short, and obvious when read by eye. */
export function loadMarks(fingerprint: string, size: GridSize): boolean[] {
  let raw: string | null

  try {
    raw = localStorage.getItem(MARKS_KEY_PREFIX + fingerprint)
  } catch {
    return noMarks(size)
  }

  if (raw === null) return noMarks(size)

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return noMarks(size)

    const marks = noMarks(size)
    const count = squareCount(size)
    for (const index of parsed) {
      if (typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < count) {
        marks[index] = true
      }
    }
    return marks
  } catch {
    return noMarks(size)
  }
}

export function saveMarks(fingerprint: string, marks: boolean[]): void {
  const ticked = marks.flatMap((isMarked, index) => (isMarked ? [index] : []))

  try {
    localStorage.setItem(MARKS_KEY_PREFIX + fingerprint, JSON.stringify(ticked))
  } catch {
    // Same bargain as the card itself: a lost write must not break tapping.
  }
}
