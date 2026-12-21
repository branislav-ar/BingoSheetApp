import { useSyncExternalStore } from 'react'

/**
 * Tailwind's `md` breakpoint, as a media query. Kept here so the one place
 * that needs the breakpoint in JavaScript — choosing which edge a Sheet slides
 * in from, and inline-vs-drawer editing — cannot drift from the CSS.
 */
export const MD_QUERY = '(min-width: 48rem)'

/**
 * Inline editing wants a keyboard and a mouse. A touch tablet in portrait is wider than
 * `md` but would put a 13-15px textarea under a finger, and iOS zooms the page for
 * anything under 16px; it gets the bottom sheet like a phone does.
 */
export const INLINE_EDIT_QUERY = `${MD_QUERY} and (hover: hover) and (pointer: fine)`

/**
 * Subscribe to a media query. Same shape as useHashRoute: an external store
 * read through useSyncExternalStore, so React never renders a stale answer.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

/** True from Tailwind's `md` up on a device with a mouse: edit in place, panels at the side. */
export function useIsDesktop(): boolean {
  return useMediaQuery(INLINE_EDIT_QUERY)
}
