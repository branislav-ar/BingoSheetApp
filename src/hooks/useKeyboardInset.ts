import { useEffect, useState } from 'react'

/**
 * Below this, the change is the URL bar collapsing or a rounding wobble, not a
 * keyboard. iOS keyboards are ~250px and Android's ~290px.
 */
const KEYBOARD_MIN = 80

/**
 * How much of the bottom of the window something is covering — in practice, the
 * on-screen keyboard.
 *
 * `position: fixed; bottom: 0` is measured against the LAYOUT viewport, and on iOS
 * the layout viewport does not shrink when the keyboard opens. A bottom sheet
 * therefore stays exactly where it was, underneath the keyboard. Only
 * `visualViewport` knows what is actually on screen, so that is what this reads.
 *
 * Returns 0 when nothing is covering the page, when the sheet is closed, or on a
 * browser without `visualViewport` — in every one of those cases the plain
 * `bottom: 0` behaviour is already right.
 */
export function useKeyboardInset(active: boolean): number {
  const [inset, setInset] = useState(0)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!active || !viewport) return

    let frame = 0

    const update = () => {
      // The keyboard animates open, firing a burst of these; one read a frame.
      if (frame !== 0) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const covered = window.innerHeight - viewport.height - viewport.offsetTop
        setInset(covered > KEYBOARD_MIN ? Math.round(covered) : 0)
      })
    }

    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)

    return () => {
      if (frame !== 0) cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [active])

  // Closed means nothing is lifted, whatever the last reading was.
  return active ? inset : 0
}
