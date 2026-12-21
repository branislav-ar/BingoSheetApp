/**
 * The browser side of the ambient wash: canvas in, canvas out.
 *
 * Everything here needs a DOM, which is exactly why it is kept apart from
 * `format.ts`, `encode.ts` and `decode.ts` — those three run anywhere, so the
 * wire format can be exercised in Node without a headless browser.
 */

import { decodeAmbient } from './decode.ts'
import { encodeAmbient } from './encode.ts'
import type { AmbientImage, AmbientParams } from './format.ts'

/** Paint a decoded ambient into a PNG data URL for a plain <img>. null if canvas is unavailable. */
export function ambientToDataUrl(img: AmbientImage): string | null {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/** A link's ambient text, ready to paint: a PNG data URL plus the sender's blur flag. Null if absent or unusable. */
export function ambientWash(text: string | null): { url: string; blur: boolean } | null {
  if (!text) return null
  const decoded = decodeAmbient(text)
  const url = decoded ? ambientToDataUrl(decoded) : null
  return decoded && url ? { url, blur: decoded.blur } : null
}

/**
 * Encode whatever is ALREADY on screen as the background: pass the same canvas
 * (or the decoded <img>) that produced the stored full image, so orientation,
 * GIF first frame and alpha handling match it by construction.
 *
 * `cropAspect` (e.g. window.innerWidth / window.innerHeight) crops the centre
 * before analysis. Returns null if the source cannot be read (tainted/empty).
 */
export function ambientFromSource(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  params: Partial<AmbientParams> = {},
): string | null {
  try {
    if (!(sourceWidth >= 1 && sourceHeight >= 1)) return null
    // At most 2:1 reduction in one bilinear step (browsers alias beyond that); the
    // integer box filter in the core does the rest.
    const k = Math.min(1, 800 / Math.max(sourceWidth, sourceHeight))
    const w = Math.max(1, Math.round(sourceWidth * k))
    const h = Math.max(1, Math.round(sourceHeight * k))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.fillStyle = '#000' // transparent pixels become black, as under the scrim
    ctx.fillRect(0, 0, w, h)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, w, h)
    const data = ctx.getImageData(0, 0, w, h)
    return encodeAmbient(data.data, w, h, params)
  } catch {
    return null
  }
}

let lastFromDataUrl: { dataUrl: string; blur: boolean; ambient: string | null } | null = null

/**
 * The ambient text for a stored background (a data URL), with the sender's blur
 * preference folded in. Remembers its last answer: the same image is asked about
 * every time the share dialog opens. Resolves to null if the image cannot be read.
 */
export async function ambientFromDataUrl(dataUrl: string, blur: boolean): Promise<string | null> {
  if (lastFromDataUrl && lastFromDataUrl.dataUrl === dataUrl && lastFromDataUrl.blur === blur) {
    return lastFromDataUrl.ambient
  }

  let ambient: string | null = null
  try {
    const image = new Image()
    image.src = dataUrl
    await image.decode()
    ambient = ambientFromSource(image, image.naturalWidth, image.naturalHeight, { blur })
  } catch {
    // Unreadable image: no wash, and the link is simply a little shorter.
  }

  lastFromDataUrl = { dataUrl, blur, ambient }
  return ambient
}
