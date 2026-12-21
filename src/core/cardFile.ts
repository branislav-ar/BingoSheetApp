import { isBackgroundDataUrl } from '@/lib/imageDataUrl'
import { normalizeCard } from './card'
import type { BingoCard } from './types'

/** Distinctive enough to recognise in a downloads folder, still plain JSON. */
const FILE_SUFFIX = '.bingo.json'

/** What the file picker will offer to open. */
export const CARD_FILE_ACCEPT = '.json,application/json'

/**
 * Marker for the layout of the FILE (not of the card inside it).
 *
 * Nothing before this had one: those files are just the stored card, with
 * `version: 2` (or 1) meaning the card's own shape. 3 adds the optional
 * `background` field. It is informational. The reader goes by which fields are
 * present, so a file with no marker, or a future number, is still read.
 * Older builds ignore unknown fields, so they open a version 3 file as a card
 * without its background.
 */
export const CARD_FILE_VERSION = 3

/** Larger than any file we write by a wide margin; anything bigger is not ours. */
const MAX_CARD_FILE_BYTES = 20 * 1024 * 1024

/** A device setting that can travel with the card, because the card is what people move between devices. */
export interface CardFileBackground {
  /** A base64 data URL of an image we produced. Never a link: a link would phone home. */
  image: string
  blur: boolean
}

export interface ParsedCardFile {
  card: BingoCard
  /** Shape-checked only. prepareImportedBackground decides whether it truly decodes. */
  background: CardFileBackground | null
  /** The file had a `background` field and it was not usable, so the caller can say so. */
  backgroundRejected: boolean
}

/**
 * Save the card to disk, exactly as it is stored plus, when this device has
 * one, the background. Same shape as before with extra top-level fields.
 */
export function downloadCardFile(card: BingoCard, background: CardFileBackground | null = null): void {
  const contents = background
    ? { ...card, fileVersion: CARD_FILE_VERSION, background }
    : { ...card, fileVersion: CARD_FILE_VERSION }
  const blob = new Blob([JSON.stringify(contents, null, 2)], { type: 'application/json' })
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
 * Read a card file back, background and all. Like the share decoder and unlike
 * normalizeCard, this is allowed to fail: pick the wrong file and you should
 * be told, not handed a blank card that silently replaced the one you had.
 *
 * Files from before backgrounds existed (versions 1 and 2) have no
 * `background` and come back with background null and rejected false.
 */
export async function parseCardFile(file: File): Promise<ParsedCardFile | null> {
  if (file.size > MAX_CARD_FILE_BYTES) return null

  let parsed: unknown

  try {
    parsed = JSON.parse(await file.text())
  } catch {
    return null
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  if (!Array.isArray((parsed as { squares?: unknown }).squares)) return null

  const record = parsed as { background?: unknown }
  const { background, rejected } = readBackgroundField(record.background)

  return { card: normalizeCard(parsed), background, backgroundRejected: rejected }
}

/** The card alone. Kept for callers that do not care about the background. */
export async function readCardFile(file: File): Promise<BingoCard | null> {
  return (await parseCardFile(file))?.card ?? null
}

function readBackgroundField(value: unknown): { background: CardFileBackground | null; rejected: boolean } {
  if (value === undefined || value === null) return { background: null, rejected: false }

  const source = typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
  // An explicit "no image" is a file that has no background, not a refused one.
  if (source && source.image === null) return { background: null, rejected: false }
  if (!source || !isBackgroundDataUrl(source.image)) return { background: null, rejected: true }

  return { background: { image: source.image, blur: source.blur === true }, rejected: false }
}

function cardFileName(card: BingoCard): string {
  const slug = card.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)

  return (slug || 'bingo-card') + FILE_SUFFIX
}
