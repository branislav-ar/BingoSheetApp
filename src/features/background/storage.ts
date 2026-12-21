/**
 * The background picture on THIS device.
 *
 * Kept out of the card entirely: it is a property of the device, not of the
 * card, so it is never part of the stored card or of a share link. Every read
 * and write is wrapped, because localStorage throws in private mode and when
 * the quota is gone, and a background is never worth breaking the editor over.
 */

const IMAGE_KEY = 'bingo:background:v1'
const BLUR_KEY = 'bingo:background:blur:v1'
/** Only so the settings panel can name the picture. Absent for an older or imported one. */
const NAME_KEY = 'bingo:background:name:v1'

/** Long enough for any real filename, short enough that nothing odd gets stored. */
const MAX_NAME_LENGTH = 120

export function loadBackground(): string | null {
  try {
    return localStorage.getItem(IMAGE_KEY)
  } catch {
    return null
  }
}

/**
 * False means the write failed — almost always because the image blew the
 * quota. A failed setItem leaves the previous image in place. The read-back
 * also catches iOS 16.0/16.1, where WebKit cleared storage after a quota error
 * instead of throwing (WebKit bug 245479, fixed in later releases).
 */
export function saveBackground(dataUrl: string): boolean {
  try {
    localStorage.setItem(IMAGE_KEY, dataUrl)
    return localStorage.getItem(IMAGE_KEY) === dataUrl
  } catch {
    return false
  }
}

export function clearBackground(): void {
  try {
    localStorage.removeItem(IMAGE_KEY)
    localStorage.removeItem(NAME_KEY)
  } catch {
    // Nothing to do: the in-memory state is already cleared.
  }
}

export function loadBackgroundName(): string | null {
  try {
    const name = localStorage.getItem(NAME_KEY)
    return name !== null && name.length > 0 ? name : null
  } catch {
    return null
  }
}

/** Null for a picture with no filename to show, such as one out of an imported card. */
export function saveBackgroundName(name: string | null): void {
  try {
    if (name === null) localStorage.removeItem(NAME_KEY)
    else localStorage.setItem(NAME_KEY, name.slice(0, MAX_NAME_LENGTH))
  } catch {
    // A missing name only costs a generic label.
  }
}

export function loadBackgroundBlur(): boolean {
  try {
    return localStorage.getItem(BLUR_KEY) === '1'
  } catch {
    return false
  }
}

export function saveBackgroundBlur(blur: boolean): void {
  try {
    localStorage.setItem(BLUR_KEY, blur ? '1' : '0')
  } catch {
    // A lost preference must not break the upload that just succeeded.
  }
}
