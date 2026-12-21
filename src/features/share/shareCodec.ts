/**
 * Reference implementation of the bespoke share-link coder (stage 2).
 * Pure TypeScript, zero dependencies, SYNCHRONOUS (no CompressionStream), erasable syntax only.
 *
 * Payload = <version char> + base64url(body), placed after '#/s/'.
 *   '1'  legacy: base64url(UTF-8 JSON) - NOT handled here, see share.ts (unchanged forever)
 *   '2'  CM coder, model PRIMED with PRIOR (prior generation 1)          <- normal case
 *   '3'  UTF-8 text stored as is                                          <- fallback when the coder would expand
 *   '4'  CM coder, model NOT primed (empty model)                         <- CJK/Arabic/other scripts the prior does not know
 *
 * Text layout (identical to the stage-1 layout, so '3' links are interchangeable between stage 1 and stage 2):
 *   <n><title> LF <square 0> LF ... <square n*n-1> LF        n = ASCII digit 3..7
 *
 * Coder: a small context-mixing byte model + 32-bit binary arithmetic coder. Everything in the model is int32
 * arithmetic (|0, >>, >>>, Math.imul, typed arrays). No Math.log/exp/pow, no float in predict/update.
 * (RT and the coder's flush use ordinary division of small integers by powers of two or by odd numbers whose quotient is
 * never near an integer; see RT below. They are exact.)
 *
 * Model: 8 contexts = order-0 (direct), order 1,2,3,4,6 (hashed), current word, previous-word+current-word.
 * Each context owns a table of 2^19 slots {prob int16 (offset 32768), count uint8}. Prediction per context = stretch(p) (0 when
 * the slot was never seen). The mixer is ONE layer of 9 int32 weights (8 inputs + bias); the weight SET is chosen by how many
 * of the 7 hashed contexts have been seen before. A tiny prior text is run through the model (training only) before coding.
 *
 * Integrity: 8 check bits (coded at p=1/2) follow the text.
 * Decoder safety: bounded by MAX_BYTES decoded bytes and by "no more than 4 virtual bytes read past the end of input",
 * early-out on a bad size digit, and at the end the input must be in canonical form (exact length and exact flush bytes),
 * which rejects every truncation and almost every corruption before the text layer even looks at it.
 */

import { PRIOR } from './sharePrior.ts'
// Relative, not the `@/` alias, and with the extension spelled out: this module
// is imported by `scripts/check-share-format.mjs` under plain Node, which knows
// nothing of Vite's aliases. An `@/` import here breaks `npm run check:format`.
import { MAX_SQUARE_LENGTH as MAX_SQUARE, MAX_TITLE_LENGTH as MAX_TITLE, type GridSize } from '../../core/types.ts'

export interface WireCard { size: GridSize; title: string; squares: string[] }
export type Decoded = { ok: true; card: WireCard } | { ok: false; reason: 'malformed' | 'unsupported' }

export const V_PRIMED = '2'
export const V_STORED = '3'
export const V_PLAIN = '4'

/** Largest legal text: 7x7 squares of 100 BMP 3-byte chars + 80-char title is ~15 KB. */
export const MAX_BYTES = 16 * 1024
export const MAX_PAYLOAD_CHARS = 32 * 1024

// ------------------------------------------------------------------ integer tables

const SQT = [1, 2, 3, 6, 10, 16, 27, 45, 73, 120, 194, 310, 488, 747, 1101, 1546, 2047, 2549, 2994, 3348, 3607, 3785, 3901, 3975, 4022, 4050, 4068, 4079, 4085, 4089, 4092, 4093, 4094]

/** logistic function, 12-bit: d in (-2047..2047) -> 0..4095 (piecewise-linear interpolation of SQT) */
function squash(d: number): number {
  if (d > 2047) return 4095
  if (d < -2047) return 0
  const w = d & 127
  const i = (d >> 7) + 16
  return (SQT[i] * (128 - w) + SQT[i + 1] * w + 64) >> 7
}

/** inverse of squash, 4096 entries */
const STRETCH = new Int16Array(4096)
{
  let pi = 0
  for (let x = -2047; x <= 2047; x++) {
    const v = squash(x)
    for (let i = pi; i <= v; i++) STRETCH[i] = x
    pi = v + 1
  }
  for (let i = pi; i < 4096; i++) STRETCH[i] = 2047
}

/** adaptation rate by hit count n: 2048/(2n+3) = 1024/(n+1.5), truncated. The quotient of 2048 by an odd number > 1 is
 * never within 1/ (2n+3) of an integer, so float division + truncation equals exact integer floor on every engine. */
const LIMIT = 40
const RT = new Int32Array(256)
for (let n = 0; n < 256; n++) RT[n] = (2048 / (2 * n + 3)) | 0

// ------------------------------------------------------------------ model

const TB = 19 // log2 slots per context table
const SHIFT = 32 - TB
const NC = 8 // contexts (index 0 = order 0)
const NI = NC + 1 // mixer inputs incl. bias
const LR = 12 // mixer learning rate
const W0 = 16384 // initial weight, 0.25 in 16.16

export class Model {
  private readonly p = new Int16Array(NC << TB) // prob - 32768
  private readonly n = new Uint8Array(NC << TB) // hit count
  private readonly w = new Int32Array(NC * NI).fill(W0) // NC weight sets (selected by #seen contexts 0..NC-1)
  private readonly x = new Int32Array(NI)
  private readonly slot = new Int32Array(NC)
  private readonly hash = new Int32Array(NC)
  private c0 = 1 // partial byte with leading 1
  private bits = 0
  private c4 = 0 // last 4 bytes
  private c8 = 0 // the 4 bytes before those
  private word = 0 // hash of current word (case-folded), 0 outside a word
  private prev = 0 // hash of previous word
  private wb = 0
  private pm = 2048

  constructor() {
    this.byteContexts()
  }

  /** 12-bit probability (1..4095) that the next bit is 1 */
  predict(): number {
    const { p, n, x, slot, hash, c0 } = this
    let seen = 0
    for (let i = 0; i < NC; i++) {
      const j = i === 0 ? c0 : ((i << TB) + (Math.imul((hash[i] + c0) | 0, 0x9e3779b1) >>> SHIFT))
      slot[i] = j
      const cnt = n[j]
      if (cnt === 0) x[i] = 0
      else { x[i] = STRETCH[(32768 + p[j]) >> 4]; if (i > 0) seen++ }
    }
    x[NC] = 256
    const wb = (this.wb = seen * NI)
    const w = this.w
    let dot = 0
    for (let i = 0; i < NI; i++) dot += (x[i] * w[wb + i]) >> 8
    let st = dot >> 8
    if (st > 2047) st = 2047
    else if (st < -2047) st = -2047
    const pr = squash(st)
    this.pm = pr
    return pr < 1 ? 1 : pr > 4095 ? 4095 : pr
  }

  update(y: number): void {
    const { p, n, x, slot, w, wb } = this
    const err = ((y << 12) - this.pm) * LR
    for (let i = 0; i < NI; i++) {
      let v = w[wb + i] + ((x[i] * err + 0x8000) >> 16)
      if (v > 524287) v = 524287
      else if (v < -524287) v = -524287
      w[wb + i] = v
    }
    for (let i = 0; i < NC; i++) {
      const j = slot[i]
      const cnt = n[j]
      const pv = 32768 + p[j]
      let np = pv + ((((y << 16) - pv) * RT[cnt]) >> 10)
      if (np > 65535) np = 65535
      else if (np < 0) np = 0
      p[j] = np - 32768
      if (cnt < LIMIT) n[j] = cnt + 1
    }
    this.c0 = (this.c0 << 1) | y
    if (++this.bits === 8) {
      const ch = this.c0 & 255
      this.c8 = ((this.c8 << 8) | (this.c4 >>> 24)) >>> 0
      this.c4 = ((this.c4 << 8) | ch) >>> 0
      this.c0 = 1
      this.bits = 0
      // word = letters/digits/apostrophe/any byte >= 0x80 (so every non-ASCII script counts as "letters"), ASCII case-folded
      if (ch >= 0x80 || (ch >= 0x30 && ch <= 0x39) || (ch >= 0x41 && ch <= 0x5a) || (ch >= 0x61 && ch <= 0x7a) || ch === 0x27) {
        const f = ch >= 0x41 && ch <= 0x5a ? ch + 32 : ch
        this.word = (Math.imul(this.word + f + 1, 0x2f0b4a27) ^ (this.word >>> 15)) | 0
      } else if (this.word !== 0) {
        this.prev = this.word
        this.word = 0
      }
      if (ch === 10) this.prev = 0
      this.byteContexts()
    }
  }

  /** Deep copy (test/benchmark helper: prime once, clone per card). */
  clone(): Model {
    const m = new Model()
    m.p.set(this.p); m.n.set(this.n); m.w.set(this.w); m.x.set(this.x); m.slot.set(this.slot); m.hash.set(this.hash)
    m.c0 = this.c0; m.bits = this.bits; m.c4 = this.c4; m.c8 = this.c8; m.word = this.word; m.prev = this.prev; m.wb = this.wb; m.pm = this.pm
    return m
  }

  private byteContexts(): void {
    const { hash, c4, c8 } = this
    const o6 = (Math.imul(c4, 0x2f0b4a27) + (c8 & 0xffff)) | 0
    const h = [0, c4 & 0xff, c4 & 0xffff, c4 & 0xffffff, c4, o6, this.word, (Math.imul(this.word, 0x3d4d51cb) + this.prev) | 0]
    for (let i = 1; i < NC; i++) hash[i] = Math.imul(h[i] + i * 0x1234567, 0x9e3779b1) ^ (i << 24)
  }

  /** run bytes through the model without coding (priming) */
  train(bytes: Uint8Array): void {
    for (let k = 0; k < bytes.length; k++) {
      const b = bytes[k]
      for (let i = 7; i >= 0; i--) { this.predict(); this.update((b >> i) & 1) }
    }
  }
}

/** 8-bit check over the decoded bytes (FNV-1a folded). Coded at p=1/2 after the last LF, so truncation/corruption is caught 255 times in 256 beyond the structural checks. */
function checkByte(b: Uint8Array, len: number): number {
  let h = 0x811c9dc5 | 0
  for (let i = 0; i < len; i++) h = Math.imul(h ^ b[i], 16777619)
  return (h ^ (h >>> 8) ^ (h >>> 16) ^ (h >>> 24)) & 255
}

// ------------------------------------------------------------------ arithmetic coder (carryless, 32-bit, 12-bit probabilities)

/** Minimal flush: the shortest byte string that, followed by zeros, lies in [x1, x2]. Same function used by encoder and decoder check. */
function flushBytes(x1: number, x2: number): number[] {
  for (let k = 0; k <= 4; k++) {
    const unit = 2 ** (32 - 8 * k) // exact power of two
    const v = Math.ceil(x1 / unit) * unit // exact: x1 < 2^32 and unit a power of two
    if (v <= x2) {
      const out: number[] = []
      for (let i = 0; i < k; i++) out.push(Math.floor(v / 2 ** (24 - 8 * i)) & 255)
      return out
    }
  }
  return [] // unreachable: k = 4 always fits
}

/** A fresh model, trained on `prior` if given. */
export function primedModel(prior: Uint8Array | null): Model {
  const m = new Model()
  if (prior) m.train(prior)
  return m
}

/** `base` is consumed (mutated): pass a fresh/primed model or a clone. */
export function cmEncode(bytes: Uint8Array, base: Model): Uint8Array {
  const m = base
  const out: number[] = []
  let x1 = 0
  let x2 = 0xffffffff
  for (let k = 0; k < bytes.length; k++) {
    for (let i = 7; i >= 0; i--) {
      const y = (bytes[k] >> i) & 1
      const pr = m.predict()
      const xmid = (x1 + (((x2 - x1) >>> 12) * pr)) >>> 0
      if (y) x2 = xmid
      else x1 = (xmid + 1) >>> 0
      m.update(y)
      while (((x1 ^ x2) & 0xff000000) === 0) {
        out.push(x2 >>> 24)
        x1 = (x1 << 8) >>> 0
        x2 = ((x2 << 8) | 255) >>> 0
      }
    }
  }
  // 8 check bits at p = 1/2 (not modelled, no update)
  const chk = checkByte(bytes, bytes.length)
  for (let i = 7; i >= 0; i--) {
    const y = (chk >> i) & 1
    const xmid = (x1 + (((x2 - x1) >>> 12) * 2048)) >>> 0
    if (y) x2 = xmid
    else x1 = (xmid + 1) >>> 0
    while (((x1 ^ x2) & 0xff000000) === 0) {
      out.push(x2 >>> 24)
      x1 = (x1 << 8) >>> 0
      x2 = ((x2 << 8) | 255) >>> 0
    }
  }
  for (const b of flushBytes(x1, x2)) out.push(b)
  return Uint8Array.from(out)
}

/**
 * Decode one text (ends after the (1 + n*n)-th LF). Returns null on anything wrong: bad size digit, output over the cap,
 * reading more than 4 virtual bytes past the end (truncated), or a non-canonical tail. Never loops more than MAX_BYTES*8 bits.
 */
export function cmDecode(body: Uint8Array, base: Model): Uint8Array | null {
  const m = base
  let pos = 0
  let over = 0
  const next = (): number => (pos < body.length ? body[pos++] : (over++, 0))
  let x1 = 0
  let x2 = 0xffffffff
  let x = 0
  for (let i = 0; i < 4; i++) x = ((x << 8) | next()) >>> 0
  const out = new Uint8Array(MAX_BYTES)
  let len = 0
  let need = 0
  for (;;) {
    let c = 1
    for (let i = 0; i < 8; i++) {
      const pr = m.predict()
      const xmid = (x1 + (((x2 - x1) >>> 12) * pr)) >>> 0
      let y: number
      if (x <= xmid) { y = 1; x2 = xmid } else { y = 0; x1 = (xmid + 1) >>> 0 }
      m.update(y)
      c = (c << 1) | y
      while (((x1 ^ x2) & 0xff000000) === 0) {
        x1 = (x1 << 8) >>> 0
        x2 = ((x2 << 8) | 255) >>> 0
        x = ((x << 8) | next()) >>> 0
      }
    }
    const b = c & 255
    out[len++] = b
    if (over > 4) return null // truncated
    if (len === 1) {
      const n = b - 48
      if (n < 3 || n > 7) return null
      need = 1 + n * n
    } else if (b === 10 && --need === 0) break
    if (len >= MAX_BYTES) return null
  }
  // 8 check bits (p = 1/2)
  let chk = 0
  for (let i = 0; i < 8; i++) {
    const xmid = (x1 + (((x2 - x1) >>> 12) * 2048)) >>> 0
    let y: number
    if (x <= xmid) { y = 1; x2 = xmid } else { y = 0; x1 = (xmid + 1) >>> 0 }
    chk = (chk << 1) | y
    while (((x1 ^ x2) & 0xff000000) === 0) {
      x1 = (x1 << 8) >>> 0
      x2 = ((x2 << 8) | 255) >>> 0
      x = ((x << 8) | next()) >>> 0
    }
  }
  if (over > 4 || chk !== checkByte(out, len)) return null
  // canonical tail: virtual reads = S + 4 where S = bytes the encoder had shifted out; the encoder then wrote the minimal flush.
  const s = pos + over - 4
  const fl = flushBytes(x1, x2)
  if (body.length !== s + fl.length) return null
  for (let i = 0; i < fl.length; i++) if (body[s + i] !== fl[i]) return null
  return out.slice(0, len)
}

// ------------------------------------------------------------------ text layer, base64url (same as stage 1)

export function cardToText(card: WireCard): string {
  const lf = (s: string) => s.replace(/\n/g, ' ')
  let out = String(card.size) + lf(card.title) + '\n'
  for (const sq of card.squares) out += lf(sq) + '\n'
  return out
}

export function textToCard(text: string): Decoded {
  const size = text.charCodeAt(0) - 48
  if (!(size >= 3 && size <= 7) || text.length < 2) return { ok: false, reason: 'malformed' }
  const fields = text.slice(1).split('\n')
  if (fields.pop() !== '') return { ok: false, reason: 'malformed' }
  if (fields.length !== 1 + size * size) return { ok: false, reason: 'malformed' }
  const [title, ...squares] = fields
  return { ok: true, card: { size: size as GridSize, title, squares } }
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=')
  const binary = atob(base64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

// ------------------------------------------------------------------ public API

let priorBytes: Uint8Array | null = null
const getPrior = (): Uint8Array => (priorBytes ??= new TextEncoder().encode(PRIOR))

/** Payload (no '#/s/') for a card: the shortest of primed CM, unprimed CM and stored. Synchronous. Never throws for a normalised card. */
export function encodePayload(card: WireCard): string {
  const raw = new TextEncoder().encode(cardToText(card)) // lone surrogates become U+FFFD (same as stage 1)
  let best = V_STORED + toBase64Url(raw)
  for (const [v, prior] of [[V_PRIMED, getPrior()], [V_PLAIN, null]] as const) {
    const cand = v + toBase64Url(cmEncode(raw, primedModel(prior)))
    if (cand.length < best.length) best = cand
  }
  return best
}

export function decodePayload(encoded: string): Decoded {
  if (encoded.length === 0 || encoded.length > MAX_PAYLOAD_CHARS) return { ok: false, reason: 'malformed' }
  const version = encoded[0]
  if (version !== V_PRIMED && version !== V_STORED && version !== V_PLAIN) return { ok: false, reason: 'unsupported' }
  const body = fromBase64Url(encoded.slice(1))
  if (body === null) return { ok: false, reason: 'malformed' }
  const bytes = version === V_STORED ? body : cmDecode(body, primedModel(version === V_PRIMED ? getPrior() : null))
  if (bytes === null) return { ok: false, reason: 'malformed' }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  const result = textToCard(text)
  if (!result.ok) return result
  if (result.card.title.length > MAX_TITLE || result.card.squares.some((s) => s.length > MAX_SQUARE)) return { ok: false, reason: 'malformed' }
  return result
}
