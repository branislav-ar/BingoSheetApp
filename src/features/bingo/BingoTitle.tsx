import { useLayoutEffect, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import { MAX_TITLE_LENGTH } from './types'

interface BingoTitleProps {
  title: string
  onChange: (title: string) => void
}

/** Shared by both modes, so swapping between them does not move a single letter. */
const TYPE =
  'w-full bg-transparent text-center text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl'

/**
 * Reads as a heading, behaves as a field.
 *
 * Two modes rather than a permanent input, because the pencil has to be part of the
 * text: an inline element after the last word, so it follows that word down when a
 * long title wraps. An `<input>` cannot wrap and cannot hold a child, so the resting
 * state is real text and the editing state is a textarea that grows to the same
 * number of lines — which is what keeps the board from jumping as you start typing.
 */
export function BingoTitle({ title, onChange }: BingoTitleProps) {
  const [editing, setEditing] = useState(false)
  const fieldRef = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const field = fieldRef.current
    if (!editing || !field) return

    field.focus()
    field.setSelectionRange(field.value.length, field.value.length)
  }, [editing])

  // Grown to its content on every keystroke: a textarea does not do this itself,
  // and `field-sizing` is not in Safari or Firefox yet.
  useLayoutEffect(() => {
    const field = fieldRef.current
    if (!editing || !field) return

    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight}px`
  }, [editing, title])

  if (editing) {
    return (
      <textarea
        ref={fieldRef}
        value={title}
        rows={1}
        maxLength={MAX_TITLE_LENGTH}
        placeholder="Name your card"
        aria-label="Card title"
        className={`${TYPE} resize-none overflow-hidden rounded-md border border-border px-2 py-1 outline-none`}
        onChange={(event) => onChange(event.target.value.replace(/\n/g, ''))}
        onBlur={() => setEditing(false)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault()
            setEditing(false)
          }
        }}
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      aria-label={title ? `Card title: ${title}` : 'Name your card'}
      className={`${TYPE} cursor-pointer rounded-md border border-transparent px-2 py-1 text-balance hover:border-border focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 outline-none`}
    >
      {title ? (
        <>
          {title}
          {/* Inside the text, not beside it, so it rides along with the last
              word when the title wraps. A thin space keeps it off the letter. */}
          <Pencil
            className="ml-[0.15em] inline-block size-[max(10px,0.3em)] align-super text-muted-foreground"
            aria-hidden="true"
          />
        </>
      ) : (
        <span className="text-muted-foreground">Name your card</span>
      )}
    </button>
  )
}
