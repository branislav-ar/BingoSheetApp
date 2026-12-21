import { useCallback, useEffect, useState } from 'react'

const TOAST_MS = 4500

export interface Toast {
  id: number
  message: string
}

export interface UseToast {
  toast: Toast | null
  showToast: (message: string) => void
  dismissToast: () => void
}

/**
 * One message at a time, which is all this app ever needs.
 *
 * Written by hand rather than reaching for shadcn's `sonner`: that would pull
 * in two npm packages (`sonner`, `next-themes`), and CLAUDE.md rules out new
 * dependencies.
 */
export function useToast(): UseToast {
  const [toast, setToast] = useState<Toast | null>(null)

  const showToast = useCallback((message: string) => {
    // A fresh id restarts the timer even when the same message repeats.
    setToast({ id: Date.now(), message })
  }, [])

  const dismissToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [toast])

  return { toast, showToast, dismissToast }
}
