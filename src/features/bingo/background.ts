/** Kept out of the card entirely: it is a property of this device, not of the card. */
const IMAGE_KEY = 'bingo:background:v1'
const BLUR_KEY = 'bingo:background:blur:v1'

/** What the picker offers and what we actually accept. Video is not on the list. */
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const BACKGROUND_ACCEPT = ACCEPTED_IMAGE_TYPES.join(',')

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
/** Long side after downscaling. Plenty behind a 640px grid, and keeps localStorage happy. */
export const MAX_IMAGE_EDGE = 1600
const WEBP_QUALITY = 0.8

export type BackgroundFailure = 'type' | 'tooLarge' | 'decode' | 'quota'

export type PrepareResult =
  | { ok: true; dataUrl: string }
  | { ok: false; failure: BackgroundFailure }

/**
 * Validate, downscale and re-encode a chosen file.
 *
 * The type check is on the file's own MIME type rather than its extension, so
 * a renamed .mp4 is refused: the `accept` attribute is a filter in the picker,
 * not a guarantee about what comes back.
 */
export async function prepareBackground(file: File): Promise<PrepareResult> {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return { ok: false, failure: 'type' }
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, failure: 'tooLarge' }

  let bitmap: ImageBitmap
  try {
    // Decodes off the main thread, and takes the first frame of an animated GIF.
    bitmap = await createImageBitmap(file)
  } catch {
    return { ok: false, failure: 'decode' }
  }

  try {
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))

    const context = canvas.getContext('2d')
    if (!context) return { ok: false, failure: 'decode' }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    // Browsers that cannot encode WebP quietly hand back a PNG; either is fine
    // to store and display, so take what we are given rather than fail.
    const dataUrl = canvas.toDataURL('image/webp', WEBP_QUALITY)
    if (!dataUrl.startsWith('data:image/')) return { ok: false, failure: 'decode' }

    return { ok: true, dataUrl }
  } finally {
    bitmap.close()
  }
}

export function loadBackground(): string | null {
  try {
    return localStorage.getItem(IMAGE_KEY)
  } catch {
    return null
  }
}

/** False means the write failed — almost always because the image blew the quota. */
export function saveBackground(dataUrl: string): boolean {
  try {
    localStorage.setItem(IMAGE_KEY, dataUrl)
    return true
  } catch {
    return false
  }
}

export function clearBackground(): void {
  try {
    localStorage.removeItem(IMAGE_KEY)
  } catch {
    // Nothing to do: the in-memory state is already cleared.
  }
}

export function loadBackgroundBlur(): boolean {
  try {
    return localStorage.getItem(BLUR_KEY) === '1'
  } catch {
    return false
  }
}

export function saveBackgroundBlur(blur: boolean): void {
  try {
    localStorage.setItem(BLUR_KEY, blur ? '1' : '0')
  } catch {
    // A lost preference must not break the upload that just succeeded.
  }
}

/** Roughly how many bytes a data URL will occupy in localStorage (UTF-16). */
export function approximateBytes(dataUrl: string): number {
  return dataUrl.length * 2
}
