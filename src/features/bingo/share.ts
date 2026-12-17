import { normalizeCard } from './card'
import { isGridSize, squareCount, type BingoCard, type GridSize } from './types'

/**
 * How a card is packed into a link: base64url of JSON. Describes the BYTES.
 * Bump only if that changes — adding a field to the payload is not a change
 * to it.
 */
const PAYLOAD_VERSION = '1'

/** Everything after this in the hash is a packed card. */
const SHARE_PREFIX = '#/s/'

/**
 * The wire shape of the card inside the payload. Held apart from CARD_VERSION
 * on purpose, and never bumped in sympathy with it: a link, once sent, is out
 * of our hands forever, so changing how the card is STORED must not invalidate
 * links already in other people's hands.
 *
 *   1 — no size field; always 5x5. Every link sent before grid sizes existed.
 *   2 — carries `n`, the grid size.
 *
 * A 5x5 card is still written as wire 1, so a 5x5 link is byte-identical to
 * what earlier versions produced. That keeps the marks fingerprint stable:
 * re-sharing an unchanged card does not wipe the ticks of everyone following it.
 */
const WIRE_FIXED_5X5 = 1
const WIRE_SIZED = 2

/**
 * The size wire 1 means. A literal 5, never DEFAULT_SIZE: the default size a
 * new card starts at is a product decision that can change on any given day,
 * while this number was fixed forever the moment the first link was sent.
 * Tying the two together would mean every old link decoding at the wrong size
 * the day somebody changed the default.
 */
const LEGACY_WIRE_SIZE: GridSize = 5

export type ShareRoute = { kind: 'share'; encoded: string }
export type EditRoute = { kind: 'edit' }
export type Route = ShareRoute | EditRoute

/** The whole router. An unrecognised hash falls back to the editor. */
export function parseRoute(hash: string): Route {
  if (!hash.startsWith(SHARE_PREFIX)) return { kind: 'edit' }
  return { kind: 'share', encoded: hash.slice(SHARE_PREFIX.length) }
}

export function encodeCard(card: BingoCard): string {
  const payload =
    card.size === LEGACY_WIRE_SIZE
      ? { v: WIRE_FIXED_5X5, t: card.title, s: card.squares }
      : { v: WIRE_SIZED, t: card.title, s: card.squares, n: card.size }

  return PAYLOAD_VERSION + toBase64Url(new TextEncoder().encode(JSON.stringify(payload)))
}

/** An absolute link to the read-only view of this card. */
export function buildShareUrl(card: BingoCard): string {
  const { origin, pathname, search } = window.location
  return `${origin}${pathname}${search}${SHARE_PREFIX}${encodeCard(card)}`
}

export type DecodeResult =
  | { ok: true; card: BingoCard }
  | { ok: false; reason: 'malformed' | 'unsupported' }

/**
 * Unpack a link. Unlike normalizeCard this is allowed to fail, and has to be:
 * normalizeCard turns anything at all into a valid blank card, so a link
 * truncated by a chat app would open as a pristine empty grid with no hint that
 * anything was lost. Here a bad link says so.
 */
export function decodeCard(encoded: string): DecodeResult {
  if (encoded.slice(0, 1) !== PAYLOAD_VERSION) {
    return { ok: false, reason: encoded.length === 0 ? 'malformed' : 'unsupported' }
  }

  let parsed: unknown
  try {
    // fatal, so bytes that are not valid UTF-8 throw here rather than decoding
    // to a string of replacement characters that might still parse as JSON.
    const json = new TextDecoder('utf-8', { fatal: true }).decode(fromBase64Url(encoded.slice(1)))
    parsed = JSON.parse(json)
  } catch {
    return { ok: false, reason: 'malformed' }
  }

  if (!isRecord(parsed)) return { ok: false, reason: 'malformed' }

  const size = wireSize(parsed)
  if (size === null) return { ok: false, reason: 'unsupported' }

  // A whole card or nothing. A link missing squares is a damaged link.
  if (!Array.isArray(parsed.s) || parsed.s.length !== squareCount(size)) {
    return { ok: false, reason: 'malformed' }
  }

  return { ok: true, card: normalizeCard({ size, title: parsed.t, squares: parsed.s }) }
}

/** The grid size this payload describes, or null if we do not speak its version. */
function wireSize(parsed: Record<string, unknown>): GridSize | null {
  if (parsed.v === WIRE_FIXED_5X5) return LEGACY_WIRE_SIZE
  if (parsed.v === WIRE_SIZED && isGridSize(parsed.n)) return parsed.n
  return null
}

/**
 * A stable id for "this exact card", used to key the viewer's marks.
 *
 * Derived from the link rather than stored inside it, so two different shared
 * cards can never share a mark store, and editing a card and resharing it
 * starts the marks over instead of leaving ticks on squares whose text changed
 * underneath them.
 */
export function cardFingerprint(encoded: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57

  for (let index = 0; index < encoded.length; index++) {
    const char = encoded.charCodeAt(index)
    h1 = Math.imul(h1 ^ char, 2654435761)
    h2 = Math.imul(h2 ^ char, 1597334677)
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)

  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/** UTF-8 bytes in, URL-safe text out. btoa alone throws on anything non-Latin-1. */
function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  // Built one char at a time: String.fromCharCode(...bytes) blows the call
  // stack once a card gets large.
  for (const byte of bytes) binary += String.fromCharCode(byte)

  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array {
  const base64 = text
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(text.length / 4) * 4, '=')

  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
