/**
 * Turning a card into a link, and reading one back.
 *
 * The format is FROZEN: payload versions are only ever added, never changed or
 * removed, because a link already sent is out of our hands. The hash is
 * `<payload>[.<ambient>[.<imageId>]]` — tail slots are appended, never
 * reordered, and a link with no picture must stay byte-identical to what
 * earlier builds wrote. Run `npm run check:format` after touching any of it.
 *
 * `shareCodec.ts` and `sharePrior.ts` are the coder itself and are not part of
 * this surface: the only things that import them are each other and the format
 * check script.
 */

export { ShareDialog } from './ShareDialog'
export { buildShareUrl, decodeCard, linkFingerprint, parseRoute, type Route } from './share'
export { shareImageUrl } from './shareImage'
export { ambientWash } from './ambient'
