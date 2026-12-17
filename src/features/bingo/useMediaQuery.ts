import { useSyncExternalStore } from 'react'

/**
 * Tailwind's `md` breakpoint, as a media query. Kept here so the one place
 * that needs the breakpoint in JavaScript — choosing which edge a Sheet slides
 * in from, and inline-vs-drawer editing — cannot drift from the CSS.
 */
export const MD_QUERY = '(min-width: 48rem)'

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

/** True from Tailwind's `md` up — i.e. "not a phone". */
export function useIsDesktop(): boolean {
  return useMediaQuery(MD_QUERY)
}
