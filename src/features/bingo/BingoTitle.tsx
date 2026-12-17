import { Input } from '@/components/ui/input'
import { MAX_TITLE_LENGTH } from './types'

interface BingoTitleProps {
  title: string
  onChange: (title: string) => void
}

/** Reads as a heading, behaves as a field: the border only appears on hover or focus. */
export function BingoTitle({ title, onChange }: BingoTitleProps) {
  return (
    <Input
      value={title}
      onChange={(event) => onChange(event.target.value)}
      placeholder="Name your card"
      maxLength={MAX_TITLE_LENGTH}
      aria-label="Card title"
      // text-lg is 18px — comfortably over the 16px that stops iOS zooming in.
      className="h-11 border-transparent bg-transparent text-center text-lg font-semibold tracking-tight hover:border-border md:text-2xl dark:bg-transparent"
    />
  )
}
