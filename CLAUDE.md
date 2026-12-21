# Bingo Card Generator

## What this is
A mobile-first web app for creating bingo cards with custom text in each square.
Current features:
- Editor: edit the card title and the text in each square; saved in localStorage.
- Settings: grid size (3x3 to 7x7, default 4x4) and a background image (stored on the
  device, optional blur).
- Export/import: a card can be saved to and read from a `.bingo.json` file; the file also
  carries the full background image.
- Share: the card is packed into the URL hash by our own compressor (`shareCodec.ts`,
  payload versions 1-4; see `share.ts`). Opening the link shows a read-only play view where
  squares can be tapped to mark them as guessed; marked state is saved locally. Completed
  lines are highlighted. A share link always carries a ~40 char colour wash of the
  background (`ambient.ts`); when a Blob store is configured it also carries a 22 char id
  for the full picture (`shareImage.ts`), uploaded while the share dialog is open. The
  wash is the fallback whenever the picture is slow, missing or switched off.
- Short links: opt-in. The share dialog only contacts is.gd (`shorten.ts`) once the user
  ticks the consent box; that choice is stored and from then on each link is shortened as
  the dialog opens, cached per long URL. A failure falls back to the long link silently
  (with a `console.warn`); local addresses are never sent.
Step list 0-6 is done. Remaining work is testing on real phones and Safari, and polish.

## Stack
- React + Vite + TypeScript
- Tailwind CSS + shadcn/ui, lucide-react icons
- Figtree, self-hosted through `@fontsource-variable/figtree` and imported once in
  `main.tsx`. It is the whole app's `--font-sans`; nothing fetches a font over the
  network. Changing it means re-checking the squares, whose type is fitted by measurement.
- No share-link library: the compressor is our own (`shareCodec.ts`, no dependencies).
- Card state is client-side; there is no database and no accounts. The only server code is
  `api/blob-upload.ts`, which hands the browser a token for a background upload and never
  sees the picture. Network calls: that token route, the upload itself, loading a shared
  picture, and the optional is.gd short link.
- `@vercel/blob` for background pictures. The store is public and `VITE_BLOB_BASE_URL`
  points at it; with the variable unset the feature is simply off and links fall back to
  the wash, so local dev and forks work untouched.
- Brand art is checked in, not fetched: the header mark is `src/assets/brand/logo-glow.webp`
  behind `<Logo />` (the only place it is used from), and `public/favicon-{16,32}.png` plus
  `public/apple-touch-icon.png` are linked from `index.html`. `logo-sticker.webp` is unused
  so far. They were resized with `sips` and `npx sharp-cli`; there is no image dependency.
- Hosted on Vercel (`vercel.json`); a push to `main` redeploys.

## Mobile-first (most users are on phones)
- Design for a 360–430px wide screen first, then scale up with Tailwind breakpoints.
- Touch targets at least 44×44px. No interactions that only work on hover.
- Inputs use a font size of at least 16px (stops iOS from zooming in on focus).
- Use dvh instead of vh, and respect safe-area insets (notch, home bar).
- Panels and dialogs on mobile: prefer shadcn Drawer/Sheet (bottom) over small popovers.

## The board
- The board is the largest square that fits the viewport below the header and title, and
  every cell is square. It is pure CSS: `.bingo-stage` is a size container with a definite
  height, and the board is `width: 100cqmin; aspect-ratio: 1` (`.bingo-*` in
  `src/features/board/board.css`, imported from `index.css`; the class-name literals are
  in `tile.ts` beside it).
  Both pages must stay `h-dvh` flex columns or the stage has no height to measure.
- The board is top-aligned and centred across, never centred vertically.
- Padding, corner, badge and type are all `cqi` of the cell, so there are no per-size
  scales to tune. Side padding is 8% of the cell; top and bottom are `--badge-reserve`,
  which is the corner badge's own extent plus a gap, so the text can never run under it.
- The corner badge is one place and one size (`.bingo-tile-badge`): the play view's tick
  when a square is marked, the editor's pencil when it has text. The space is reserved in
  every cell either way, so marking a square never re-wraps or re-fits its words.
- Words are never split and never hyphenated: text fits on one line, else wraps between
  whole words (`text-wrap: balance`), else `useFitText` shrinks that square's type. Only
  when a single word still will not fit at 6px does the hook set `data-break` on it, which
  allows that one word to split without a hyphen. Nothing clips, clamps or ellipsizes.
- `useFitText` measures with a Range, not `scrollWidth`: those properties are whole
  numbers and a word a third of a pixel too wide wraps while they both report a fit.
  It re-measures on resize and on `document.fonts.ready`.
- Square text is uppercased in CSS only. The stored text, the edit field and share links
  all keep what was typed.

## Conventions
- Dark theme only. Use shadcn theme tokens, never hard-coded colors.
- Use shadcn components (`npx shadcn@latest add <name>`) before writing custom UI.
- **Where code goes.** The dependency runs `lib <- core <- features <- app`, and
  `npm run lint` enforces it (`no-restricted-imports` in `eslint.config.js`).
  - `src/core/` — the card as data: `types`, `card`, `lines`, `storage`, `cardFile`.
    No React, and no knowledge of any feature.
  - `src/features/<slice>/` — `board` (the grid and tiles, shared by both screens),
    `editor`, `play`, `share`, `background`. Slices talk to each other **only**
    through their `index.ts`; inside a slice, imports are relative.
  - `src/components/` (`ui/` is shadcn's, left alone), `src/hooks/`, `src/lib/` —
    things with no domain knowledge, reusable by any slice.
  - `src/app/` — `App.tsx` and the hash route. `main.tsx` and `index.css` stay at
    the root of `src/` because `index.html` points at them.
- A component's companions live beside it (`ShareDialog.tsx` next to `useShortLink.ts`),
  unless they know nothing of the slice — a generic hook like `useKeyboardInset` goes to
  `src/hooks/` even when only one component calls it. Keep components small.
- `shareCodec.ts` imports `../../core/types.ts` relatively, on purpose: `check:format`
  loads it under plain Node, which cannot resolve `@/`. It is the one lint exception.
- Card data must stay plain, serializable JSON. Version the stored data and migrate old
  versions; never silently drop a user's saved text.
- Old share links must keep working. The share format is frozen: payload versions are only
  added, never changed or removed. Changing the compact text or its prior means a new
  payload version. Run `npm run check:format` after touching share code. The hash is
  `<payload>[.<ambient>[.<imageId>]]`: tail slots are added, never reordered, and a link
  with no picture must stay byte-identical to what earlier builds wrote.
- Stored card is `bingo:card:v2`; `v1` is still read and never deleted.
- Don't add dependencies beyond the stack above without asking.

## Commands
- `npm run dev` (use `npm run dev -- --host` to open on a phone on the same Wi-Fi). Vite
  does not serve `api/`, so background uploads fail here and links fall back to the wash.
- `vercel dev` to exercise the upload route locally, after `vercel link` and
  `vercel env pull`.
- `npm run build`: type-check and build. Run it to verify every change.
- `npm run lint`
- `npm run check:format`: verifies the share format against `shareFormat.golden.json`.

## Workflow
- One step at a time. Stop and summarize when a step is done.
- Project skills in `.claude/skills/` (`bingo-commit`, `bingo-push`, `save-context`,
  `load-context`) only run when the user types them. Never commit or push on your own.
- Before finishing a step, run build and lint and fix all errors.