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
  lines are highlighted. A share link carries only a soft colour wash of the background
  (`ambient.ts`), not the image.
- Optional short links: the share dialog can send the link to is.gd (`shorten.ts`), only
  when the user presses the button.
Step list 0-6 is done. Remaining work is testing on real phones and Safari, and polish.

## Stack
- React + Vite + TypeScript
- Tailwind CSS + shadcn/ui, lucide-react icons
- No share-link library: the compressor is our own (`shareCodec.ts`, no dependencies).
- No backend of our own. All state is client-side. The only network call is the optional
  is.gd short link. Hosted on Vercel (`vercel.json`); a push to `main` redeploys.

## Mobile-first (most users are on phones)
- Design for a 360–430px wide screen first, then scale up with Tailwind breakpoints.
- Touch targets at least 44×44px. No interactions that only work on hover.
- Inputs use a font size of at least 16px (stops iOS from zooming in on focus).
- Use dvh instead of vh, and respect safe-area insets (notch, home bar).
- Panels and dialogs on mobile: prefer shadcn Drawer/Sheet (bottom) over small popovers.

## Conventions
- Dark theme only. Use shadcn theme tokens, never hard-coded colors.
- Use shadcn components (`npx shadcn@latest add <name>`) before writing custom UI.
- Bingo code lives in `src/features/bingo/`. Keep components small.
- Card data must stay plain, serializable JSON. Version the stored data and migrate old
  versions; never silently drop a user's saved text.
- Old share links must keep working. The share format is frozen: payload versions are only
  added, never changed or removed. Changing the compact text or its prior means a new
  payload version. Run `npm run check:format` after touching share code.
- Stored card is `bingo:card:v2`; `v1` is still read and never deleted.
- Don't add dependencies beyond the stack above without asking.

## Commands
- `npm run dev` (use `npm run dev -- --host` to open on a phone on the same Wi-Fi)
- `npm run build`: type-check and build. Run it to verify every change.
- `npm run lint`
- `npm run check:format`: verifies the share format against `shareFormat.golden.json`.

## Workflow
- One step at a time. Stop and summarize when a step is done.
- Project skills in `.claude/skills/` (`bingo-commit`, `bingo-push`, `save-context`,
  `load-context`) only run when the user types them. Never commit or push on your own.
- Before finishing a step, run build and lint and fix all errors.