import { useEffect, useRef } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useKeyboardInset } from '@/hooks/useKeyboardInset'
import { maxSquareLength, squareCount, type GridSize } from '@/core'

interface SquareEditorSheetProps {
  /** Which square is open, or null when the sheet is closed. */
  index: number | null
  squares: string[]
  size: GridSize
  onChange: (index: number, text: string) => void
  onNavigate: (index: number) => void
  onClose: () => void
}

/**
 * Editing a square on a phone. A small tile cannot hold a usable caret, so
 * below `md` a tap opens this instead of editing in place.
 *
 * Built on Sheet rather than shadcn's Drawer: Drawer needs the `vaul` package
 * and CLAUDE.md rules out new dependencies. A bottom Sheet is the same
 * interaction, and CLAUDE.md names either.
 */
export function SquareEditorSheet({
  index,
  squares,
  size,
  onChange,
  onNavigate,
  onClose,
}: SquareEditorSheetProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const isOpen = index !== null
  const text = index === null ? '' : (squares[index] ?? '')
  const limit = maxSquareLength(size)
  const last = squareCount(size) - 1
  const isLast = index !== null && index >= last

  // How far the keyboard is covering the window. The sheet sits on top of it
  // rather than behind it; see useKeyboardInset for why `bottom: 0` is not enough.
  const keyboard = useKeyboardInset(isOpen)

  useEffect(() => {
    if (index === null) return

    // Focused here and not on a timer: iOS only raises the keyboard for a
    // focus() that is still part of the tap that asked for it, and a deferred
    // focus would leave the caret in a field with no keyboard under it.
    const textarea = textareaRef.current
    textarea?.focus()
    // Caret after the existing text, not before it.
    textarea?.setSelectionRange(textarea.value.length, textarea.value.length)
  }, [index])

  // Once the keyboard has actually opened, make sure the caret is in view. The
  // lift above handles the sheet; this handles a long card where the field has
  // been pushed down inside it.
  useEffect(() => {
    if (!isOpen || keyboard === 0) return
    textareaRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [isOpen, keyboard])

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        // `margin-bottom` rather than a transform: the sheet's open and close
        // animations are transforms, and a second one here would fight them.
        // The height cap keeps the whole sheet inside what is left of the screen,
        // and anything that still does not fit scrolls within it.
        style={{
          marginBottom: keyboard,
          maxHeight: `calc(100dvh - ${keyboard}px - 1rem)`,
        }}
        className="overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetHeader className="pr-12">
          <SheetTitle>Square {(index ?? 0) + 1}</SheetTitle>
          <SheetDescription>What should happen for this square to count?</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-3 px-4 pb-4">
          <Textarea
            ref={textareaRef}
            value={text}
            rows={3}
            maxLength={limit}
            aria-label={`Square ${(index ?? 0) + 1}`}
            // 16px, so iOS does not zoom the page when it takes focus.
            className="min-h-24 resize-none text-base"
            onChange={(event) => index !== null && onChange(index, event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onClose()
              }
            }}
          />

          <p className="text-right text-sm text-muted-foreground" aria-live="polite">
            {text.length} / {limit}
          </p>

          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              className="h-11 flex-1"
              disabled={index === null || index === 0}
              onClick={() => index !== null && onNavigate(index - 1)}
            >
              <ChevronLeft data-icon="inline-start" />
              Previous
            </Button>
            {/* The text is already saved on every keystroke, so finishing is
                just closing — but the last square needs a way out that is not
                a disabled Next. */}
            <Button
              variant="outline"
              className="h-11 flex-1"
              disabled={index === null}
              onClick={() => {
                if (index === null) return
                if (isLast) onClose()
                else onNavigate(index + 1)
              }}
            >
              {isLast ? (
                <>
                  <Check data-icon="inline-start" />
                  Done
                </>
              ) : (
                <>
                  Next
                  <ChevronRight data-icon="inline-end" />
                </>
              )}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
