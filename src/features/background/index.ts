/**
 * The background picture: choosing one, fitting it to a budget, keeping it on
 * this device, and painting it behind the board.
 *
 * The picture never joins the card. It is not in the stored card and not in a
 * share link — a link carries only the colour wash (`features/share/ambient`)
 * and, when a Blob store is configured, an id for the uploaded copy.
 */

export { BackgroundPicker } from './BackgroundPicker'
export { CardBackdrop } from './CardBackdrop'
export { useBackground, type UseBackground } from './useBackground'

export { prepareShareImage } from './prepare'
export { type BackgroundFailure } from './limits'
