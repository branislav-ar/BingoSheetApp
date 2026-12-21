/**
 * The three ways a picture gets into the app: chosen from the picker, carried
 * inside an imported card file, or on its way to the share store.
 *
 * Each one validates, then hands the pixels to `canvas.ts`. The only thing
 * that differs between them is which budget applies and how much they are
 * allowed to trust the input.
 */

import { backdropFill, encodeCanvasBlob, encodeWithinBudget, HUGE, openImage } from './canvas'
import {
  ACCEPTED_IMAGE_TYPES,
  isBackgroundDataUrl,
  MAX_DATA_URL_CHARS,
  MAX_IMAGE_EDGE,
  MAX_SHARE_IMAGE_BYTES,
  MAX_UPLOAD_BYTES,
  SHARE_EDGE_STEPS,
  SHARE_IMAGE_EDGE,
  SHARE_QUALITY_STEPS,
  type PrepareResult,
  type PrepareShareResult,
} from './limits'

/**
 * Validate, downscale and re-encode a chosen file so it fits the storage budget.
 *
 * The type check is on the file's own MIME type rather than its extension, so
 * a renamed .mp4 is refused: the `accept` attribute is a filter in the picker,
 * not a guarantee about what comes back.
 */
export async function prepareBackground(file: File): Promise<PrepareResult> {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return { ok: false, failure: 'type' }
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, failure: 'tooLarge' }

  return encodeWithinBudget(file)
}

/**
 * Turn the `background.image` of an imported card file into something safe to
 * store, or say why not. The file is untrusted: it may hold anything in that
 * field, including a link to someone's server, which we must never fetch.
 *
 * Accepts only an inline base64 data URL of png/jpeg/webp/gif, capped in size,
 * that actually decodes. A WebP or JPEG that already fits the budget is kept
 * byte for byte (so a round trip loses nothing); anything else is re-encoded
 * through the same pipeline as an upload.
 */
export async function prepareImportedBackground(image: unknown): Promise<PrepareResult> {
  if (!isBackgroundDataUrl(image)) return { ok: false, failure: 'type' }

  let blob: Blob
  try {
    // A data: URL never touches the network.
    blob = await (await fetch(image)).blob()
  } catch {
    return { ok: false, failure: 'decode' }
  }

  if (blob.size > MAX_UPLOAD_BYTES) return { ok: false, failure: 'tooLarge' }

  const source = await openImage(blob)
  if (source === HUGE) return { ok: false, failure: 'tooLarge' }
  if (!source) return { ok: false, failure: 'decode' }

  try {
    const fitsAsIs =
      image.length <= MAX_DATA_URL_CHARS &&
      /^data:image\/(?:webp|jpeg);/.test(image) &&
      Math.max(source.width, source.height) <= MAX_IMAGE_EDGE
    if (fitsAsIs) return { ok: true, dataUrl: image }
  } finally {
    source.close()
  }

  return encodeWithinBudget(blob)
}

/**
 * Re-encode a picture for the share store at a size worth sending.
 *
 * `source` is the original file when this device still has it, and the stored
 * background otherwise — after a reload the 1600px copy in localStorage is the best
 * thing left, and it is still more than a phone screen can show.
 *
 * A WebP or JPEG that is already small enough is passed through untouched, so the
 * common case loses nothing to a second round of lossy encoding.
 */
export async function prepareShareImage(source: File | string): Promise<PrepareShareResult> {
  let blob: Blob

  if (typeof source === 'string') {
    if (!isBackgroundDataUrl(source)) return { ok: false, failure: 'type' }
    try {
      // A data: URL never touches the network.
      blob = await (await fetch(source)).blob()
    } catch {
      return { ok: false, failure: 'decode' }
    }
  } else {
    if (!ACCEPTED_IMAGE_TYPES.includes(source.type)) return { ok: false, failure: 'type' }
    blob = source
  }

  if (blob.size > MAX_UPLOAD_BYTES) return { ok: false, failure: 'tooLarge' }

  const image = await openImage(blob)
  if (image === HUGE) return { ok: false, failure: 'tooLarge' }
  if (!image) return { ok: false, failure: 'decode' }

  try {
    const fitsAsIs =
      blob.size <= MAX_SHARE_IMAGE_BYTES &&
      (blob.type === 'image/webp' || blob.type === 'image/jpeg') &&
      Math.max(image.width, image.height) <= SHARE_IMAGE_EDGE
    if (fitsAsIs) return { ok: true, blob }

    const fill = backdropFill()
    const longest = Math.max(image.width, image.height)
    let sawSmallEnough = false

    for (const edge of SHARE_EDGE_STEPS) {
      // Never upscale, and skip steps that would repeat the previous size.
      const scale = Math.min(1, edge / longest)
      if (scale === 1 && sawSmallEnough) continue
      if (scale === 1) sawSmallEnough = true

      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))

      const context = canvas.getContext('2d')
      if (!context) return { ok: false, failure: 'decode' }

      context.fillStyle = fill
      context.fillRect(0, 0, canvas.width, canvas.height)
      image.draw(context, canvas.width, canvas.height)

      for (const quality of SHARE_QUALITY_STEPS) {
        const encoded = await encodeCanvasBlob(canvas, quality)
        if (!encoded) return { ok: false, failure: 'decode' }
        if (encoded.size <= MAX_SHARE_IMAGE_BYTES) return { ok: true, blob: encoded }
        // A PNG ignores quality, so lower numbers cannot help: go smaller instead.
        if (encoded.type === 'image/png') break
      }
    }

    return { ok: false, failure: 'tooLarge' }
  } finally {
    image.close()
  }
}
