/**
 * The play view: somebody else's card, opened from a link.
 *
 * Read-only by construction — there is no editing path here at all. Marks are
 * the viewer's own, kept on their device and keyed by a fingerprint of the
 * card rather than of the link, so a card keeps its ticks whichever of its
 * links you open.
 */

export { SharedCardView } from './SharedCardView'
