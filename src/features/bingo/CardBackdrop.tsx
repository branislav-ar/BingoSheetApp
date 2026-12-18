import { useState } from 'react'
import { cn } from 'cn'

/** The sender's background wash that travelled in a share link, already decoded to a picture. */
export interface BackdropWash {
  url: string
  /** Whether the sender had "blur background" on. */
  blur: boolean
}

interface CardBackdropProps {
  /** The viewer's own full image, if they chose one on this device. Always wins. */
  image: string | null
  /** The soft wash from the link, used only when the viewer has no image of their own. */
  wash?: BackdropWash | null
  /**
   * The sender's real picture, fetched from the share store. Shown over the wash once
   * it has loaded, so a slow or missing picture degrades to the wash rather than to
   * nothing. Ignored when the viewer has a picture of their own.
   */
  shared?: string | null
  /** The viewer's own blur setting; it governs their own picture. */
  blur: boolean
}

/**
 * The chosen image, behind everything. Fixed rather than inside the grid so it
 * does not scroll away on a long card, and scaled up slightly because
 * `filter: blur()` fades the edges of whatever it is applied to.
 *
 * With no image of the viewer's own it falls back to what came in the link: the
 * sender's picture when there is one, and under it the ~64px wash painted from a few
 * dozen characters of low-frequency colour. Both get the same object-cover and scrim
 * as a photo.
 */
export function CardBackdrop({ image, wash = null, shared = null, blur }: CardBackdropProps) {
  // Tagged with the picture it describes, so a different link in the same tab starts
  // over rather than inheriting the previous card's loaded or failed state.
  const [loaded, setLoaded] = useState<{ url: string; failed: boolean } | null>(null)
  const state = loaded !== null && loaded.url === shared ? loaded : null

  const sharedFailed = state?.failed === true
  const sharedLoaded = state !== null && !state.failed
  const showShared = image === null && shared !== null && !sharedFailed
  const base = image ?? wash?.url ?? null
  if (base === null && !showShared) return null

  const blurred = image ? blur : (wash?.blur ?? false)

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {base ? (
        <img
          src={base}
          alt=""
          className={cn('size-full object-cover', blurred && 'scale-105 blur-md')}
        />
      ) : null}

      {showShared ? (
        <img
          src={shared}
          alt=""
          // Decoded off the main thread: this is the largest thing on the page and
          // nothing waits on it.
          decoding="async"
          onLoad={() => setLoaded({ url: shared, failed: false })}
          onError={() => setLoaded({ url: shared, failed: true })}
          className={cn(
            'absolute inset-0 size-full object-cover transition-opacity duration-500 motion-reduce:transition-none',
            blurred && 'scale-105 blur-md',
            sharedLoaded ? 'opacity-100' : 'opacity-0',
          )}
        />
      ) : null}

      {/* Holds the text legible over a light or busy photo. A scrim, not a theme colour. */}
      <div className="absolute inset-0 bg-black/40" />
    </div>
  )
}
