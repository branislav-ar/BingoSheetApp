import { useRef, useState } from 'react'
import { cn } from 'cn'
import { ImagePlus, Trash, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BACKGROUND_ACCEPT } from './background'

interface BackgroundPickerProps {
  /** The stored picture, as a data URL, or null when there is none. */
  image: string | null
  /** What to call it. Null once the page has reloaded, or for an imported card. */
  name: string | null
  onPick: (file: File) => void
  onRemove: () => void
}

/** Shown when the file it came from is no longer known. */
const UNNAMED = 'Background image'

/**
 * Pick, replace or drop the background picture.
 *
 * A drop target rather than only a button, but the button is always there: dragging is
 * a desktop gesture, and most of this app's users are on a phone where only Browse
 * exists. Nothing here is drag-only.
 */
export function BackgroundPicker({ image, name, onPick, onRemove }: BackgroundPickerProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  function handleDrop(event: React.DragEvent) {
    event.preventDefault()
    setDragging(false)

    // Whatever lands here is checked by prepareBackground like any other pick, so a
    // dragged PDF is refused with the same message as a chosen one.
    const file = event.dataTransfer.files?.[0]
    if (file) onPick(file)
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={cn(
        'rounded-lg border border-dashed border-input p-3 transition-colors',
        dragging && 'border-ring bg-accent',
      )}
    >
      {image ? (
        <div className="flex items-center gap-3">
          <img
            src={image}
            alt="Current background"
            className="size-20 shrink-0 rounded-md object-cover sm:size-24"
          />
          <div className="flex min-w-0 flex-col gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{name ?? UNNAMED}</p>
              <p className="text-sm text-muted-foreground">Drag a new image here to replace</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="h-11" onClick={() => fileRef.current?.click()}>
                <Upload data-icon="inline-start" />
                Browse
              </Button>
              <Button variant="outline" size="sm" className="h-11" onClick={onRemove}>
                <Trash data-icon="inline-start" className="text-destructive" />
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 py-3 text-center">
          <ImagePlus className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">Drag an image here, or pick one</p>
          <Button variant="outline" className="h-11" onClick={() => fileRef.current?.click()}>
            <Upload data-icon="inline-start" />
            Browse
          </Button>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept={BACKGROUND_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Cleared either way, so re-picking the same file fires again.
          event.target.value = ''
          if (file) onPick(file)
        }}
      />
    </div>
  )
}
