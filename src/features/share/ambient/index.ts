/**
 * The ambient wash — a ~40 character description of a background picture that
 * rides inside a share link and paints as a soft colour field.
 *
 * Three symbols are the whole of what the rest of the app needs. The wire
 * format itself lives in `format.ts` and is frozen: read the header there
 * before touching any of it.
 *
 * Imports inside this folder spell out the `.ts` extension so the codec can be
 * loaded by a plain Node script, which is how the format is pinned without a
 * headless browser. `render.ts` is the only part that needs a DOM.
 */

export { MAX_AMBIENT_CHARS } from './format.ts'
export { ambientFromDataUrl, ambientWash } from './render.ts'

// The codec's own surface: exercised by the format snapshot script and usable
// from a Worker, but not what the UI talks to.
export { decodeAmbient, decodeAmbientBytes, parseAmbientHeader } from './decode.ts'
export { encodeAmbient, encodeAmbientRGBA } from './encode.ts'
export type { AmbientImage, AmbientParams } from './format.ts'
