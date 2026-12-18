/**
 * Optional short links through is.gd, a free third-party service.
 *
 * This is the only place the app talks to a server. It runs only when the user presses
 * "Make a short link", and the full link (which contains the whole card) is sent to
 * the service so it can redirect to it. Nothing else in the app makes a network call.
 */

const ENDPOINT = 'https://is.gd/create.php'
const SHORT_PREFIX = 'https://is.gd/'
const TIMEOUT_MS = 10_000

/** Remembered for the session, so reopening the dialog never mints a second short link. */
const cache = new Map<string, string>()

export class ShortenError extends Error {}

/** Addresses the service cannot reach, so it refuses them: dev servers and home networks. */
function isLocalAddress(longUrl: string): boolean {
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
