// Guards the share-link format. Run with:  npm run check:format
//
// The compact link coder is a permanent file format: its model is trained on
// src/features/share/sharePrior.ts before every encode and decode, so changing a single
// character of the prior - or any constant in shareCodec.ts - silently breaks every link
// already sent. This fails loudly instead:
//   1. the prior's bytes still hash to the pinned value,
//   2. every pinned card still packs to the exact pinned payload, and unpacks back,
//   3. a seeded fuzz of random cards still round-trips losslessly.
// Needs Node 22.18+ (runs the TypeScript directly; the coder uses erasable syntax only).
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { decodePayload, encodePayload } from '../src/features/share/shareCodec.ts'
import { PRIOR } from '../src/features/share/sharePrior.ts'

const golden = JSON.parse(readFileSync(new URL('../src/features/share/shareFormat.golden.json', import.meta.url), 'utf8'))
let failures = 0
const fail = (message) => {
  failures++
  console.error('FAIL', message)
}

const priorBytes = new TextEncoder().encode(PRIOR)
const sha = createHash('sha256').update(priorBytes).digest('hex')
if (priorBytes.length !== golden.priorBytes) fail(`prior is ${priorBytes.length} bytes, pinned ${golden.priorBytes}`)
if (sha !== golden.priorSha256) fail(`prior sha256 is ${sha}, pinned ${golden.priorSha256}`)

for (const { name, card, payload } of golden.vectors) {
  const encoded = encodePayload(card)
  if (encoded !== payload) fail(`${name}: encodes to a different payload than the pinned one`)
  const decoded = decodePayload(payload)
  if (!decoded.ok || JSON.stringify(decoded.card) !== JSON.stringify(card)) fail(`${name}: pinned payload no longer decodes to its card`)
}

// Seeded, so a failure is reproducible.
let seed = 20260101
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
const pick = (list) => list[Math.floor(random() * list.length)]
const alphabets = [
  'abcdefghijklmnopqrstuvwxyz     ',
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?\'"-',
  'čćšžđČĆŠŽĐ abcdefghij',
  'абвгдежзиклмнопрстуфхцчшщ ',
  '日本語中文한국어',
  '😀🎉🔥👍 ab',
]
// The caps are in UTF-16 code units (that is what string.length and slice() count), and an
// emoji is two of them, so build up to the cap by length, not by character count.
const text = (max) => {
  const alphabet = [...pick(alphabets)]
  const target = Math.floor(random() * (max + 1))
  let out = ''
  for (;;) {
    const next = pick(alphabet)
    if (out.length + next.length > target) return out
    out += next
  }
}
const caps = { 3: 100, 4: 80, 5: 60, 6: 40, 7: 25 }
for (let i = 0; i < 1500; i++) {
  const size = 3 + Math.floor(random() * 5)
  const card = { size, title: text(80), squares: Array.from({ length: size * size }, () => text(caps[size])) }
  const decoded = decodePayload(encodePayload(card))
  if (!decoded.ok || JSON.stringify(decoded.card) !== JSON.stringify(card)) {
    fail(`fuzz card ${i} (size ${size}) did not round-trip`)
    break
  }
}

if (failures > 0) {
  console.error(`\n${failures} failure(s). If you changed sharePrior.ts or shareCodec.ts on purpose, you have broken every payload-2 link already sent: ship the change as a NEW payload version instead.`)
  process.exit(1)
}
console.log(`share format OK: prior pinned, ${golden.vectors.length} golden payloads identical, 1500 random cards round-trip`)
