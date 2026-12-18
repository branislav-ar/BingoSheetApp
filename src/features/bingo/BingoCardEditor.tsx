import { useState } from 'react'
import { cn } from 'cn'
import { Logo } from '@/components/Logo'
import { BingoGrid } from './BingoGrid'
import { BingoTitle } from './BingoTitle'
import { BACKDROP_CHIP } from './backdrop'
import { CardBackdrop } from './CardBackdrop'
import { CardMenu } from './CardMenu'
import { ConfirmDialog } from './ConfirmDialog'
import { SettingsSheet } from './SettingsSheet'
import { ShareDialog } from './ShareDialog'
import { SquareEditorSheet } from './SquareEditorSheet'
import { Toast } from './Toast'
import { downloadCardFile, parseCardFile, type ParsedCardFile } from './cardFile'
import { filledCount as countFilled, isCardEmpty, resizeOverflow } from './card'
import { useBackground } from './useBackground'
import { useBingoCard } from './useBingoCard'
import { useIsDesktop } from './useMediaQuery'
import { useToast } from './useToast'
import { squareCount, type GridSize } from './types'
import type { BackgroundFailure } from './background'

/** Which destructive action is waiting on a yes. */
type Pending =
  | { kind: 'clear' }
  | { kind: 'import'; file: ParsedCardFile }
  /** Only ever raised when `losing` squares of text have nowhere to go. */
  | { kind: 'resize'; size: GridSize; losing: number }

const BACKGROUND_MESSAGES: Record<BackgroundFailure, string> = {
  type: 'That has to be a PNG, JPEG, WebP or GIF image.',
  tooLarge: 'That image is too large to save. Pick a smaller one.',
  decode: 'That image could not be read.',
  quota: 'There was no room left to save that image. Remove the current one, or try a smaller file.',
}

/** The card text always comes across; these say what happened to the picture that rode along. */
const IMPORT_BACKGROUND_MESSAGES: Record<BackgroundFailure, string> = {
  type: 'Card imported, but the background image in that file could not be used.',
  decode: 'Card imported, but the background image in that file could not be read.',
  tooLarge: 'Card imported, but the background image in that file is too large to keep.',
  quota: 'Card imported, but there was no room to save its background image.',
}

/** Owns the one card and lays out the editor around it. */
export function BingoCardEditor() {
  const { card, updateSquare, setTitle, setSize, replaceCard, resetCard } = useBingoCard()
  const background = useBackground()
  const { toast, showToast, dismissToast } = useToast()
  const isDesktop = useIsDesktop()

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)

  const filled = countFilled(card)
  const total = squareCount(card.size)
  const empty = isCardEmpty(card)

  async function handlePickCardFile(file: File) {
    const imported = await parseCardFile(file)

    if (!imported) {
      showToast("That file isn't a bingo card this app wrote.")
      return
    }

    // A background in the file takes the place of the one on this device, which
    // is worth keeping just as much as the card is.
    const replacesBackground =
      imported.background !== null &&
      background.image !== null &&
      imported.background.image !== background.image

    // Replacing an empty, untitled card loses nothing, so only ask when there
    // is something to lose.
    if (empty && card.title === '' && !replacesBackground) void applyImport(imported)
    else setPending({ kind: 'import', file: imported })
  }

  /** The card text goes in first and unconditionally; the picture is best effort. */
  async function applyImport(imported: ParsedCardFile) {
    replaceCard(imported.card)

    if (imported.background) {
      const failure = await background.restore(imported.background.image, imported.background.blur)
      showToast(
        failure
          ? IMPORT_BACKGROUND_MESSAGES[failure]
          : 'Card and background image imported.',
      )
    } else if (imported.backgroundRejected) {
      showToast(IMPORT_BACKGROUND_MESSAGES.type)
    } else {
      showToast('Card imported.')
    }
  }

  function handleSizeChange(next: GridSize) {
    const losing = resizeOverflow(card, next)

    // Growing, or shrinking with room to spare, costs nothing: just do it.
    if (losing === 0) {
      setSize(next)
      return
    }

    setPending({ kind: 'resize', size: next, losing })
  }

  async function handlePickBackground(file: File) {
    const failure = await background.chooseFile(file)
    if (failure) showToast(BACKGROUND_MESSAGES[failure])
  }

  function confirmPending() {
    if (!pending) return

    // "Clear bingo card" empties the card as a whole, background included:
    // leaving someone else's photo behind a blank grid is not a cleared card.
    if (pending.kind === 'clear') {
      resetCard()
      background.remove()
    } else if (pending.kind === 'import') void applyImport(pending.file)
    else setSize(pending.size)

    setPending(null)
  }

  const hasBackdrop = background.image !== null

  // Falls back to the clear copy while the dialog plays its closing animation,
  // after `pending` has already gone back to null.
  const prompt = confirmPrompt(pending ?? { kind: 'clear' }, total)

  return (
    // A fixed-height column, not a growing page: the board sizes itself to what
    // the header and title leave behind, which only works if this box is exactly
    // as tall as the viewport.
    <div
      className="mx-auto flex h-dvh w-full flex-col gap-3 overflow-hidden px-2 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-4 sm:px-4"
    >
      <CardBackdrop image={background.image} blur={background.blur} />

      <header
        className={cn('flex items-center justify-between gap-2', hasBackdrop && `${BACKDROP_CHIP} px-2 py-1`)}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Logo />
          <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">
            Bingo Card Generator
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <ShareDialog
            card={card}
            filledCount={filled}
            backgroundImage={background.image}
            backgroundOriginal={background.original}
            backgroundBlur={background.blur}
            onToast={showToast}
          />
          <CardMenu
            onExport={() => {
              downloadCardFile(
                card,
                background.image ? { image: background.image, blur: background.blur } : null,
              )
              if (background.image) showToast('Exported with your background image included.')
            }}
            onPickFile={(file) => void handlePickCardFile(file)}
            onClear={() => setPending({ kind: 'clear' })}
          />
          <SettingsSheet
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            size={card.size}
            onSizeChange={handleSizeChange}
            background={background.image}
            backgroundName={background.name}
            blur={background.blur}
            onBlurChange={background.setBlur}
            onPickBackground={(file) => void handlePickBackground(file)}
            onRemoveBackground={background.remove}
          />
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
        <div className={cn('flex shrink-0 flex-col gap-1', hasBackdrop && `${BACKDROP_CHIP} px-3 py-2`)}>
          <BingoTitle title={card.title} onChange={setTitle} />
          <p className="text-center text-base text-muted-foreground sm:text-lg" role="status">
            {filled === 0
              ? 'Tap any square to write in it.'
              : filled < total
                ? `${filled} of ${total} squares filled`
                : `All ${total} squares filled — ready to share.`}
          </p>
        </div>

        <BingoGrid
          squares={card.squares}
          size={card.size}
          inlineEdit={isDesktop}
          editingIndex={editingIndex}
          hasBackground={background.image !== null}
          onSquareChange={updateSquare}
          onRequestEdit={setEditingIndex}
        />
      </main>

      {/* Phones get a sheet with room for a caret; desktop edits in place. */}
      <SquareEditorSheet
        index={isDesktop ? null : editingIndex}
        squares={card.squares}
        size={card.size}
        onChange={updateSquare}
        onNavigate={setEditingIndex}
        onClose={() => setEditingIndex(null)}
      />

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title={prompt.title}
        description={prompt.description}
        cancelLabel={prompt.cancelLabel}
        confirmLabel={prompt.confirmLabel}
        onConfirm={confirmPending}
      />

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  )
}

/** What the one confirmation dialog says, for whichever action raised it. */
function confirmPrompt(pending: Pending, total: number) {
  if (pending.kind === 'import') {
    return {
      title: 'Replace this card?',
      description: pending.file.background
        ? 'The imported file will take the place of the card you have now, and its background image will replace your current one. This cannot be undone.'
        : 'The imported file will take the place of the card you have now. This cannot be undone.',
      cancelLabel: 'Keep editing',
      confirmLabel: 'Replace card',
    }
  }

  if (pending.kind === 'resize') {
    const { size, losing } = pending
    const squares = losing === 1 ? 'square' : 'squares'

    return {
      title: `Switch to ${size}×${size}?`,
      description: `With ${losing} ${squares} of text the content will not fit, and will be removed. This cannot be undone.`,
      cancelLabel: 'Keep this size',
      confirmLabel: `Switch to ${size}×${size}`,
    }
  }

  return {
    title: 'Clear this bingo card?',
    // "any background image" rather than a branch on whether one is set: the
    // sentence stays true either way, and it cannot change under the user while
    // the dialog is fading out, which a branch on live state would do.
    description: `The title, all ${total} squares and any background image will be removed. This cannot be undone.`,
    cancelLabel: 'Keep editing',
    confirmLabel: 'Clear card',
  }
}
