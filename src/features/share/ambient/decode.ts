/**
 * The ambient decoder: a v1 payload in, a small opaque RGBA picture out.
 *
 * Every entry point takes untrusted text from somebody else's link, so none of
 * them throws and none of them trusts a length: `null` is the answer for
 * anything that is not exactly a valid v1 payload. Work is bounded by the
 * format itself — at most 16x16 components (a triangle of <= 135 per channel)
 * over a render of at most 64x64.
 */

import {
  AMBIENT_VERSION,
  BitReader,
  base64UrlToBytes,
  chromaDcValue,
  DC_C_BITS,
  DC_L_BITS,
  HEADER_BITS,
  MAX_AMBIENT_CHARS,
  qToAspect,
  RENDER_LONG_EDGE,
  SCALE_STEP,
  totalBytes,
  triangle,
  type AmbientImage,
  type Layout,
} from './format.ts'

/** Header facts without rendering; null if the bytes are not a valid v1 ambient. */
export function parseAmbientHeader(bytes: Uint8Array): {
  blur: boolean
  aspect: number
  layout: Layout
  acL: number
  acC: number
} | null {
  if (bytes.length * 8 < HEADER_BITS) return null
  const br = new BitReader(bytes)
  if (br.read(3) !== AMBIENT_VERSION) return null
  const blur = br.read(1) === 1
  br.read(1)
  const aspect = qToAspect(br.read(6))
  const layout: Layout = {
    lx: br.read(4) + 1,
    ly: br.read(4) + 1,
    cx: br.read(4) + 1,
    cy: br.read(4) + 1,
  }
  const acL = br.read(3) + 2
  const acC = br.read(3) + 2
  if (bytes.length !== totalBytes(layout, acL, acC)) return null
  return { blur, aspect, layout, acL, acC }
}

/**
 * Decode raw bytes into a small opaque RGBA picture. Never throws; null for
 * anything that is not exactly a valid v1 payload.
 */
export function decodeAmbientBytes(bytes: Uint8Array): AmbientImage | null {
  try {
    const head = parseAmbientHeader(bytes)
    if (!head) return null
    const br = new BitReader(bytes)
    br.pos = 3 + 1 + 1 + 6 + 16 + 6
    const { layout: lay, acL, acC } = head

    const dcL = (br.read(DC_L_BITS) / ((1 << DC_L_BITS) - 1)) * 255
    const dcP = chromaDcValue(br.read(DC_C_BITS))
    const dcQ = chromaDcValue(br.read(DC_C_BITS))
    const sL = br.read(6) * SCALE_STEP
    const sP = br.read(6) * SCALE_STEP
    const sQ = br.read(6) * SCALE_STEP

    const readAc = (count: number, s: number, bits: number): number[] => {
      const lv = (1 << (bits - 1)) - 1
      const out: number[] = []
      for (let i = 0; i < count; i++) {
        const code = Math.min(br.read(bits), 2 * lv) // the one spare code is read as +max
        out.push(((code - lv) / lv) * s)
      }
      return out
    }
    const lComps = triangle(lay.lx, lay.ly)
    const cComps = triangle(lay.cx, lay.cy)
    const lAc = readAc(lComps.length, sL, acL)
    const pAc = readAc(cComps.length, sP, acC)
    const qAc = readAc(cComps.length, sQ, acC)

    const ratio = head.aspect
    const width = ratio >= 1 ? RENDER_LONG_EDGE : Math.max(1, Math.round(RENDER_LONG_EDGE * ratio))
    const height = ratio >= 1 ? Math.max(1, Math.round(RENDER_LONG_EDGE / ratio)) : RENDER_LONG_EDGE

    const maxX = Math.max(lay.lx, lay.cx)
    const maxY = Math.max(lay.ly, lay.cy)
    const fx = new Float64Array(maxX * width)
    const fy = new Float64Array(maxY * height)
    for (let c = 0; c < maxX; c++)
      for (let x = 0; x < width; x++) fx[c * width + x] = Math.cos((Math.PI * c * (x + 0.5)) / width)
    for (let c = 0; c < maxY; c++)
      for (let y = 0; y < height; y++) fy[c * height + y] = Math.cos((Math.PI * c * (y + 0.5)) / height)

    const rgba = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let l = dcL
        for (let i = 0; i < lComps.length; i++) {
          const [cx, cy] = lComps[i]
          l += lAc[i] * fx[cx * width + x] * fy[cy * height + y]
        }
        let p = dcP
        let q = dcQ
        for (let i = 0; i < cComps.length; i++) {
          const [cx, cy] = cComps[i]
          const basis = fx[cx * width + x] * fy[cy * height + y]
          p += pAc[i] * basis
          q += qAc[i] * basis
        }
        const b = l - (2 * p) / 3
        const r = p + b + q / 2
        const g = p + b - q / 2
        const o = (y * width + x) * 4
        rgba[o] = r // Uint8ClampedArray clamps and rounds
        rgba[o + 1] = g
        rgba[o + 2] = b
        rgba[o + 3] = 255
      }
    }
    return { blur: head.blur, aspect: ratio, width, height, rgba }
  } catch {
    return null
  }
}

/** Untrusted text in, picture out. Never throws. */
export function decodeAmbient(text: string): AmbientImage | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_AMBIENT_CHARS) return null
  const bytes = base64UrlToBytes(text)
  return bytes ? decodeAmbientBytes(bytes) : null
}
