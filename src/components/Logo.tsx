import { cn } from 'cn'
import logoGlow from '@/assets/brand/logo-glow.webp'

interface LogoProps {
  className?: string
}

/**
 * The app mark: a clapperboard over a bingo grid with a sparkle, carrying a soft
 * white halo that reads on the dark theme.
 *
 * Decorative. It always sits next to the words "Bingo Card Generator", so giving it
 * alt text would make a screen reader say the name twice.
 *
 * Imported rather than put in `public/`, so Vite fingerprints it and it can be cached
 * forever. The file is 96px tall — a little over 2x its largest display size — and the
 * glow is part of the artwork, so nothing here may crop or round the image.
 */
export function Logo({ className }: LogoProps) {
  return (
    <img
      src={logoGlow}
      alt=""
      aria-hidden="true"
      width={93}
      height={96}
      // Sized by height; width follows, so the halo keeps its proportions.
      className={cn('h-8 w-auto shrink-0 select-none sm:h-10', className)}
    />
  )
}
