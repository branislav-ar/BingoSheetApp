import { useEffect, useMemo, useState } from 'react'
import { prepareShareImage } from '@/features/background'
import { hashText } from './share'
import {
  loadCachedShareImageId,
  saveCachedShareImageId,
  shareImagesEnabled,
  uploadShareImage,
} from './shareImage'

export type ShareImageState =
  /** Nothing to send, or this build has no store: the link carries the wash alone. */
  | { status: 'off' }
  | { status: 'working' }
  | { status: 'ready'; id: string }
  | { status: 'failed' }

/**
 * Makes sure this device's background is in the share store, and says where it got to.
 *
 * Runs only while the share dialog is open, so opening the app never uploads anything:
 * the picture goes out when the user moves to share the card, not when they pick it.
 * One picture is uploaded once — the id is remembered against a hash of the image, so
 * reopening the dialog, or sharing the same card twice, costs nothing. A failure is
 * remembered for the same picture too, rather than retried on every reopen.
 *
 * `original` is the file as chosen, when this device still has it; after a reload only
 * the stored copy remains, which is smaller but still more than a phone can show.
 */
export function useShareImage(
  active: boolean,
  image: string | null,
  original: File | string | null,
): ShareImageState {
  const enabled = active && image !== null && shareImagesEnabled()

  // Hashing a megabyte of data URL is not free, and neither is touching localStorage:
  // both are pinned to the picture rather than redone on every render of the dialog.
  const hash = useMemo(() => (enabled && image !== null ? hashText(image) : null), [enabled, image])
  const cached = useMemo(() => (hash === null ? null : loadCachedShareImageId(hash)), [hash])

  /** Only the trip to the network needs to be held in state. Keyed, so a stale one cannot show. */
  const [attempt, setAttempt] = useState<{ hash: string; id: string | null } | null>(null)

  const settled = attempt !== null && hash !== null && attempt.hash === hash
  const wanted = hash !== null && cached === null && !settled

  useEffect(() => {
    if (!wanted || hash === null || image === null) return

    let cancelled = false

    void (async () => {
      try {
        const prepared = await prepareShareImage(original ?? image)
        if (cancelled) return
        if (!prepared.ok) {
          setAttempt({ hash, id: null })
          return
        }

        const id = await uploadShareImage(prepared.blob)
        if (cancelled) return

        saveCachedShareImageId(hash, id)
        setAttempt({ hash, id })
      } catch {
        if (!cancelled) setAttempt({ hash, id: null })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [wanted, hash, image, original])

  if (hash === null) return { status: 'off' }
  if (cached !== null) return { status: 'ready', id: cached }
  if (settled) return attempt.id === null ? { status: 'failed' } : { status: 'ready', id: attempt.id }
  return { status: 'working' }
}
