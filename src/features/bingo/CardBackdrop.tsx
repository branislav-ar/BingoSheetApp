import { cn } from 'cn'

interface CardBackdropProps {
  image: string | null
  blur: boolean
}

/**
 * The chosen image, behind everything. Fixed rather than inside the grid so it
 * does not scroll away on a long card, and scaled up slightly because
 * `filter: blur()` fades the edges of whatever it is applied to.
 */
export function CardBackdrop({ image, blur }: CardBackdropProps) {
  if (!image) return null

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <img
        src={image}
        alt=""
        className={cn('size-full object-cover', blur && 'scale-105 blur-md')}
      />
      {/* Holds the text legible over a light or busy photo. A scrim, not a theme colour. */}
      <div className="absolute inset-0 bg-black/40" />
    </div>
  )
}
