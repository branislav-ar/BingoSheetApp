import { useCallback, useState } from 'react'
import {
  clearBackground,
  loadBackground,
  loadBackgroundBlur,
  prepareBackground,
  prepareImportedBackground,
  saveBackground,
  saveBackgroundBlur,
  type BackgroundFailure,
} from './background'

export interface UseBackground {
  image: string | null
  blur: boolean
  setBlur: (blur: boolean) => void
  /** Returns null on success, or why it was refused. */
  chooseFile: (file: File) => Promise<BackgroundFailure | null>
  /**
   * Take over an image that came out of an imported card file. Re-checks and, if
   * need be, shrinks it first. On failure the current background is left alone.
   */
  restore: (image: unknown, blur: boolean) => Promise<BackgroundFailure | null>
  remove: () => void
}

/**
 * The full image lives on this device only: a megabyte of picture cannot travel in a
 * URL, and the person you share with should be able to use their own. What does
 * travel is a ~40 character colour wash of it inside a share link (ambient.ts), and
 * the whole image inside an exported card file.
 */
export function useBackground(): UseBackground {
  const [image, setImage] = useState<string | null>(() => loadBackground())
  const [blur, setBlurState] = useState<boolean>(() => loadBackgroundBlur())

  const chooseFile = useCallback(async (file: File): Promise<BackgroundFailure | null> => {
    const prepared = await prepareBackground(file)
    if (!prepared.ok) return prepared.failure

    if (!saveBackground(prepared.dataUrl)) return 'quota'

    setImage(prepared.dataUrl)
    return null
  }, [])

  const restore = useCallback(async (value: unknown, nextBlur: boolean) => {
    const prepared = await prepareImportedBackground(value)
    if (!prepared.ok) return prepared.failure

    // The few bytes first, the megabyte second, so a full store can never leave the new
    // blur flag paired with the old picture (or the reverse after a reload).
    const previousBlur = loadBackgroundBlur()
    saveBackgroundBlur(nextBlur)
    if (!saveBackground(prepared.dataUrl)) {
      saveBackgroundBlur(previousBlur)
      return 'quota'
    }

    setImage(prepared.dataUrl)
    setBlurState(nextBlur)
    return null
  }, [])

  const remove = useCallback(() => {
    clearBackground()
    setImage(null)
  }, [])

  const setBlur = useCallback((next: boolean) => {
    setBlurState(next)
    saveBackgroundBlur(next)
  }, [])

  return { image, blur, setBlur, chooseFile, restore, remove }
}
