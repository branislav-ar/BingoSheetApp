/**
 * What counts as an image the app will take in, as an inline data URL.
 *
 * This sits in `lib` rather than in the background feature because two
 * unrelated callers need the same answer: the background picker, and the
 * `.bingo.json` importer in `core/cardFile.ts`. Leaving it in the feature
 * would make `core` depend on a feature, which is backwards.
 *
 * Validation only — nothing here decodes, resizes or draws.
 */

/** The only shape of image an imported file may carry: an inline base64 data URL. */
const DATA_URL_PATTERN = /^data:(image\/(?:png|jpeg|webp|gif));base64,[A-Za-z0-9+/]+={0,2}$/

/** The largest image file the app accepts, before any re-encoding. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

/** Base64 of the largest upload we accept, plus the header. Above this a file is not even looked at. */
export const MAX_IMPORT_DATA_URL_CHARS = Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 64

/** True for a string that is nothing but a size-capped base64 data URL of an accepted image type. */
export function isBackgroundDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_IMPORT_DATA_URL_CHARS &&
    DATA_URL_PATTERN.test(value)
  )
}
