/**
 * "Ambient" background: a tiny low-frequency (DCT) description of a picture,
 * small enough to ride inside a share link, that paints as a soft colour wash.
 *
 * It is NOT a thumbnail. It keeps the broad light/dark and colour layout of
 * the image (sky on top, warm bottom, a dark blob on the left...) and nothing
 * finer than a few cycles across the picture. Behind the 40% scrim, the frosted
 * tiles and an optional blur, that is what you can actually see of a background.
 *
 * This file is the FORMAT: the constants, the component layout, the integer
 * cos tables, the bit stream and base64url. Everything here is shared by the
 * encoder and the decoder, and none of it touches the DOM, so it runs in Node
 * and in a Worker. `encode.ts` and `decode.ts` sit on top; `render.ts` holds
 * the browser-only helpers.
 *
 * WIRE FORMAT v1 (bit stream, MSB first; the whole thing is then base64url, no
 * padding). Everything is integer-quantised; nothing depends on float rounding
 * except the final Math.round of exactly-computed quotients.
 *
 *   field      bits  meaning
 *   version      3   1. Decoders reject anything else (returns null).
 *   blur         1   sender had "blur background" on
 *   reserved     1   0. Decoders ignore it, so a later v1-compatible flag is possible.
 *   aspect       6   q; image width/height = 2^((q-32)/16). 0..63 -> 1:4 .. ~3.9:1.
 *   lx, ly       4+4 luma component counts - 1   (1..16 each)
 *   cx, cy       4+4 chroma component counts - 1 (1..16 each)
 *   acL          3   luma AC bits - 2   (2..9)
 *   acC          3   chroma AC bits - 2 (2..9)
 *   dcL          7   mean luma, 0..255 -> 0..127
 *   dcP, dcQ     6+6 mean chroma, -255..255 -> 0..63
 *   sL, sP, sQ   6x3 AC amplitude scale per channel, in units of 4 (0 = channel is flat)
 *   AC values        luma AC (triangle order), then P AC, then Q AC; each acL / acC
 *                    bits, mid-tread symmetric: code = round(t*L)+L, L = 2^(bits-1)-1,
 *                    t = coefficient / scale in [-1, 1].
 *   padding          zero bits up to a whole byte. Total length must match EXACTLY.
 *
 * Header = 3+1+1+6+16+6+19+18 = 70 bits. Colour space is ThumbHash's LPQ:
 * l=(r+g+b)/3, p=(r+g)/2-b, q=r-g (integer-friendly, decorrelated enough).
 *
 * Components are the triangular set (like ThumbHash): (cx,cy) != (0,0) with
 * cx*ny + cy*nx < nx*ny. A 6x6 luma grid is 20 AC values, not 35.
 *
 * A link already sent is out of our hands, so none of these numbers may change:
 * a different layout or quantiser is a new version beside this one, never an
 * edit to it.
 */

// ---- constants -------------------------------------------------------------

export const AMBIENT_VERSION = 1
export const HEADER_BITS = 70
export const MAX_COMPONENTS_PER_AXIS = 16
/** Hard ceiling on an ambient string: v1 at 16x16 components, 9 bits is 465 bytes = 620 chars. */
export const MAX_AMBIENT_CHARS = 640
/** Long edge of the picture the decoder renders. Smooth cosines: bilinear upscale is invisible. */
export const RENDER_LONG_EDGE = 64
/** Encoder analyses at most this many pixels per axis (also bounds the exact-integer sums). */
export const ANALYSIS_MAX = 64
export const ASPECT_MIN_Q = 0
export const ASPECT_MAX_Q = 63
export const COS_SCALE = 32768 // 2^15
export const SCALE_STEP = 4
export const DC_L_BITS = 7
export const DC_C_BITS = 6

export interface AmbientParams {
  /** Luma components along the LONG axis. The short axis follows the aspect ratio. */
  n: number
  /** Chroma components along the long axis. */
  nc: number
  /** Bits per luma AC value (2..9). */
  acL: number
  /** Bits per chroma AC value (2..9). */
  acC: number
  /** The sender's blur preference. */
  blur: boolean
  /**
   * Centre-crop the picture to this width/height ratio BEFORE analysing, so the
   * components describe what an object-cover backdrop on that screen shows.
   * null keeps the natural aspect (clamped to 1:4..3.9:1).
   */
  cropAspect: number | null
}

/** The recommended setting (see REPORT.md): ~28 bytes -> ~38 characters (max 44 over the test set). */
export const DEFAULT_PARAMS: AmbientParams = {
  n: 8,
  nc: 4,
  acL: 4,
  acC: 3,
  blur: false,
  cropAspect: null,
}

export interface AmbientImage {
  blur: boolean
  /** width / height of the picture the codes describe (object-cover this). */
  aspect: number
  width: number
  height: number
  /** width*height*4, opaque RGBA. */
  rgba: Uint8ClampedArray
}

// ---- component layout ------------------------------------------------------

export interface Layout {
  lx: number
  ly: number
  cx: number
  cy: number
}

/** The (cx, cy) pairs of the triangle for an nx x ny grid, DC excluded, in coding order. */
export function triangle(nx: number, ny: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let cy = 0; cy < ny; cy++) {
    for (let cx = cy === 0 ? 1 : 0; cx * ny + cy * nx < nx * ny; cx++) out.push([cx, cy])
  }
  return out
}

export function bodyBits(l: Layout, acL: number, acC: number): number {
  return (
    triangle(l.lx, l.ly).length * acL + 2 * triangle(l.cx, l.cy).length * acC
  )
}

export function totalBytes(l: Layout, acL: number, acC: number): number {
  return Math.ceil((HEADER_BITS + bodyBits(l, acL, acC)) / 8)
}

export function layoutFor(aspect: number, n: number, nc: number): Layout {
  const wide = aspect >= 1
  const fit = (long: number) => clampInt(long, 1, MAX_COMPONENTS_PER_AXIS)
  const short = (long: number) =>
    clampInt(Math.round(wide ? long / aspect : long * aspect), 1, MAX_COMPONENTS_PER_AXIS)
  const L = fit(n)
  const C = fit(nc)
  return wide
    ? { lx: L, ly: short(L), cx: C, cy: short(C) }
    : { lx: short(L), ly: L, cx: short(C), cy: C }
}

// ---- cos tables (integers, so accumulation is exact and engine independent) ---

const cosCache = new Map<string, Int32Array>()

/** table[c * n + i] = round(cos(pi * c * (i + 0.5) / n) * 2^15) */
export function cosTable(n: number, count: number): Int32Array {
  const key = n + ':' + count
  let t = cosCache.get(key)
  if (!t) {
    t = new Int32Array(n * count)
    for (let c = 0; c < count; c++) {
      for (let i = 0; i < n; i++) {
        t[c * n + i] = Math.round(Math.cos((Math.PI * c * (i + 0.5)) / n) * COS_SCALE)
      }
    }
    cosCache.set(key, t)
  }
  return t
}

// ---- quantiser helpers (both directions) -----------------------------------

export function clampInt(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/** Chroma DC has an odd number of levels (63) so exactly-grey (0) is representable. */
const C_HALF = (1 << (DC_C_BITS - 1)) - 1 // 31

export function chromaDcCode(v: number): number {
  return clampInt(Math.round((v / 255) * C_HALF), -C_HALF, C_HALF) + C_HALF
}

export function chromaDcValue(code: number): number {
  return ((Math.min(code, 2 * C_HALF) - C_HALF) / C_HALF) * 255
}

export function aspectToQ(ratio: number): number {
  return clampInt(Math.round(Math.log2(ratio) * 16) + 32, ASPECT_MIN_Q, ASPECT_MAX_Q)
}

export function qToAspect(q: number): number {
  return Math.pow(2, (q - 32) / 16)
}

// ---- bit I/O ---------------------------------------------------------------

export class BitWriter {
  bytes: Uint8Array
  pos = 0
  constructor(byteLength: number) {
    this.bytes = new Uint8Array(byteLength)
  }
  write(value: number, bits: number): void {
    for (let i = bits - 1; i >= 0; i--) {
      if ((value >> i) & 1) this.bytes[this.pos >> 3] |= 0x80 >> (this.pos & 7)
      this.pos++
    }
  }
}

export class BitReader {
  pos = 0
  bytes: Uint8Array
  constructor(bytes: Uint8Array) {
    this.bytes = bytes
  }
  read(bits: number): number {
    let v = 0
    for (let i = 0; i < bits; i++) {
      v = (v << 1) | ((this.bytes[this.pos >> 3] >> (7 - (this.pos & 7))) & 1)
      this.pos++
    }
    return v
  }
}

// ---- base64url -------------------------------------------------------------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const B64_INDEX = new Int8Array(128).fill(-1)
for (let i = 0; i < 64; i++) B64_INDEX[B64.charCodeAt(i)] = i

export function bytesToBase64Url(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0
    out += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)]
    if (i + 1 < bytes.length) out += B64[((b & 15) << 2) | (c >> 6)]
    if (i + 2 < bytes.length) out += B64[c & 63]
  }
  return out
}

/** null on any character outside the alphabet or an impossible length. Never throws. */
export function base64UrlToBytes(text: string): Uint8Array | null {
  if (text.length % 4 === 1) return null
  const out = new Uint8Array(Math.floor((text.length * 3) / 4))
  let o = 0
  for (let i = 0; i < text.length; i += 4) {
    let acc = 0
    let n = 0
    for (let j = 0; j < 4 && i + j < text.length; j++) {
      const code = text.charCodeAt(i + j)
      const v = code < 128 ? B64_INDEX[code] : -1
      if (v < 0) return null
      acc = (acc << 6) | v
      n++
    }
    acc <<= 6 * (4 - n)
    if (o < out.length) out[o++] = (acc >> 16) & 255
    if (o < out.length) out[o++] = (acc >> 8) & 255
    if (o < out.length) out[o++] = acc & 255
  }
  return out
}
