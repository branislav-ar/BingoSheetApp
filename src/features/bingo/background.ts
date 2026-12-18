/** Kept out of the card entirely: it is a property of this device, not of the card. */
const IMAGE_KEY = 'bingo:background:v1'
const BLUR_KEY = 'bingo:background:blur:v1'
/** Only so the settings panel can name the picture. Absent for an older or imported one. */
const NAME_KEY = 'bingo:background:name:v1'

/** Long enough for any real filename, short enough that nothing odd gets stored. */
const MAX_NAME_LENGTH = 120

/** What the picker offers and what we actually accept. Video is not on the list. */
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const BACKGROUND_ACCEPT = ACCEPTED_IMAGE_TYPES.join(',')

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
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
const EDGE_STEPS = [MAX_IMAGE_EDGE, 1280, 1024, 800, 640, 480]
const QUALITY_STEPS = [0.8, 0.7, 0.6, 0.5]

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

const SHARE_EDGE_STEPS = [SHARE_IMAGE_EDGE, 2048, 1600, 1280]
const SHARE_QUALITY_STEPS = [0.85, 0.75, 0.65]

/** Refuse to even decode pictures with more pixels than this (decompression bombs). */
const MAX_SOURCE_PIXELS = 80_000_000

export type BackgroundFailure = 'type' | 'tooLarge' | 'decode' | 'quota'

export type PrepareResult =
  | { ok: true; dataUrl: string }
  | { ok: false; failure: BackgroundFailure }

export type PrepareShareResult =
  | { ok: true; blob: Blob }
  | { ok: false; failure: BackgroundFailure }

/** The only shape of image an imported file may carry: an inline base64 data URL. */
const DATA_URL_PATTERN = /^data:(image\/(?:png|jpeg|webp|gif));base64,[A-Za-z0-9+/]+={0,2}$/

/** Base64 of the largest upload we accept, plus the header. Above this a file is not even looked at. */
export const MAX_IMPORT_DATA_URL_CHARS = Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 64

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

/** True for a string that is nothing but a size-capped base64 data URL of an accepted image type. */
export function isBackgroundDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_IMPORT_DATA_URL_CHARS &&
    DATA_URL_PATTERN.test(value)
  )
}

interface DecodedImage {
  width: number
  height: number
  draw: (context: CanvasRenderingContext2D, width: number, height: number) => void
  close: () => void
}

/**
 * Decode with an <img>, not createImageBitmap: drawing an <img> applies the
 * EXIF orientation in every current browser, while WebKit's createImageBitmap
 * has open bugs where a phone photo comes out sideways. createImageBitmap stays
 * as the fallback for anything the <img> refuses.
 */
async function openImage(blob: Blob): Promise<DecodedImage | typeof HUGE | null> {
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

/** Marks a picture refused for its pixel count, before anything has tried to decode it in full. */
const HUGE = Symbol('huge')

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
function backdropFill(): string {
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
async function encodeCanvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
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

async function encodeWithinBudget(blob: Blob): Promise<PrepareResult> {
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

export function loadBackground(): string | null {
  try {
    return localStorage.getItem(IMAGE_KEY)
  } catch {
    return null
  }
}

/**
 * False means the write failed — almost always because the image blew the
 * quota. A failed setItem leaves the previous image in place. The read-back
 * also catches iOS 16.0/16.1, where WebKit cleared storage after a quota error
 * instead of throwing (WebKit bug 245479, fixed in later releases).
 */
export function saveBackground(dataUrl: string): boolean {
  try {
    localStorage.setItem(IMAGE_KEY, dataUrl)
    return localStorage.getItem(IMAGE_KEY) === dataUrl
  } catch {
    return false
  }
}

export function clearBackground(): void {
  try {
    localStorage.removeItem(IMAGE_KEY)
    localStorage.removeItem(NAME_KEY)
  } catch {
    // Nothing to do: the in-memory state is already cleared.
  }
}

export function loadBackgroundName(): string | null {
  try {
    const name = localStorage.getItem(NAME_KEY)
    return name !== null && name.length > 0 ? name : null
  } catch {
    return null
  }
}

/** Null for a picture with no filename to show, such as one out of an imported card. */
export function saveBackgroundName(name: string | null): void {
  try {
    if (name === null) localStorage.removeItem(NAME_KEY)
    else localStorage.setItem(NAME_KEY, name.slice(0, MAX_NAME_LENGTH))
  } catch {
    // A missing name only costs a generic label.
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
