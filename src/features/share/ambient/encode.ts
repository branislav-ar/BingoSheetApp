/**
 * The ambient encoder: RGBA pixels in, a v1 payload out.
 *
 * No DOM, so it runs in Node and in a Worker. Deterministic for given pixels
 * and params — the analysis grid is an integer box filter and the transform
 * accumulates through integer cos tables, so two engines agree byte for byte.
 */

import {
  AMBIENT_VERSION,
  ANALYSIS_MAX,
  aspectToQ,
  BitWriter,
  bytesToBase64Url,
  chromaDcCode,
  clampInt,
  COS_SCALE,
  cosTable,
  DC_C_BITS,
  DC_L_BITS,
  DEFAULT_PARAMS,
  layoutFor,
  qToAspect,
  SCALE_STEP,
  totalBytes,
  triangle,
  type AmbientParams,
  type Layout,
} from './format.ts'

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

/** The same encode, as the base64url text that goes in a link. */
export function encodeAmbient(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  params: Partial<AmbientParams> = {},
): string | null {
  const bytes = encodeAmbientRGBA(rgba, width, height, params)
  return bytes ? bytesToBase64Url(bytes) : null
}
