/**
 * Class strings shared across slices.
 *
 * Both of these are used by more than one feature, so neither belongs inside
 * one. Tailwind v4 scans this file and matches literals only: never build
 * these by interpolation.
 */

/**
 * CLAUDE.md asks for touch targets of at least 44x44px. shadcn's `sm` and
 * `icon` buttons are 32-36px, so anything a thumb has to hit gets this.
 */
export const TOUCH_TARGET = 'size-11'

/**
 * Behind a photo or a link's colour wash, the bare header and status text sit on
 * whatever the picture happens to be - on a bright sky that is 1.2:1, unreadable. The
 * tiles carry their own frosted background; the text around them gets the same
 * treatment, only while a backdrop is showing.
 */
export const BACKDROP_CHIP = 'rounded-xl bg-background/60 backdrop-blur-sm'
