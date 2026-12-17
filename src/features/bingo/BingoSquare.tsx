import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { cn } from 'cn'
import { Textarea } from '@/components/ui/textarea'
import { TILE_PRESS, TILE_SHELL, TILE_WRAP, tileScale } from './tile'
import { maxSquareLength, type GridSize } from './types'

interface BingoSquareProps {
  index: number
  text: string
  size: GridSize
  /** Desktop edits in place; a phone hands off to the bottom sheet instead. */
  inlineEdit: boolean
  hasBackground: boolean
  onChange: (text: string) => void
  onRequestEdit: () => void
}

/**
 * One tile of the editor. Reads as plain text until activated. On desktop it
 * swaps to a textarea in place; on a phone it asks the editor to open the
 * square sheet, because a 42px tile has nowhere to put a caret.
 */
export function BingoSquare({
  index,
  text,
  size,
  inlineEdit,
  hasBackground,
  onChange,
  onRequestEdit,
}: BingoSquareProps) {
  // Derived, not synced: when inline editing is off (a phone), a stale
  // "open" flag can never leave a textarea on screen.
  const [wantsInlineEdit, setWantsInlineEdit] = useState(false)
  const isEditing = inlineEdit && wantsInlineEdit
  const buttonRef = useRef<HTMLButtonElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const shouldReturnFocus = useRef(false)
  const scale = tileScale(size)

  useEffect(() => {
    if (isEditing) {
      const textarea = textareaRef.current
      textarea?.focus()
      textarea?.setSelectionRange(textarea.value.length, textarea.value.length)
      return
    }

    if (shouldReturnFocus.current) {
      shouldReturnFocus.current = false
      buttonRef.current?.focus()
    }
  }, [isEditing])

  const label = `Square ${index + 1}`
  const isEmpty = text === ''

  return (
    <div className="relative aspect-square">
      {isEditing ? (
        <Textarea
          ref={textareaRef}
          value={text}
          maxLength={maxSquareLength(size)}
          aria-label={label}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => setWantsInlineEdit(false)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' || event.key === 'Enter') {
              event.preventDefault()
              shouldReturnFocus.current = true
              setWantsInlineEdit(false)
            }
          }}
          className={cn(scale.box, scale.text, 'absolute inset-0 min-h-0 resize-none overflow-auto')}
        />
      ) : (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => (inlineEdit ? setWantsInlineEdit(true) : onRequestEdit())}
          aria-label={isEmpty ? `${label}, empty` : `${label}: ${text}`}
          className={cn(
            TILE_SHELL,
            TILE_PRESS,
            scale.box,
            'group flex cursor-text items-center justify-center',
            // Over a photo the tile has to carry its own legibility.
            hasBackground
              ? 'border-border/70 bg-background/70 text-foreground backdrop-blur-sm'
              : isEmpty
                ? 'border-dashed border-border/60 bg-card/40 text-muted-foreground'
                : 'border-border bg-card text-card-foreground',
            !hasBackground && isEmpty && 'border-dashed',
            'hover:bg-accent hover:text-accent-foreground active:bg-accent',
          )}
        >
          {isEmpty ? (
            <Plus
              className="size-3.5 opacity-40 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          ) : (
            <span className={cn(scale.text, scale.clamp, TILE_WRAP)}>{text}</span>
          )}
        </button>
      )}
    </div>
  )
}
