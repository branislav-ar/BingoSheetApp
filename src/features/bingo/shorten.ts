/**
 * Short links through is.gd, a free third-party service.
 *
 * Called straight from the browser — there is no function of ours in the middle. The
 * whole card travels inside the link, text and all, so this only ever runs once the
 * user has ticked the box in the share dialog; that choice is remembered, and from
 * then on the link is shortened as soon as the dialog has one.
 *
 * Results are cached per long URL for the session, so reopening the dialog on an
 * unchanged card never mints a second short link.
 */

const ENDPOINT = 'https://is.gd/create.php'
const SHORT_PREFIX = 'https://is.gd/'
const TIMEOUT_MS = 10_000

/** Whether the user has agreed to send their links to is.gd. Off until they say so. */
const CONSENT_KEY = 'bingo:shorten:consent:v1'

export function loadShortenConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === '1'
  } catch {
    return false
  }
}

export function saveShortenConsent(allowed: boolean): void {
  try {
    localStorage.setItem(CONSENT_KEY, allowed ? '1' : '0')
  } catch {
    // The choice holds for this session either way.
  }
}

/** Remembered for the session, so reopening the dialog never mints a second short link. */
const cache = new Map<string, string>()

export class ShortenError extends Error {}

/** A short link already made for this exact long one, without going near the network. */
export function peekShortUrl(longUrl: string): string | null {
  return cache.get(longUrl) ?? null
}

/** Addresses the service cannot reach, so it refuses them: dev servers and home networks. */
export function isLocalAddress(longUrl: string): boolean {
  try {
    const host = new URL(longUrl).hostname
    return (
      host === 'localhost' ||
      host.endsWith('.local') ||
      /^(127|10)\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === '[::1]'
    )
  } catch {
    return false
  }
}

export async function shortenUrl(longUrl: string): Promise<string> {
  const cached = cache.get(longUrl)
  if (cached) return cached

  if (isLocalAddress(longUrl)) {
    throw new ShortenError('Short links only work from the published site, not from a local address.')
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch(`${ENDPOINT}?format=json&url=${encodeURIComponent(longUrl)}`, {
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    const body: unknown = await response.json()
    const short =
      typeof body === 'object' && body !== null && 'shorturl' in body ? (body as { shorturl: unknown }).shorturl : null

    // Whatever comes back is put in an input and handed to the clipboard, so accept
    // nothing but a plain is.gd link.
    if (typeof short !== 'string' || !/^https:\/\/is\.gd\/[A-Za-z0-9_-]{1,32}$/.test(short) || !short.startsWith(SHORT_PREFIX)) {
      throw new ShortenError('The service did not return a short link.')
    }

    cache.set(longUrl, short)
    return short
  } catch (error) {
    if (error instanceof ShortenError) throw error
    throw new ShortenError('Could not reach the shortening service.')
  } finally {
    window.clearTimeout(timer)
  }
}
