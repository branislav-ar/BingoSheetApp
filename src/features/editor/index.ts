/**
 * The editor: the one card this device owns.
 *
 * Owns the only code that reads or writes the stored card, which is why
 * opening someone else's link cannot touch your own — `App` mounts this or
 * the play view, never both.
 */

export { BingoCardEditor } from './BingoCardEditor'
