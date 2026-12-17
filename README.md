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
browser and keyed by a fingerprint of the link, so two shared cards never share a mark store.
Completed rows, columns and diagonals are detected and highlighted.

A card can also be saved to disk (`Export to file`) and read back (`Import from file`) as plain
JSON. A background image can be set per device in Settings; it is never part of a share link.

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

```
src/features/bingo/
  types.ts          BingoCard, GridSize, per-size character caps
  card.ts           createEmptyCard, normalizeCard, resizeCard  — pure, total, never throws
  storage.ts        the editable card; reads v2, falls back to v1
  marks.ts          one mark store per shared card
  share.ts          encode/decode a card to a link, the route, the fingerprint
  lines.ts          rows, columns and both diagonals for any N
  background.ts     validate, downscale and store the device's background image
  cardFile.ts       export to and import from a .bingo.json file
  tile.ts           per-size grid, padding, type scale and clamp — literal classes only
  use*.ts           one hook each: card, marks, background, hash route, media query, toast
  *.tsx             BingoCardEditor / SharedCardView and their small parts
```

### Two versions, deliberately apart

`CARD_VERSION` describes the card **as stored**; the wire version inside a share link is separate
and lives in `share.ts`. They must never be bumped together: a link, once sent, is out of our
hands, so changing the stored shape cannot be allowed to invalidate links other people already
hold. A 5×5 card is still written with wire version 1, byte-identical to what earlier versions
produced — which also keeps the marks fingerprint stable, so re-sharing an unchanged card does not
wipe the ticks of everyone following it.

The same goes for the size a new card starts at (`DEFAULT_SIZE`, currently 4×4). Wire version 1
means a literal 5×5 inside `share.ts`, not "whatever the default is", so moving the default can
never change how a link that is already out there opens.

### Two kinds of reader

`normalizeCard` is **total** — it coerces anything into a valid card and never fails, which is what
you want for data you wrote yourself. `decodeCard` and `readCardFile` are allowed to **fail**,
because a link truncated by a chat app, or the wrong file picked from a folder, must say so rather
than open as a pristine blank card.

See [CLAUDE.md](CLAUDE.md) for the conventions this project is built to.
