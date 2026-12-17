import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { maxSquareLength, squareCount, type GridSize } from './types'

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
 * Editing a square on a phone. A 42px tile cannot hold a usable caret, so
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

  useEffect(() => {
    if (index === null) return
    // Caret after the existing text, not before it.
    const textarea = textareaRef.current
    textarea?.focus()
    textarea?.setSelectionRange(textarea.value.length, textarea.value.length)
  }, [index])

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="pb-[max(1rem,env(safe-area-inset-bottom))]"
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
            <Button
              variant="outline"
              className="h-11 flex-1"
              disabled={index === null || index >= last}
              onClick={() => index !== null && onNavigate(index + 1)}
            >
              Next
              <ChevronRight data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
