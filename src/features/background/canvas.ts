/**
 * Decoding and re-encoding pictures through a canvas.
 *
 * All the browser quirks live here: EXIF orientation, Safari's silent refusal
 * to encode WebP, decompression bombs, and the step-down loop that keeps
 * shrinking until a result fits its budget. `prepare.ts` sits on top and only
 * decides which budget applies.
 */

import {
  EDGE_STEPS,
  MAX_DATA_URL_CHARS,
  MAX_SOURCE_PIXELS,
  QUALITY_STEPS,
  type PrepareResult,
} from './limits'

export interface DecodedImage {
  width: number
  height: number
  draw: (context: CanvasRenderingContext2D, width: number, height: number) => void
  close: () => void
}

/** Marks a picture refused for its pixel count, before anything has tried to decode it in full. */
export const HUGE = Symbol('huge')

/**
 * Decode with an <img>, not createImageBitmap: drawing an <img> applies the
 * EXIF orientation in every current browser, while WebKit's createImageBitmap
 * has open bugs where a phone photo comes out sideways. createImageBitmap stays
 * as the fallback for anything the <img> refuses.
 */
export async function openImage(blob: Blob): Promise<DecodedImage | typeof HUGE | null> {
  const viaElement = await openWithElement(blob)
  if (viaElement) return viaElement

  try {
    const bitmap = await createImageBitmap(blob)
    if (bitmap.width * bitmap.height > MAX_SOURCE_PIXELS) {
      bitmap.close()
      return HUGE
    }
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (context, width, height) => context.drawImage(bitmap, 0, 0, width, height),
      close: () => bitmap.close(),
    }
  } catch {
    return null
  }
}

function openWithElement(blob: Blob): Promise<DecodedImage | typeof HUGE | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()

    const finish = (value: DecodedImage | typeof HUGE | null) => {
      URL.revokeObjectURL(url)
      resolve(value)
    }

    image.onerror = () => finish(null)
    image.onload = () => {
      const width = image.naturalWidth
      const height = image.naturalHeight
      if (width < 1 || height < 1) return finish(null)
      // The size is known from the header alone, so a tiny file that expands to
      // gigabytes is turned away before decode() or a canvas ever sees it.
      if (width * height > MAX_SOURCE_PIXELS) return finish(HUGE)

      // Draw straight from the element once it has loaded; decode() is only a
      // hint to do the work early, and some Safari versions reject it for
      // images that draw perfectly well.
      void (image.decode ? image.decode().catch(() => undefined) : Promise.resolve()).then(() =>
        finish({
          width,
          height,
          draw: (context, w, h) => context.drawImage(image, 0, 0, w, h),
          close: () => undefined,
        }),
      )
    }
    image.src = url
  })
}

/** What to paint under a transparent PNG/GIF: the page background, so it looks as it will on screen. */
export function backdropFill(): string {
  const fallback = '#000'
  try {
    return getComputedStyle(document.body).backgroundColor || fallback
  } catch {
    return fallback
  }
}

/**
 * Webp is smaller, but Safari cannot encode it from a canvas and silently
 * returns a PNG instead (a PNG of a photo is several times the size). We find
 * out by looking at what came back, and stop asking once it has failed.
 */
let canEncodeWebp = true

function encodeCanvas(canvas: HTMLCanvasElement, quality: number): string | null {
  if (canEncodeWebp) {
    const url = canvas.toDataURL('image/webp', quality)
    if (url.startsWith('data:image/webp;')) return url
    canEncodeWebp = false
  }

  const url = canvas.toDataURL('image/jpeg', quality)
  // A failed encode (canvas too big for the device's memory) yields "data:,".
  return /^data:image\/(?:jpeg|png);/.test(url) ? url : null
}

/** The same WebP-or-JPEG dance as encodeCanvas, straight to bytes for the uploader. */
export async function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob | null> {
  if (canEncodeWebp) {
    const webp = await canvasToBlob(canvas, 'image/webp', quality)
    if (webp?.type === 'image/webp') return webp
    canEncodeWebp = false
  }

  const jpeg = await canvasToBlob(canvas, 'image/jpeg', quality)
  return jpeg && /^image\/(?:jpeg|png)$/.test(jpeg.type) ? jpeg : null
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/** Shrink and re-encode until the data URL fits the on-device storage budget. */
export async function encodeWithinBudget(blob: Blob): Promise<PrepareResult> {
  const source = await openImage(blob)
  if (source === HUGE) return { ok: false, failure: 'tooLarge' }
  if (!source) return { ok: false, failure: 'decode' }

  try {
    const fill = backdropFill()
    const longest = Math.max(source.width, source.height)
    let sawSmallEnough = false

    for (const edge of EDGE_STEPS) {
      // Never upscale, and skip steps that would repeat the previous size.
      const scale = Math.min(1, edge / longest)
      if (scale === 1 && sawSmallEnough) continue
      if (scale === 1) sawSmallEnough = true

      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(source.width * scale))
      canvas.height = Math.max(1, Math.round(source.height * scale))

      const context = canvas.getContext('2d')
      if (!context) return { ok: false, failure: 'decode' }

      context.fillStyle = fill
      context.fillRect(0, 0, canvas.width, canvas.height)
      source.draw(context, canvas.width, canvas.height)

      for (const quality of QUALITY_STEPS) {
        const dataUrl = encodeCanvas(canvas, quality)
        if (!dataUrl) return { ok: false, failure: 'decode' }
        if (dataUrl.length <= MAX_DATA_URL_CHARS) return { ok: true, dataUrl }
        // A PNG ignores quality, so lower numbers cannot help: go smaller instead.
        if (dataUrl.startsWith('data:image/png;')) break
      }
    }

    return { ok: false, failure: 'tooLarge' }
  } finally {
    source.close()
  }
}
