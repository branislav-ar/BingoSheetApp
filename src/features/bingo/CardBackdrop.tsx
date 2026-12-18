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
  /** The viewer's own blur setting; it governs their own picture. */
  blur: boolean
}

/**
 * The chosen image, behind everything. Fixed rather than inside the grid so it
 * does not scroll away on a long card, and scaled up slightly because
 * `filter: blur()` fades the edges of whatever it is applied to.
 *
 * With no image of the viewer's own it falls back to the wash that came in the
 * link: a ~64px picture painted from a few dozen characters of low-frequency
 * colour, shown with the same object-cover and scrim as a photo.
 */
export function CardBackdrop({ image, wash = null, blur }: CardBackdropProps) {
  const src = image ?? wash?.url ?? null
  if (!src) return null

  const blurred = image ? blur : (wash?.blur ?? false)

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <img
        src={src}
        alt=""
        className={cn('size-full object-cover', blurred && 'scale-105 blur-md')}
      />
      {/* Holds the text legible over a light or busy photo. A scrim, not a theme colour. */}
      <div className="absolute inset-0 bg-black/40" />
    </div>
  )
}
