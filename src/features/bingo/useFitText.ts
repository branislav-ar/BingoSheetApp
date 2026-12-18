import { useCallback, useLayoutEffect, useRef } from 'react'

/**
 * The smallest type we will shrink to in order to keep every word whole, in px.
 *
 * Below this a square is no longer readable, so breaking the word becomes the
 * better of two bad options. In practice only one very long word in a 7x7 on a
 * small phone ever gets here.
 */
const MIN_FONT_PX = 6

/** Enough to land within ~1% of the largest size that fits. */
const STEPS = 7

/**
 * Fit with this much room to spare, in px.
 *
 * Not slack — headroom. `scrollWidth` and `clientWidth` are whole numbers, and
 * a word that ends a third of a pixel past the edge still wraps: EXPLOSION came
 * out 60.3px wide in a 60px box, both properties said 60, and the browser
 * quietly wrapped it. Everything here is measured fractionally instead, and
 * erring towards shrinking is what keeps words whole.
 */
const FIT_MARGIN = 0.5

/**
 * Shrink a square's type until its text fits the square.
 *
 * The CSS sizes type as a share of the cell and forbids splitting words at all
 * (`.bingo-tile-ink`), so text either fits on one line, wraps between whole
 * words, or does not fit. This hook handles the last case: it measures the real
 * element and takes the type down until the longest word fits across and every
 * line fits down the square.
 *
 * Measuring rather than estimating is what makes "nothing is ever truncated" a
 * guarantee: the board is a fixed square, so a row cannot grow to rescue text,
 * and the measurement is of the uppercase the tile actually displays rather
 * than of the lowercase that was typed.
 */
export function useFitText(text: string) {
  const boxRef = useRef<HTMLElement | null>(null)
  const inkRef = useRef<HTMLElement | null>(null)
  /** What the last fit was computed for, so a resize to the same size is free. */
  const measured = useRef<string>('')

  const fit = useCallback((force: boolean) => {
    const box = boxRef.current
    const ink = inkRef.current
    if (!box || !ink) return

    const width = box.clientWidth
    const height = box.clientHeight
    // Laid out yet? A hidden or zero-sized box tells us nothing.
    if (width === 0 || height === 0) return

    const key = `${width}x${height}:${text}`
    if (!force && measured.current === key) return
    measured.current = key

    const range = document.createRange()

    /** Both overflows at once: a word too wide to sit on a line, and lines too tall to stack. */
    const overflows = () => {
      range.selectNodeContents(ink)
      const content = range.getBoundingClientRect()
      const limit = box.getBoundingClientRect()
      return content.width > limit.width - FIT_MARGIN || content.height > limit.height - FIT_MARGIN
    }

    const setRatio = (ratio: number) => box.style.setProperty('--fit', String(ratio))
    const allowBreak = (allowed: boolean) => {
      if (allowed) ink.dataset.break = 'true'
      else delete ink.dataset.break
    }

    /** The largest ratio in [floor, 1] that fits, or null if even the floor does not. */
    const largestFitting = (floor: number): number | null => {
      setRatio(floor)
      if (overflows()) return null

      let fits = floor
      let tooBig = 1
      for (let step = 0; step < STEPS; step++) {
        const middle = (fits + tooBig) / 2
        setRatio(middle)
        if (overflows()) tooBig = middle
        else fits = middle
      }
      return fits
    }

    allowBreak(false)
    setRatio(1)

    // The common case: it already fits at the size the CSS asked for, whole
    // words and all, and this costs one measurement.
    if (!overflows()) return

    // How far down the type may go before it stops being readable. Expressed
    // against this square's own CSS size, which varies with the cell.
    const base = parseFloat(getComputedStyle(box).fontSize) || MIN_FONT_PX
    const floor = Math.min(1, MIN_FONT_PX / base)

    const whole = largestFitting(floor)
    if (whole !== null) {
      setRatio(whole)
      return
    }

    // Last resort: a single word too wide for this square at any readable size.
    // Let that one word split — never with a hyphen — and take the largest type
    // that then fits, which is usually a good deal bigger than the floor.
    allowBreak(true)
    setRatio(largestFitting(floor) ?? floor)
  }, [text])

  // Before paint, so the text is never shown at a size it does not fit in.
  useLayoutEffect(() => {
    fit(true)
  }, [fit])

  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box || typeof ResizeObserver === 'undefined') return

    let frame = 0
    const observer = new ResizeObserver(() => {
      // Coalesced into one frame: a window drag fires this for every square.
      if (frame !== 0) return
      frame = requestAnimationFrame(() => {
        frame = 0
        fit(false)
      })
    })

    observer.observe(box)
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [fit])

  /**
   * Figtree is self-hosted but still loads asynchronously, so the first
   * measurement is of the fallback stack. Without this every square would stay
   * sized for the wrong font and the wider ones would overflow once Figtree
   * swapped in.
   */
  useLayoutEffect(() => {
    const fonts = document.fonts as FontFaceSet | undefined
    if (!fonts?.ready) return

    let live = true
    void fonts.ready.then(() => {
      if (live) fit(true)
    })
    return () => {
      live = false
    }
  }, [fit])

  return { boxRef, inkRef }
}
