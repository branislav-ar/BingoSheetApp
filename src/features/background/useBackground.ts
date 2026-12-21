import { useCallback, useState } from 'react'
import { prepareBackground, prepareImportedBackground } from './prepare'
import {
  clearBackground,
  loadBackground,
  loadBackgroundBlur,
  loadBackgroundName,
  saveBackground,
  saveBackgroundBlur,
  saveBackgroundName,
} from './storage'
import type { BackgroundFailure } from './limits'

export interface UseBackground {
  image: string | null
  /**
   * The picture as it arrived, before it was shrunk to fit storage — the chosen file,
   * or the data URL out of an imported card. Memory only: after a reload `image` is
   * all that is left, and the share upload falls back to it.
   */
  original: File | string | null
  /** The file it came from, for the settings panel to show. Null when that is not known. */
  name: string | null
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
 * The picture kept on this device, shrunk to fit a localStorage quota that is about
 * 5MB on iOS Safari. Three things travel from it: a ~40 character colour wash inside
 * every share link (ambient.ts), a 2560px copy in the share store when one is set up
 * (shareImage.ts), and the stored image itself inside an exported card file.
 */
export function useBackground(): UseBackground {
  const [image, setImage] = useState<string | null>(() => loadBackground())
  const [original, setOriginal] = useState<File | string | null>(null)
  const [name, setName] = useState<string | null>(() => loadBackgroundName())
  const [blur, setBlurState] = useState<boolean>(() => loadBackgroundBlur())

  const chooseFile = useCallback(async (file: File): Promise<BackgroundFailure | null> => {
    const prepared = await prepareBackground(file)
    if (!prepared.ok) return prepared.failure

    if (!saveBackground(prepared.dataUrl)) return 'quota'

    saveBackgroundName(file.name)
    setImage(prepared.dataUrl)
    setOriginal(file)
    setName(file.name)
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

    // A card file carries the picture but not what it was called.
    saveBackgroundName(null)
    setImage(prepared.dataUrl)
    // The file's own copy, which may be larger than what fits in storage.
    setOriginal(typeof value === 'string' ? value : null)
    setName(null)
    setBlurState(nextBlur)
    return null
  }, [])

  const remove = useCallback(() => {
    clearBackground()
    setImage(null)
    setOriginal(null)
    setName(null)
  }, [])

  const setBlur = useCallback((next: boolean) => {
    setBlurState(next)
    saveBackgroundBlur(next)
  }, [])

  return { image, original, name, blur, setBlur, chooseFile, restore, remove }
}
