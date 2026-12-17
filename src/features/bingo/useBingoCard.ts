import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createEmptyCard,
  normalizeCard,
  resizeCard,
  sanitizeSquareText,
  sanitizeTitle,
} from './card'
import { loadCard, saveCard } from './storage'
import { squareCount, type BingoCard, type GridSize } from './types'

/** How long editing has to settle before the card is written to localStorage. */
const SAVE_DEBOUNCE_MS = 300

export interface UseBingoCard {
  card: BingoCard
  updateSquare: (index: number, text: string) => void
  setTitle: (title: string) => void
  /**
   * Allowed at any time, full card or not. Text that does not fit a smaller
   * grid is dropped, so the caller checks resizeOverflow and asks first.
   */
  setSize: (size: GridSize) => void
  /** Swap in a whole card, e.g. one read back from an exported file. */
  replaceCard: (card: BingoCard) => void
  resetCard: () => void
}

/**
 * Owns the one card in the app. The card lives in React state; localStorage is
 * a write-behind cache that is read once on mount and rewritten after edits go
 * quiet.
 */
export function useBingoCard(): UseBingoCard {
  // Lazy initializer: storage is read during the first render, so the grid
  // never paints empty and then fills in. A card saved before grid sizes
  // existed comes back as 5x5 with its text intact.
  const [card, setCard] = useState<BingoCard>(() => loadCard() ?? createEmptyCard())

  // The card we mounted with is already what storage holds — or storage was
  // empty and there is nothing worth writing yet. Every edit produces a new
  // object, so identity is enough to tell "mounted" from "changed", and
  // StrictMode's simulated remount in dev stays a no-op instead of writing.
  //
  // This is also why migration does not write eagerly: the v1 card is left
  // where it is until a real edit promotes it to v2.
  const mountedCard = useRef(card)

  useEffect(() => {
    if (card === mountedCard.current) return

    // Each new card cancels the previous pending write, so a burst of
    // keystrokes costs one save instead of one per character.
    const timer = window.setTimeout(() => saveCard(card), SAVE_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [card])

  const updateSquare = useCallback((index: number, text: string) => {
    setCard((previous) => {
      if (!Number.isInteger(index) || index < 0 || index >= squareCount(previous.size)) {
        return previous
      }

      const next = sanitizeSquareText(text)
      if (previous.squares[index] === next) return previous

      const squares = [...previous.squares]
      squares[index] = next
      return { ...previous, squares, updatedAt: Date.now() }
    })
  }, [])

  const setTitle = useCallback((title: string) => {
    const next = sanitizeTitle(title)

    setCard((previous) =>
      previous.title === next ? previous : { ...previous, title: next, updatedAt: Date.now() },
    )
  }, [])

  const setSize = useCallback((size: GridSize) => {
    setCard((previous) => resizeCard(previous, size))
  }, [])

  const replaceCard = useCallback((next: BingoCard) => {
    // Re-normalised on the way in: the file it came from was last seen on
    // someone's disk, where anything could have happened to it.
    setCard({ ...normalizeCard(next), updatedAt: Date.now() })
  }, [])

  const resetCard = useCallback(() => {
    // Clearing keeps the size you chose; only the text goes.
    setCard((previous) => createEmptyCard(previous.size))
  }, [])

  return { card, updateSquare, setTitle, setSize, replaceCard, resetCard }
}
