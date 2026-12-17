import { normalizeCard } from './card'
import type { BingoCard } from './types'

/** Distinctive enough to recognise in a downloads folder, still plain JSON. */
const FILE_SUFFIX = '.bingo.json'

/** What the file picker will offer to open. */
export const CARD_FILE_ACCEPT = '.json,application/json'

/** Save the card to disk, exactly as it is stored — same shape, just indented. */
export function downloadCardFile(card: BingoCard): void {
  const blob = new Blob([JSON.stringify(card, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = cardFileName(card)
  // Firefox only follows the click for an anchor that is in the document.
  document.body.append(anchor)
  anchor.click()
  anchor.remove()

  // Revoking in the same tick can cancel the download before it starts.
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

/**
 * Read a card back. Like the share decoder and unlike normalizeCard, this is
 * allowed to fail: pick the wrong file and you should be told, not handed a
 * blank card that silently replaced the one you had.
 */
export async function readCardFile(file: File): Promise<BingoCard | null> {
  let parsed: unknown

  try {
    parsed = JSON.parse(await file.text())
  } catch {
    return null
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  if (!Array.isArray((parsed as { squares?: unknown }).squares)) return null

  return normalizeCard(parsed)
}

function cardFileName(card: BingoCard): string {
  const slug = card.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)

  return (slug || 'bingo-card') + FILE_SUFFIX
}
