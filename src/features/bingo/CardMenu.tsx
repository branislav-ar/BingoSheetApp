import { useRef } from 'react'
import { Download, Ellipsis, Eraser, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { CARD_FILE_ACCEPT } from './cardFile'
import { TOUCH_TARGET } from './touch'

interface CardMenuProps {
  onExport: () => void
  onPickFile: (file: File) => void
  onClear: () => void
}

/**
 * The actions that are not the main event. Collapsed into one menu so the
 * header still fits a phone alongside Settings and Share.
 */
export function CardMenu({ onExport, onPickFile, onClear }: CardMenuProps) {
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="More actions" className={TOUCH_TARGET}>
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onExport} className="h-11">
            <Download />
            Export to file
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => fileRef.current?.click()} className="h-11">
            <Upload />
            Import from file
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onClear} className="h-11">
            <Eraser />
            Clear card
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        ref={fileRef}
        type="file"
        accept={CARD_FILE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Cleared either way, so picking the same file twice in a row still
          // fires a change event the second time.
          event.target.value = ''
          if (file) onPickFile(file)
        }}
      />
    </>
  )
}
