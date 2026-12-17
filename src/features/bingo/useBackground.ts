import { useCallback, useState } from 'react'
import {
  clearBackground,
  loadBackground,
  loadBackgroundBlur,
  prepareBackground,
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
  remove: () => void
}

/**
 * The background lives on this device only — it is never encoded into a share
 * link, because a megabyte of image cannot travel in a URL and because the
 * person you share with should be able to use their own.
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

  const remove = useCallback(() => {
    clearBackground()
    setImage(null)
  }, [])

  const setBlur = useCallback((next: boolean) => {
    setBlurState(next)
    saveBackgroundBlur(next)
  }, [])

  return { image, blur, setBlur, chooseFile, remove }
}
