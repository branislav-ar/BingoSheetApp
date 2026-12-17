import { useCallback, useEffect, useRef, useState } from 'react'
import { loadMarks, noMarks, saveMarks } from './marks'
import { squareCount, type GridSize } from './types'

export interface UseCardMarks {
  marks: boolean[]
  markedCount: number
  toggleMark: (index: number) => void
  clearMarks: () => void
}

/**
 * Which squares this viewer has seen happen. Lives only in their browser: the
 * link carries the card, never the marks, so everyone who opens the same link
 * keeps their own score.
 */
export function useCardMarks(fingerprint: string, size: GridSize): UseCardMarks {
  const [marks, setMarks] = useState<boolean[]>(() => loadMarks(fingerprint, size))

  // Same guard as the card: the value we mounted with is already what storage
  // holds, so mounting writes nothing and merely opening a link leaves no
  // trace. Every change below builds a new array, so identity is enough.
  const mountedMarks = useRef(marks)

  useEffect(() => {
    if (marks === mountedMarks.current) return
    // No debounce: a tap is deliberate and rare, unlike a keystroke.
    saveMarks(fingerprint, marks)
  }, [fingerprint, marks])

  const toggleMark = useCallback(
    (index: number) => {
      setMarks((previous) => {
        if (!Number.isInteger(index) || index < 0 || index >= squareCount(size)) return previous

        const next = [...previous]
        next[index] = !next[index]
        return next
      })
    },
    [size],
  )

  const clearMarks = useCallback(() => {
    setMarks((previous) => (previous.some(Boolean) ? noMarks(size) : previous))
  }, [size])

  return { marks, markedCount: marks.filter(Boolean).length, toggleMark, clearMarks }
}
