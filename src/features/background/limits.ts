/**
 * What the background feature accepts, and the budgets it has to encode into.
 *
 * Numbers and types only — nothing here decodes, draws or stores. Both the
 * on-device copy and the share-store copy get their ceilings from this file so
 * the two cannot drift.
 */

// The data-URL shape test and the upload cap live in lib because `core/cardFile.ts`
// applies the same rule to an imported .bingo.json, and core must not reach into
// a feature.
export {
  isBackgroundDataUrl,
  MAX_IMPORT_DATA_URL_CHARS,
  MAX_UPLOAD_BYTES,
} from '@/lib/imageDataUrl'

/** What the picker offers and what we actually accept. Video is not on the list. */
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const BACKGROUND_ACCEPT = ACCEPTED_IMAGE_TYPES.join(',')

/** Long side after downscaling. Plenty behind a 640px grid. The budget below may force it smaller. */
export const MAX_IMAGE_EDGE = 1600

/**
 * The most characters a stored background data URL may have.
 *
 * localStorage keeps strings as UTF-16, so this costs twice as many bytes: 1.4M
 * characters is 2.8MB of a quota that is about 5MB on iOS Safari (2.5M
 * characters) and 10MB on Chrome. That leaves Safari room for the card, the
 * marks and a replacement image being written while the old one still counts.
 * In file terms it is roughly 1MB of image, so an exported card stays an
 * easy attachment. A 1600px photo at WebP quality 0.8 is typically a third of
 * this, so the budget only bites on noisy or very detailed pictures.
 */
export const MAX_DATA_URL_CHARS = 1_400_000

/** Tried in order: the first size and quality whose data URL fits the budget wins. */
export const EDGE_STEPS = [MAX_IMAGE_EDGE, 1280, 1024, 800, 640, 480]
export const QUALITY_STEPS = [0.8, 0.7, 0.6, 0.5]

/**
 * The copy that goes to the share store, which has no localStorage quota to respect —
 * only a free tier to stay inside.
 *
 * 2560px rather than the original file: the backdrop is drawn object-cover behind a
 * scrim, so on the widest phone at 3x device pixels there are under 1300 of them to
 * fill. Anything past that is bandwidth nobody can see, and bandwidth is the metered
 * thing (10GB a month, after which Blob stops for 30 days).
 */
export const SHARE_IMAGE_EDGE = 2560

/** Hard ceiling on what we will upload. Pinned to the same number in api/blob-upload.ts. */
export const MAX_SHARE_IMAGE_BYTES = 2 * 1024 * 1024

export const SHARE_EDGE_STEPS = [SHARE_IMAGE_EDGE, 2048, 1600, 1280]
export const SHARE_QUALITY_STEPS = [0.85, 0.75, 0.65]

/** Refuse to even decode pictures with more pixels than this (decompression bombs). */
export const MAX_SOURCE_PIXELS = 80_000_000

export type BackgroundFailure = 'type' | 'tooLarge' | 'decode' | 'quota'

export type PrepareResult =
  | { ok: true; dataUrl: string }
  | { ok: false; failure: BackgroundFailure }

export type PrepareShareResult =
  | { ok: true; blob: Blob }
  | { ok: false; failure: BackgroundFailure }

/** Roughly how many bytes a data URL will occupy in localStorage (UTF-16). */
export function approximateBytes(dataUrl: string): number {
  return dataUrl.length * 2
}
