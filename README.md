# Bingo Card Generator

Make a bingo card from 3×3 to 7×7 with your own text in each square, then share it as a link
other people can tick off as things happen. Mobile-first, no backend, no account — a shared card
travels inside the link itself.

## Running it

```bash
npm install
npm run dev              # dev server on http://localhost:5173
npm run dev -- --host    # reachable from a phone on the same Wi-Fi
npm run build            # type-check (tsc -b) and build to dist/
npm run preview          # serve the built output on http://localhost:4173
npm run lint
npm run check:format     # verify the share format against its golden file
```

`npm run dev` does not serve `api/`, so background uploads fail there and links fall back to the
colour wash. To exercise the upload route locally, use `vercel dev` after `vercel link` and
`vercel env pull`.

Run `build`, `lint` and — after touching anything under `features/share/` — `check:format` before
calling a change done.

## The two views

| URL | What it is |
| --- | --- |
| `/` | the editor — one card, saved to `localStorage` as you type |
| `/#/s/<payload>` | a read-only copy, where each square can be marked off |

The whole card is packed into the hash, so it never reaches the server and the app stays a single
static file. The play view has no editing path at all.

Marks are the viewer's own, kept in their browser and keyed by a fingerprint of the *card* rather
than of the link — the same card can be written as several different links, and all of them should
share one set of ticks. Completed rows, columns and diagonals are detected and highlighted.

### Editing

The grid size can be changed at any time, with text already in the card. Growing keeps every
square. Shrinking carries text from the squares that no longer exist into the free ones, and only
asks first — with an exact count — when there are more filled squares than the new grid has cells.

A square's character cap is what you can *type* at the current size; what a square can *hold* is
the largest of those caps, so growing a 3×3 into a 7×7 never saws off text already written.

**Clear bingo card** empties the card as a whole: title, squares and the background picture.
Leaving someone else's photo behind a blank grid is not a cleared card.

### Export and import

A card can be saved to disk (`Export to file`) and read back (`Import from file`) as plain JSON.
The file carries the full background image and the blur setting too, so importing restores them on
that device. It is also the lossless way to move a real picture between devices.

## Backgrounds

A chosen picture is re-encoded to fit a byte budget and kept in `localStorage` on the device that
chose it — at most 1600px on the long edge, WebP where the browser can encode it and JPEG where it
cannot (Safari), never a multi-megabyte PNG.

A photo cannot ride in a URL, so a link carries the background in two parts:

- **The colour wash**, always. About 40 characters of low-frequency colour coefficients
  (`features/share/ambient/`), painted behind the tiles as a soft colour field. It is not a
  thumbnail — it keeps the broad light, dark and colour layout and nothing finer.
- **The real picture**, when a Blob store is configured. A 22 character id for a copy uploaded to
  Vercel Blob (at most 2560px and 2MB), added as a third segment of the hash.

The wash is the fallback whenever the picture is slow, missing or switched off, so losing the
picture never costs the viewer the card. A viewer's own background always wins over anything in a
link.

The store is **public**: the URL is all anyone needs to see the picture. The id is random and so
the URL is unguessable, but it is not a secret — whoever holds the link holds the picture, for
good. The share dialog says so before anything is uploaded.

With no store configured the feature is simply off and links are exactly what earlier builds
wrote: card plus wash. Local development and forks work untouched.

## Short links (optional, third party)

A typical link is 100–300 characters and cannot honestly go much lower: it carries the whole card,
and that is about as small as text compresses.

The share dialog therefore offers **Use is.gd to shorten my link**. Nothing is sent to
[is.gd](https://is.gd) until that box is ticked; once it is, the choice is remembered and each link
is shortened as the dialog opens, cached per long URL so one card never mints two short links. A
failure falls back to the long link silently. The service can read the card, and the short link
stops working if is.gd does. is.gd refuses `localhost`, so the option is inert on a dev server.

## What talks to the network

The app has no database and no accounts, and the card itself is never sent anywhere. Four calls
exist, all of them optional:

| Call | When |
| --- | --- |
| `POST /api/blob-upload` | asks our own route for an upload token, while the share dialog is open |
| upload to Vercel Blob | sends the re-encoded picture straight to the store |
| load a shared picture | when opening a link that carries an image id |
| is.gd | only after the consent box is ticked |

`api/blob-upload.ts` is the only server code in the project. It hands the browser a short-lived
token and never sees the picture: it pins the content type, a 2MB ceiling, a one-year cache and a
`bg/<22 chars>` path it will issue tokens for and nothing else, with overwrites refused.

## Stack

React 19 · Vite 8 · TypeScript 6 · Tailwind CSS v4 · shadcn/ui (Radix base, zinc, dark only) ·
lucide-react · `@vercel/blob`

Nothing else is pulled in for UI. Where shadcn's own component would have added a dependency —
`sonner` for toasts, `vaul` for Drawer — the toast is hand-rolled and the mobile panels use `Sheet`
instead, and the share-link compressor is written here rather than taken off the shelf.

Figtree is self-hosted through `@fontsource-variable/figtree` and imported once in `main.tsx`, so
the app makes no font request and works offline. Brand art is checked in, not fetched.

The board is the largest square that fits the viewport below the header, and every cell inside it
is square. That is pure CSS — a size container plus `100cqmin` and `aspect-ratio: 1` — so rotating
a phone or dragging a window re-solves it with no resize listener. Padding, corners, badges and
type are all sized in `cqi` of the cell, so there are no per-grid-size scales to keep in step. Only
the type itself is measured, by `useFitText`.

## Deployment

Hosted on Vercel; a push to `main` redeploys. `vercel.json` rewrites everything except `/api/` to
`index.html` so the hash routes resolve.

One environment variable is involved:

| Variable | Effect |
| --- | --- |
| `VITE_BLOB_BASE_URL` | the public Blob store, e.g. `https://<id>.public.blob.vercel-storage.com`. Unset, full-resolution backgrounds are off and links carry only the wash. |

It is a `VITE_` variable, so it is baked in at build time and a change needs a new deploy. The
read-write Blob token lives only in the server environment and must never gain a `VITE_` prefix or
appear in client code.

## Layout

Code is grouped by what it is *about*. The dependency runs `lib <- core <- features <- app`,
and `npm run lint` enforces it — a slice is reached through its `index.ts`, never by a path
into its insides.

```
src/
  main.tsx          entry; index.css holds the theme tokens and the base layer
  app/              App.tsx and the hash route — the only place that picks a screen

  core/             the card as data. No React, no knowledge of any feature.
    types.ts        BingoCard, GridSize, per-size character caps
    card.ts         createEmptyCard, normalizeCard, resizeCard — pure, total, never throws
    storage.ts      the editable card; reads v2, falls back to v1
    lines.ts        rows, columns and both diagonals for any N
    cardFile.ts     export to and import from a .bingo.json file

  features/
    board/          the grid both screens share
      tile.ts       the class-name literals; board.css beside it holds the geometry
      BingoSquare / SharedSquare — deliberate twins, so editor and play cannot drift
      useFitText.ts measures with a Range, not scrollWidth
    editor/         BingoCardEditor, the settings and square sheets, useBingoCard
    play/           SharedCardView, useCardMarks, marks.ts (one store per shared card)
    share/          turning a card into a link and back
      share.ts      version dispatch, old '1' links, the hash tail, the fingerprint
      shareCodec.ts the compact link coder (context mixing + arithmetic coding), payloads 2/3/4
      sharePrior.ts FROZEN text the coder trains on before every encode/decode — part of the format
      ambient/      the ~40 character background wash that rides in a link:
                    format.ts (frozen wire format) / encode / decode / render (DOM only)
      shorten.ts, shareImage.ts, ShareDialog.tsx and their hooks
    background/     the picture on this device — never in the card, never in a link
      limits.ts     what we accept and the budgets to encode into
      canvas.ts     decode, downscale, re-encode; all the browser quirks live here
      prepare.ts    the three ways a picture gets in
      storage.ts    the device's copy, its name and the blur flag

  components/       ui/ is shadcn's; Logo, Toast and ConfirmDialog are ours
  hooks/            useToast, useMediaQuery, useKeyboardInset — no domain knowledge
  lib/              utils (cn), styles (shared class strings), imageDataUrl (validation)
```

A component's companions sit beside it — `ShareDialog.tsx` next to `useShortLink.ts` — unless
they know nothing of the slice, in which case they go up to `hooks/` or `lib/`.

One deliberate exception to the import rule: `shareCodec.ts` reaches for `../../core/types.ts`
with a relative, extension-bearing path, because `scripts/check-share-format.mjs` loads it under
plain Node, which cannot resolve the `@/` alias.

## The link format, and why it is frozen

A link is `#/s/<payload>[.<ambient>[.<imageId>]]`. Tail segments are only ever appended, never
reordered, and a link with no picture stays byte-identical to what earlier builds wrote. The first
character of the payload names how the rest is packed:

| first char | meaning |
| --- | --- |
| `1` | base64url of UTF-8 JSON — every link written before the compact format. **Read forever.** |
| `2` | compact text, packed by the context-mixing coder, model primed with `sharePrior.ts` |
| `3` | compact text, stored as is (when packing would not make it shorter) |
| `4` | compact text, packed by the same coder with no prior (CJK, Arabic, other scripts the prior lacks) |

The encoder writes whichever of 2, 3 and 4 is shortest. A typical full 5×5 card is ~200–320
characters, about 65% shorter than the JSON form, and lossless (fuzzed over >100,000 random cards,
including emoji, CJK and maximum-length squares; payloads are byte-identical in V8 and JavaScriptCore).

**A link, once sent, is out of our hands**, so formats are only ever added, never retired:

- `CARD_VERSION` describes the card as *stored*; the payload version describes the *link*. Never bump
  one in sympathy with the other.
- `sharePrior.ts` is part of the format: the coder is trained on it before every encode and decode, so
  changing one character breaks every payload-`2` link already sent. A better prior must ship as a
  new payload version beside this one. `shareFormat.golden.json` pins its hash and a set of known
  payloads, and `npm run check:format` is what catches a break.
- The ambient wash is a frozen wire format of its own (`ambient/format.ts`), on the same terms.
- Legacy wire 1 means a literal 5×5 inside `share.ts`, not "whatever the default size is", so moving
  `DEFAULT_SIZE` (currently 4×4) can never change how an old link opens.
- The marks fingerprint is taken from what the *old* format would have written for the card
  (`linkFingerprint`), so a card keeps its ticks whichever of its links you open, and a changed
  background never resets anyone's marks.

## Two kinds of reader

`normalizeCard` is **total** — it coerces anything into a valid card and never fails, which is what
you want for data you wrote yourself. `decodeCard` and `readCardFile` are allowed to **fail**,
because a link truncated by a chat app, or the wrong file picked from a folder, must say so rather
than open as a pristine blank card.
