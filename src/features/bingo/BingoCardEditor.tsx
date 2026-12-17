import { useState } from 'react'
import { Grid3x3 } from 'lucide-react'
import { BingoGrid } from './BingoGrid'
import { BingoTitle } from './BingoTitle'
import { CardBackdrop } from './CardBackdrop'
import { CardMenu } from './CardMenu'
import { ConfirmDialog } from './ConfirmDialog'
import { SettingsSheet } from './SettingsSheet'
import { ShareDialog } from './ShareDialog'
import { SquareEditorSheet } from './SquareEditorSheet'
import { Toast } from './Toast'
import { downloadCardFile, readCardFile } from './cardFile'
import { filledCount as countFilled, isCardEmpty, resizeOverflow } from './card'
import { useBackground } from './useBackground'
import { useBingoCard } from './useBingoCard'
import { useIsDesktop } from './useMediaQuery'
import { useToast } from './useToast'
import { squareCount, type BingoCard, type GridSize } from './types'
import type { BackgroundFailure } from './background'

/** Which destructive action is waiting on a yes. */
type Pending =
  | { kind: 'clear' }
  | { kind: 'import'; card: BingoCard }
  /** Only ever raised when `losing` squares of text have nowhere to go. */
  | { kind: 'resize'; size: GridSize; losing: number }

const BACKGROUND_MESSAGES: Record<BackgroundFailure, string> = {
  type: 'That has to be a PNG, JPEG, WebP or GIF image.',
  tooLarge: 'That image is over 10MB. Pick a smaller one.',
  decode: 'That image could not be read.',
  quota: 'There was no room left to save that image. Remove the current one, or try a smaller file.',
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
    const imported = await readCardFile(file)

    if (!imported) {
      showToast("That file isn't a bingo card this app wrote.")
      return
    }

    // Replacing an empty, untitled card loses nothing, so only ask when there
    // is something to lose.
    if (empty && card.title === '') replaceCard(imported)
    else setPending({ kind: 'import', card: imported })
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

    if (pending.kind === 'clear') resetCard()
    else if (pending.kind === 'import') replaceCard(pending.card)
    else setSize(pending.size)

    setPending(null)
  }

  // Falls back to the clear copy while the dialog plays its closing animation,
  // after `pending` has already gone back to null.
  const prompt = confirmPrompt(pending ?? { kind: 'clear' }, total)

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col gap-5 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-4">
      <CardBackdrop image={background.image} blur={background.blur} />

      <header className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Grid3x3 className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <h1 className="truncate text-sm font-semibold tracking-tight sm:text-base">
            Bingo Card Generator
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <SettingsSheet
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            size={card.size}
            onSizeChange={handleSizeChange}
            background={background.image}
            blur={background.blur}
            onBlurChange={background.setBlur}
            onPickBackground={(file) => void handlePickBackground(file)}
            onRemoveBackground={background.remove}
          />
          <ShareDialog card={card} filledCount={filled} />
          <CardMenu
            onExport={() => downloadCardFile(card)}
            onPickFile={(file) => void handlePickCardFile(file)}
            onClear={() => setPending({ kind: 'clear' })}
          />
        </div>
      </header>

      <main className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <BingoTitle title={card.title} onChange={setTitle} />
          <p className="text-center text-sm text-muted-foreground" role="status">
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
      description:
        'The imported file will take the place of the card you have now. This cannot be undone.',
      cancelLabel: 'Keep editing',
      confirmLabel: 'Replace card',
    }
  }

  if (pending.kind === 'resize') {
    const { size, losing } = pending
    const squares = losing === 1 ? '1 square' : `${losing} squares`

    return {
      title: `Switch to ${size}×${size}?`,
      description: `${squares} of text will not fit, and will be removed. This cannot be undone.`,
      cancelLabel: 'Keep this size',
      confirmLabel: `Switch to ${size}×${size}`,
    }
  }

  return {
    title: 'Clear this card?',
    description: `The title and all ${total} squares will be emptied. This cannot be undone.`,
    cancelLabel: 'Keep editing',
    confirmLabel: 'Clear card',
  }
}
