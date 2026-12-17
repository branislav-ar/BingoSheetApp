import { normalizeCard } from './card'
import type { BingoCard } from './types'

/** The current stored shape: a card that knows its own grid size. */
const STORAGE_KEY = 'bingo:card:v2'

/**
 * Cards written before grid size existed. Read as a fallback and deliberately
 * NOT deleted — it costs a few hundred bytes and is the only copy of the user's
 * text until they next edit. CLAUDE.md: never silently drop a user's saved text.
 */
const LEGACY_KEY = 'bingo:card:v1'

/**
 * Read the stored card, or null when there is nothing usable to read.
 * Returns null instead of throwing when storage is unavailable (Safari private
 * mode, blocked cookies), the key is absent, or the value is not valid JSON.
 *
 * A v1 card has 25 squares and no `size`, so normalizeCard infers 5x5 and the
 * text comes across untouched. Migration does NOT write here: useBingoCard
 * deliberately never writes on mount, and the first real edit persists v2.
 */
export function loadCard(): BingoCard | null {
  return readKey(STORAGE_KEY) ?? readKey(LEGACY_KEY)
}

/** Persist the card. A failed write is swallowed: the in-memory card stays authoritative. */
export function saveCard(card: BingoCard): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(card))
  } catch {
    // Storage can be unavailable or over quota. Losing a write must not break editing.
  }
}

function readKey(key: string): BingoCard | null {
  let raw: string | null

  try {
    raw = localStorage.getItem(key)
  } catch {
    return null
  }

  if (raw === null) return null

  try {
    return normalizeCard(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}
