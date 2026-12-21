import { useMemo, useSyncExternalStore } from 'react'
import { parseRoute, type Route } from '@/features/share'

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function readHash(): string {
  return window.location.hash
}

/**
 * The entire router. The card rides in the hash rather than the path so the
 * whole app stays a single static file with no server rewrites, and so the
 * card's contents are never sent to the server that serves it.
 */
export function useHashRoute(): Route {
  const hash = useSyncExternalStore(subscribe, readHash)
  return useMemo(() => parseRoute(hash), [hash])
}
