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
npm run lint
```

## The two views

| URL | What it is |
| --- | --- |
| `/` | the editor — one card, saved to `localStorage` as you type |
| `/#/s/<payload>` | a read-only copy, where each square can be marked off |

The whole card is packed into the hash, so it never reaches the server and the app stays a single
static file. The play view has no editing path at all. Marks are the viewer's own, kept in their
browser and keyed by a fingerprint of the card (not of the link, which can be written several ways),
so two shared cards never share a mark store. Completed rows, columns and diagonals are detected and
highlighted.

A card can also be saved to disk (`Export to file`) and read back (`Import from file`) as plain
JSON; the file carries the full background image and the blur setting too, and importing restores
them on that device.

### Short links (optional, third party)

A typical link is 100–300 characters and cannot honestly go much lower: it carries the whole card,
and that is about as small as text compresses. The share dialog therefore has a **Make a short
link** button that sends the link to [is.gd](https://is.gd) and shows the ~20 character result
(`shorten.ts`). It is the only network call the app makes, runs only when pressed, and the service
can read the card. The short link stops working if is.gd does. is.gd refuses `localhost`, so the
button only works from the deployed site.

### The background and where it travels

The full image lives in `localStorage` on the device that chose it (re-encoded to fit a byte budget,
WebP where the browser can encode it, JPEG where it cannot — Safari — never a multi-megabyte PNG).
A photo cannot ride in a URL, so a share link carries only a ~40 character **ambient wash**
(`features/share/ambient/`): a handful of low-frequency colour coefficients, painted behind the tiles as a soft
colour field. A viewer's own background always wins over the wash in a link. The exported file is
the way to move the real picture between devices.

The grid size can be changed at any time, with text already in the card. Growing keeps every
square. Shrinking carries text from the squares that no longer exist into the free ones, and only
asks first — with an exact count — when there are more filled squares than the new grid has cells.
A square's character cap is what you can *type* at the current size; what a square can *hold* is
the largest of those caps, so growing a 3×3 into a 7×7 never saws off text already written.

## Stack

React 19 · Vite 8 · TypeScript 6 · Tailwind CSS v4 · shadcn/ui (Radix base, zinc, dark only) · lucide-react

No other runtime dependencies. Where shadcn's own component would have added one — `sonner` for
toasts, `vaul` for Drawer — the toast is hand-rolled and the mobile panels use `Sheet` instead.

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
      share.ts      version dispatch, old '1' links, the ambient tail, the fingerprint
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

### The link format, and why it is frozen

A link is `#/s/<payload>[.<ambient>]`, and the first character of the payload names how the rest is
packed:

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
  payloads.
- Legacy wire 1 means a literal 5×5 inside `share.ts`, not "whatever the default size is", so moving
  `DEFAULT_SIZE` (currently 4×4) can never change how an old link opens.
- The marks fingerprint is taken from what the *old* format would have written for the card
  (`linkFingerprint`), so a card keeps its ticks whichever of its links you open, and a changed
  background never resets anyone's marks.

### Two kinds of reader

`normalizeCard` is **total** — it coerces anything into a valid card and never fails, which is what
you want for data you wrote yourself. `decodeCard` and `readCardFile` are allowed to **fail**,
because a link truncated by a chat app, or the wrong file picked from a folder, must say so rather
than open as a pristine blank card.

See [CLAUDE.md](CLAUDE.md) for the conventions this project is built to.
