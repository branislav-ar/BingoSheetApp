/**
 * "Ambient" background: a tiny low-frequency (DCT) description of a picture,
 * small enough to ride inside a share link, that paints as a soft colour wash.
 *
 * It is NOT a thumbnail. It keeps the broad light/dark and colour layout of
 * the image (sky on top, warm bottom, a dark blob on the left...) and nothing
 * finer than a few cycles across the picture. Behind the 40% scrim, the frosted
 * tiles and an optional blur, that is what you can actually see of a background.
 *
 * Dependency-free, no DOM in the core (encodeAmbientRGBA / decodeAmbient run in
 * Node and in a Worker), DOM helpers at the bottom.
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
 */

// ---- constants -------------------------------------------------------------

export const AMBIENT_VERSION = 1
const HEADER_BITS = 70
const MAX_COMPONENTS_PER_AXIS = 16
/** Hard ceiling on an ambient string: v1 at 16x16 components, 9 bits is 465 bytes = 620 chars. */
export const MAX_AMBIENT_CHARS = 640
/** Long edge of the picture the decoder renders. Smooth cosines: bilinear upscale is invisible. */
export const RENDER_LONG_EDGE = 64
/** Encoder analyses at most this many pixels per axis (also bounds the exact-integer sums). */
const ANALYSIS_MAX = 64
const ASPECT_MIN_Q = 0
const ASPECT_MAX_Q = 63
const COS_SCALE = 32768 // 2^15
const SCALE_STEP = 4
const DC_L_BITS = 7
const DC_C_BITS = 6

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

interface Layout {
  lx: number
  ly: number
  cx: number
  cy: number
}

/** The (cx, cy) pairs of the triangle for an nx x ny grid, DC excluded, in coding order. */
function triangle(nx: number, ny: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let cy = 0; cy < ny; cy++) {
    for (let cx = cy === 0 ? 1 : 0; cx * ny + cy * nx < nx * ny; cx++) out.push([cx, cy])
  }
  return out
}

function bodyBits(l: Layout, acL: number, acC: number): number {
  return (
    triangle(l.lx, l.ly).length * acL + 2 * triangle(l.cx, l.cy).length * acC
  )
}

function totalBytes(l: Layout, acL: number, acC: number): number {
  return Math.ceil((HEADER_BITS + bodyBits(l, acL, acC)) / 8)
}

// ---- cos tables (integers, so accumulation is exact and engine independent) ---

const cosCache = new Map<string, Int32Array>()

/** table[c * n + i] = round(cos(pi * c * (i + 0.5) / n) * 2^15) */
function cosTable(n: number, count: number): Int32Array {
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

// ---- bit I/O ---------------------------------------------------------------

class BitWriter {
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

class BitReader {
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

// ---- encoder ---------------------------------------------------------------

function clampInt(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/** Chroma DC has an odd number of levels (63) so exactly-grey (0) is representable. */
const C_HALF = (1 << (DC_C_BITS - 1)) - 1 // 31
function chromaDcCode(v: number): number {
  return clampInt(Math.round((v / 255) * C_HALF), -C_HALF, C_HALF) + C_HALF
}
function chromaDcValue(code: number): number {
  return ((Math.min(code, 2 * C_HALF) - C_HALF) / C_HALF) * 255
}

function aspectToQ(ratio: number): number {
  return clampInt(Math.round(Math.log2(ratio) * 16) + 32, ASPECT_MIN_Q, ASPECT_MAX_Q)
}

function qToAspect(q: number): number {
  return Math.pow(2, (q - 32) / 16)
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

/** Opaque integer LPQ planes for a w x h analysis grid: L3 = r+g+b, P2 = r+g-2b, Q = r-g. */
interface Planes {
  w: number
  h: number
  l3: Int32Array
  p2: Int32Array
  q: Int32Array
}

/**
 * Integer box filter to at most ANALYSIS_MAX per axis, compositing straight
 * alpha over black, optionally after a centre crop. Integer bounds, so the
 * same pixels always give the same planes.
 */
function analysisPlanes(
  rgba: Uint8ClampedArray | Uint8Array,
  sw: number,
  sh: number,
  cropAspect: number | null,
): Planes | null {
  let x0 = 0
  let y0 = 0
  let cw = sw
  let ch = sh
  const natural = sw / sh
  const target = cropAspect ?? clampInt(natural, 0.25, 3.9)
  if (Math.abs(natural - target) > 1e-9) {
    if (natural > target) {
      cw = Math.max(1, Math.round(sh * target))
      x0 = Math.floor((sw - cw) / 2)
    } else {
      ch = Math.max(1, Math.round(sw / target))
      y0 = Math.floor((sh - ch) / 2)
    }
  }
  const scale = Math.max(cw, ch) / ANALYSIS_MAX
  const w = Math.max(1, Math.min(ANALYSIS_MAX, Math.round(cw / Math.max(scale, 1))))
  const h = Math.max(1, Math.min(ANALYSIS_MAX, Math.round(ch / Math.max(scale, 1))))
  const l3 = new Int32Array(w * h)
  const p2 = new Int32Array(w * h)
  const q = new Int32Array(w * h)
  for (let y = 0; y < h; y++) {
    const ya = y0 + Math.floor((y * ch) / h)
    const yb = Math.max(ya + 1, y0 + Math.floor(((y + 1) * ch) / h))
    for (let x = 0; x < w; x++) {
      const xa = x0 + Math.floor((x * cw) / w)
      const xb = Math.max(xa + 1, x0 + Math.floor(((x + 1) * cw) / w))
      let r = 0
      let g = 0
      let b = 0
      for (let yy = ya; yy < yb; yy++) {
        for (let xx = xa; xx < xb; xx++) {
          const i = (yy * sw + xx) * 4
          const a = rgba[i + 3]
          // straight alpha over black, kept in 0..255*255 until the divide below
          r += rgba[i] * a
          g += rgba[i + 1] * a
          b += rgba[i + 2] * a
        }
      }
      const area = (yb - ya) * (xb - xa) * 255
      const R = Math.round(r / area)
      const G = Math.round(g / area)
      const B = Math.round(b / area)
      const k = y * w + x
      l3[k] = R + G + B
      p2[k] = R + G - 2 * B
      q[k] = R - G
    }
  }
  return { w, h, l3, p2, q }
}

/** Mean and the requested AC coefficients of one plane, as exact-quotient doubles. */
function analyse(
  plane: Int32Array,
  w: number,
  h: number,
  nx: number,
  ny: number,
  denom: number,
): { dc: number; ac: number[] } {
  const comps = triangle(nx, ny)
  const tx = cosTable(w, nx)
  const ty = cosTable(h, ny)
  // separable: rowSum[cx][y] = sum_x plane[y][x] * Tx[cx][x]
  const rowSum = new Float64Array(nx * h)
  for (let cx = 0; cx < nx; cx++) {
    for (let y = 0; y < h; y++) {
      let s = 0
      for (let x = 0; x < w; x++) s += plane[y * w + x] * tx[cx * w + x]
      rowSum[cx * h + y] = s
    }
  }
  const coef = (cx: number, cy: number): number => {
    let s = 0
    for (let y = 0; y < h; y++) s += rowSum[cx * h + y] * ty[cy * h + y]
    const mult = (cx > 0 ? 2 : 1) * (cy > 0 ? 2 : 1)
    return (s * mult) / (w * h * COS_SCALE * COS_SCALE * denom)
  }
  return { dc: coef(0, 0), ac: comps.map(([cx, cy]) => coef(cx, cy)) }
}

/**
 * Encode an RGBA picture. Returns null for nonsense input (0 size, wrong
 * buffer length). Deterministic for given pixels and params.
 */
export function encodeAmbientRGBA(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  params: Partial<AmbientParams> = {},
): Uint8Array | null {
  const P = { ...DEFAULT_PARAMS, ...params }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return null
  if (rgba.length !== width * height * 4) return null
  const acL = clampInt(Math.round(P.acL), 2, 9)
  const acC = clampInt(Math.round(P.acC), 2, 9)

  const planes = analysisPlanes(rgba, width, height, P.cropAspect)
  if (!planes) return null
  // The aspect we describe is the (cropped) analysis aspect, quantised.
  const aspectQ = aspectToQ(
    P.cropAspect ?? clampInt(width / height, 0.25, 3.9),
  )
  const aspect = qToAspect(aspectQ)
  const wide = layoutFor(aspect, P.n, P.nc)
  // No point describing more components than the analysis grid has samples (tiny images).
  const layout: Layout = {
    lx: Math.min(wide.lx, planes.w),
    ly: Math.min(wide.ly, planes.h),
    cx: Math.min(wide.cx, planes.w),
    cy: Math.min(wide.cy, planes.h),
  }

  const L = analyse(planes.l3, planes.w, planes.h, layout.lx, layout.ly, 3)
  const Pp = analyse(planes.p2, planes.w, planes.h, layout.cx, layout.cy, 2)
  const Qq = analyse(planes.q, planes.w, planes.h, layout.cx, layout.cy, 1)

  const bw = new BitWriter(totalBytes(layout, acL, acC))
  bw.write(AMBIENT_VERSION, 3)
  bw.write(P.blur ? 1 : 0, 1)
  bw.write(0, 1)
  bw.write(aspectQ, 6)
  bw.write(layout.lx - 1, 4)
  bw.write(layout.ly - 1, 4)
  bw.write(layout.cx - 1, 4)
  bw.write(layout.cy - 1, 4)
  bw.write(acL - 2, 3)
  bw.write(acC - 2, 3)

  const dcL = clampInt(Math.round((L.dc / 255) * ((1 << DC_L_BITS) - 1)), 0, (1 << DC_L_BITS) - 1)
  const dcP = chromaDcCode(Pp.dc)
  const dcQ = chromaDcCode(Qq.dc)
  bw.write(dcL, DC_L_BITS)
  bw.write(dcP, DC_C_BITS)
  bw.write(dcQ, DC_C_BITS)

  const scaleOf = (ac: number[]): number => {
    let m = 0
    for (const v of ac) m = Math.max(m, Math.abs(v))
    return clampInt(Math.ceil(m / SCALE_STEP), 0, 63)
  }
  const sL = scaleOf(L.ac)
  const sP = scaleOf(Pp.ac)
  const sQ = scaleOf(Qq.ac)
  bw.write(sL, 6)
  bw.write(sP, 6)
  bw.write(sQ, 6)

  const writeAc = (ac: number[], s: number, bits: number) => {
    const lv = (1 << (bits - 1)) - 1
    for (const v of ac) {
      const t = s === 0 ? 0 : clampInt(v / (s * SCALE_STEP), -1, 1)
      bw.write(Math.round(t * lv) + lv, bits)
    }
  }
  writeAc(L.ac, sL, acL)
  writeAc(Pp.ac, sP, acC)
  writeAc(Qq.ac, sQ, acC)
  return bw.bytes
}

// ---- decoder ---------------------------------------------------------------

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
 * anything that is not exactly a valid v1 payload. Work is bounded: at most
 * 16x16 components (triangle, <= 135 per channel) over a <= 64x64 render.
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

export function encodeAmbient(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  params: Partial<AmbientParams> = {},
): string | null {
  const bytes = encodeAmbientRGBA(rgba, width, height, params)
  return bytes ? bytesToBase64Url(bytes) : null
}

// ---- browser helpers (DOM) --------------------------------------------------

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
