import { MAX_AMBIENT_CHARS } from './ambient'
import { normalizeCard } from './card'
import { decodePayload, encodePayload } from './shareCodec'
import { isGridSize, squareCount, type BingoCard, type GridSize } from './types'

/**
 * A share link is  <origin>/#/s/<payload>[.<ambient>]  and the FIRST CHARACTER of the
 * payload says how the rest is packed. Once a link has been sent it is out of our hands
 * forever, so a version is never retired - only added.
 *
 *   '1'  base64url(UTF-8 JSON). Written by every build before the compact format. Still
 *        read, byte for byte as before (see decodeLegacy), and still how the marks of a
 *        card are fingerprinted (see linkFingerprint).
 *   '2'  the compact text, packed by the context-mixing coder primed with PRIOR  \
 *   '3'  the compact text, stored as is (when coding would not make it shorter)  } shareCodec.ts
 *   '4'  the compact text, packed by the coder with no prior (CJK, Arabic, ...)  /
 *
 * New links are written as 2, 3 or 4, whichever is shortest. An older build opening one
 * says "made by a newer version of this app" rather than showing a wrong card.
 *
 * The optional `.<ambient>` tail is a ~40 character description of the sender's
 * background (ambient.ts). '.' is not in the base64url alphabet, so it can never be
 * mistaken for payload, and a damaged or oversized tail is dropped without failing the
 * card.
 *
 * A second tail, `.<imageId>`, names the sender's full picture in our Blob store
 * (shareImage.ts). It is written only when there is one, so a card without a picture
 * encodes byte for byte as it always has. The ambient slot is still there when only the
 * picture exists, left empty: `<payload>..<imageId>`.
 *
 * Deliberately a tail rather than a new payload version. A build from before this
 * change sees a tail with a '.' in it, fails its own ambient check and drops the lot,
 * so the card still opens — plainly, without the background. A version 5 would have
 * made those same builds refuse the card outright.
 */
const LEGACY_VERSION = '1'

/** Everything after this in the hash is a packed card. */
const SHARE_PREFIX = '#/s/'

const AMBIENT_SEPARATOR = '.'

/**
 * The legacy wire shape inside a '1' payload. Held apart from CARD_VERSION on purpose,
 * and never bumped in sympathy with it.
 *
 *   1 - no size field; always 5x5. Every link sent before grid sizes existed.
 *   2 - carries `n`, the grid size.
 */
const WIRE_FIXED_5X5 = 1
const WIRE_SIZED = 2

/**
 * The size legacy wire 1 means. A literal 5, never DEFAULT_SIZE: the size a new card
 * starts at is a product decision that can change on any day, while this number was
 * fixed forever the moment the first link was sent.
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

/**
 * The payload for a card, shortest-of-three, plus the sender's background wash and
 * picture id when there are any. Synchronous; costs tens of milliseconds, so call it
 * when a link is wanted, not on every keystroke.
 */
export function encodeCard(
  card: BingoCard,
  ambient: string | null = null,
  imageId: string | null = null,
): string {
  const payload = encodePayload({ size: card.size, title: card.title, squares: card.squares })
  const wash = isValidAmbient(ambient) ? ambient : ''

  // No picture: exactly the one-or-no-tail link every earlier build wrote.
  if (!isValidImageId(imageId)) return wash === '' ? payload : payload + AMBIENT_SEPARATOR + wash

  return payload + AMBIENT_SEPARATOR + wash + AMBIENT_SEPARATOR + imageId
}

/** An absolute link to the read-only view of this card. */
export function buildShareUrl(
  card: BingoCard,
  ambient: string | null = null,
  imageId: string | null = null,
): string {
  const { origin, pathname, search } = window.location
  return `${origin}${pathname}${search}${SHARE_PREFIX}${encodeCard(card, ambient, imageId)}`
}

export type DecodeResult =
  | {
      ok: true
      card: BingoCard
      /** The sender's background wash, still packed, or null. Untrusted: decode it with decodeAmbient. */
      ambient: string | null
      /** The id of the sender's full picture, shape-checked only, or null. */
      imageId: string | null
    }
  | { ok: false; reason: 'malformed' | 'unsupported' }

/**
 * Unpack a link. Unlike normalizeCard this is allowed to fail, and has to be:
 * normalizeCard turns anything at all into a valid blank card, so a link
 * truncated by a chat app would open as a pristine empty grid with no hint that
 * anything was lost. Here a bad link says so.
 */
export function decodeCard(rawEncoded: string): DecodeResult {
  const encoded = tidyPayload(rawEncoded)
  if (encoded.slice(0, 1) === LEGACY_VERSION) return decodeLegacy(encoded)

  // [payload, ambient, imageId]. Either tail may be empty or absent, and anything
  // past the third part is from a future version: ignored, never a reason to fail.
  const parts = encoded.split(AMBIENT_SEPARATOR)

  const result = decodePayload(parts[0] ?? '')
  if (!result.ok) return result

  const wash = parts[1] ?? null
  const image = parts[2] ?? null

  return {
    ok: true,
    card: normalizeCard(result.card),
    ambient: isValidAmbient(wash) ? wash : null,
    imageId: isValidImageId(image) ? image : null,
  }
}

/** The old JSON links, read exactly as every earlier build read them. */
function decodeLegacy(encoded: string): DecodeResult {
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

  const size = legacyWireSize(parsed)
  if (size === null) return { ok: false, reason: 'unsupported' }

  // A whole card or nothing. A link missing squares is a damaged link.
  if (!Array.isArray(parsed.s) || parsed.s.length !== squareCount(size)) {
    return { ok: false, reason: 'malformed' }
  }

  return {
    ok: true,
    card: normalizeCard({ size, title: parsed.t, squares: parsed.s }),
    ambient: null,
    imageId: null,
  }
}

/** The grid size this legacy payload describes, or null if we do not speak its version. */
function legacyWireSize(parsed: Record<string, unknown>): GridSize | null {
  if (parsed.v === WIRE_FIXED_5X5) return LEGACY_WIRE_SIZE
  if (parsed.v === WIRE_SIZED && isGridSize(parsed.n)) return parsed.n
  return null
}

/** What every build before the compact format would have written for this card. */
function encodeLegacy(card: BingoCard): string {
  const payload =
    card.size === LEGACY_WIRE_SIZE
      ? { v: WIRE_FIXED_5X5, t: card.title, s: card.squares }
      : { v: WIRE_SIZED, t: card.title, s: card.squares, n: card.size }

  return LEGACY_VERSION + toBase64Url(new TextEncoder().encode(JSON.stringify(payload)))
}

/**
 * A stable id for "this exact card", used to key the viewer's marks.
 *
 * Not simply a hash of the link, because one card now has many links: the compact
 * coder's output, the old JSON form, and either with or without a background wash. The
 * marks must survive all of that. So a card is fingerprinted by what the OLD format
 * would have written for it - which, for a '1' link, is the link itself, so everyone's
 * existing ticks stay exactly where they are.
 *
 * Still derived from the content rather than stored in it, so two different cards can
 * never share a mark store, and editing a card then resharing it starts the marks
 * over instead of leaving ticks on squares whose text changed underneath them.
 */
export function linkFingerprint(rawEncoded: string, card: BingoCard): string {
  const encoded = tidyPayload(rawEncoded)
  return hashText(encoded.slice(0, 1) === LEGACY_VERSION ? encoded : encodeLegacy(card))
}

/**
 * Undo the damage chat apps and address bars do to a pasted link, none of which can
 * change what a payload means: stray whitespace, a percent-encoded character, and the
 * punctuation a sentence puts after a link ("...see #/s/2abc)."). Anything else is left
 * for the decoder to judge, so a truly damaged link still says so.
 */
function tidyPayload(encoded: string): string {
  let text = encoded.trim()

  if (text.includes('%')) {
    try {
      text = decodeURIComponent(text)
    } catch {
      // Not valid percent-encoding: leave it, the decoder will call it malformed.
    }
  }

  return text.replace(/[^A-Za-z0-9_.-]+$/, '')
}

/** cyrb53-style hash of a string, base 36. Not cryptographic; only needs to spread. */
export function hashText(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57

  for (let index = 0; index < text.length; index++) {
    const char = text.charCodeAt(index)
    h1 = Math.imul(h1 ^ char, 2654435761)
    h2 = Math.imul(h2 ^ char, 1597334677)
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)

  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/** Cheap shape check; the real validation is decodeAmbient, which never throws. */
function isValidAmbient(text: string | null): text is string {
  return text !== null && text.length > 0 && text.length <= MAX_AMBIENT_CHARS && /^[A-Za-z0-9_-]+$/.test(text)
}

/**
 * Shape only. Kept here rather than imported from shareImage.ts so the link format
 * owns its own grammar: what a link may contain cannot start depending on whether a
 * particular build has a picture store configured.
 */
function isValidImageId(text: string | null): text is string {
  return text !== null && /^[A-Za-z0-9_-]{22}$/.test(text)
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
