/**
 * The sender's background picture, kept where a share link can reach it.
 *
 * A link carries a ~40 character colour wash of the background (ambient.ts) and, when
 * this is set up, a 22 character id for the real picture in our Vercel Blob store. The
 * wash always travels too: it is what the viewer sees while the picture loads, and what
 * they keep if it never arrives. Losing the picture must never cost them the card.
 *
 * The store is public, so the URL is all anyone needs to see the picture. The id is 132
 * bits of randomness, which makes the URL unguessable but not secret — whoever holds the
 * link holds the picture, for good. The share dialog says so.
 *
 * Not configured (no VITE_BLOB_BASE_URL) means the whole feature is off and links are
 * exactly what they were before: card plus wash.
 */

/** Base64url characters, from 16 random bytes. */
const ID_LENGTH = 22
const ID_PATTERN = /^[A-Za-z0-9_-]{22}$/

/** Pinned to the same prefix in api/blob-upload.ts, which issues tokens for nothing else. */
const PATH_PREFIX = 'bg/'

const UPLOAD_ROUTE = '/api/blob-upload'

/**
 * How long an upload may take before the link stops waiting on it.
 *
 * Nothing here is allowed to hang: an upload that never settles would otherwise leave
 * the share dialog with no link at all, which is far worse than a link carrying only
 * the wash.
 */
const UPLOAD_TIMEOUT_MS = 20_000

/** Remembers which picture on this device is already in the store, so one upload serves every share. */
const CACHE_KEY = 'bingo:background:shared:v1'

const BASE_URL = readBaseUrl()

/**
 * Only ever our own store. A wrong or injected value here would send everyone who opens
 * a link off to someone else's server, so it is matched rather than trusted.
 */
function readBaseUrl(): string | null {
  const raw: unknown = import.meta.env.VITE_BLOB_BASE_URL
  if (typeof raw !== 'string') return null

  const trimmed = raw.trim().replace(/\/+$/, '')
  return /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com$/i.test(trimmed) ? trimmed : null
}

/** False on a build with no store behind it: no uploads, and no ids in links. */
export function shareImagesEnabled(): boolean {
  return BASE_URL !== null
}

export function isShareImageId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value)
}

/** The picture an id names, or null if the id is unusable or this build has no store. */
export function shareImageUrl(id: string | null): string | null {
  if (BASE_URL === null || !isShareImageId(id)) return null
  return `${BASE_URL}/${PATH_PREFIX}${id}`
}

export class ShareImageError extends Error {}

/**
 * Put a picture in the store and return its id.
 *
 * The Blob client is pulled in only here, and only when someone actually shares a card
 * with a background, so the read-only view never downloads an uploader it cannot use.
 */
export async function uploadShareImage(blob: Blob): Promise<string> {
  if (BASE_URL === null) throw new ShareImageError('This site has no picture store set up.')

  const id = randomId()
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), UPLOAD_TIMEOUT_MS)

  try {
    const { upload } = await import('@vercel/blob/client')
    await upload(`${PATH_PREFIX}${id}`, blob, {
      access: 'public',
      contentType: blob.type,
      handleUploadUrl: UPLOAD_ROUTE,
      abortSignal: timeout.signal,
    })
  } catch (error) {
    // Offline, blocked, too slow, or the free tier is spent. The caller falls back to
    // the wash. Said out loud, because a silent failure here is indistinguishable from
    // a store that was never configured, and the two need very different fixes.
    console.warn('[bingo] the background picture could not be uploaded.', error)
    throw new ShareImageError('The picture could not be uploaded.')
  } finally {
    clearTimeout(timer)
  }

  return id
}

/** 16 bytes of base64url. crypto.getRandomValues is in every browser this app supports. */
function randomId(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)

  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)

  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, ID_LENGTH)
}

/**
 * The id already in the store for this picture, if it is the same picture.
 *
 * Keyed by a hash of the stored image rather than kept beside it, so swapping the
 * background can never hand out a link pointing at the old one.
 */
export function loadCachedShareImageId(hash: string): string | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null

    const { h, i } = parsed as { h?: unknown; i?: unknown }
    return h === hash && isShareImageId(i) ? i : null
  } catch {
    return null
  }
}

export function saveCachedShareImageId(hash: string, id: string): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ h: hash, i: id }))
  } catch {
    // A lost note only costs a second upload next time.
  }
}
