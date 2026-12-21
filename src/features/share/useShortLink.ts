import { useEffect, useMemo, useState } from 'react'
import { isLocalAddress, peekShortUrl, shortenUrl } from './shorten'

export type ShortLinkState =
  /** No link to shorten yet, or the user has not agreed to use is.gd. */
  | { status: 'off' }
  /** A dev server or a home network address: is.gd cannot reach it, so we never ask. */
  | { status: 'local' }
  | { status: 'working' }
  | { status: 'ready'; url: string }
  /** The service could not be reached. The caller just uses the long link. */
  | { status: 'failed' }

/**
 * Shortens a share link as soon as there is one, once the user has agreed to it.
 *
 * `allowed` is the user's consent: with it false nothing is sent to is.gd at all, not
 * even for a link that was shortened earlier in the session.
 *
 * One attempt per long link: the result is cached for the session in shorten.ts, and a
 * failure is remembered here, so reopening the dialog on an unchanged card neither
 * mints a second short link nor retries a service that is down.
 */
export function useShortLink(fullUrl: string, allowed: boolean): ShortLinkState {
  const active = fullUrl !== '' && allowed
  const local = useMemo(() => active && isLocalAddress(fullUrl), [active, fullUrl])
  const cached = useMemo(
    () => (!active || local ? null : peekShortUrl(fullUrl)),
    [active, fullUrl, local],
  )

  /** Tagged with the link it belongs to, so a result for an older card can never show. */
  const [attempt, setAttempt] = useState<{ from: string; url: string | null } | null>(null)

  const settled = attempt !== null && attempt.from === fullUrl
  const wanted = active && !local && cached === null && !settled

  useEffect(() => {
    if (!wanted) return

    let cancelled = false

    void shortenUrl(fullUrl).then(
      (url) => {
        if (!cancelled) setAttempt({ from: fullUrl, url })
      },
      (error: unknown) => {
        // The user is not told — the long link works — but the is.gd call from
        // the deployed site is still unproven, so leave a trail in the console.
        console.warn('[bingo] is.gd short link failed; using the long link instead.', error)
        if (!cancelled) setAttempt({ from: fullUrl, url: null })
      },
    )

    return () => {
      cancelled = true
    }
  }, [wanted, fullUrl])

  if (!active) return { status: 'off' }
  if (local) return { status: 'local' }
  if (cached !== null) return { status: 'ready', url: cached }
  if (settled) return attempt.url === null ? { status: 'failed' } : { status: 'ready', url: attempt.url }
  return { status: 'working' }
}
