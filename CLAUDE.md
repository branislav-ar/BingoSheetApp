# Bingo Card Generator

## What this is
A mobile-first web app for creating bingo cards with custom text in each square.
Current features:
- Editor: edit the card title and the text in each square; saved in localStorage.
- Share: the card is encoded into the URL hash (lz-string). Opening the link shows a
  read-only play view where squares can be tapped to mark them as guessed; marked state
  is saved locally. Completed lines are highlighted.
In progress: settings (grid size, background image), square styling, mobile polish.

## Stack
- React + Vite + TypeScript
- Tailwind CSS + shadcn/ui, lucide-react icons
- lz-string (share links)
- No backend. All state is client-side.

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
- Old share links must keep working.
- Don't add dependencies beyond the stack above without asking.

## Commands
- `npm run dev` (use `npm run dev -- --host` to open on a phone on the same Wi-Fi)
- `npm run build`: type-check and build. Run it to verify every change.
- `npm run lint`

## Workflow
- One step at a time. Stop and summarize when a step is done.
- Before finishing a step, run build and lint and fix all errors.