import { useMemo } from 'react'
import { Grid3x3, RotateCcw } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { CardBackdrop } from './CardBackdrop'
import { SharedSquare } from './SharedSquare'
import { cardFingerprint, decodeCard } from './share'
import { findCompletedLines, playableCount, squaresInLines } from './lines'
import { tileScale } from './tile'
import { useBackground } from './useBackground'
import { useCardMarks } from './useCardMarks'
import type { BingoCard } from './types'

interface SharedCardViewProps {
  encoded: string
}

/** The read-only half of the app: decode the link, or explain why it will not open. */
export function SharedCardView({ encoded }: SharedCardViewProps) {
  const result = useMemo(() => decodeCard(encoded), [encoded])

  if (!result.ok) return <BrokenLink reason={result.reason} />

  // Keyed on the link, so following a different card in the same tab starts
  // that card's marks from its own stored state rather than inheriting these.
  return <SharedCard key={encoded} card={result.card} fingerprint={cardFingerprint(encoded)} />
}

function SharedCard({ card, fingerprint }: { card: BingoCard; fingerprint: string }) {
  const { marks, markedCount, toggleMark, clearMarks } = useCardMarks(fingerprint, card.size)
  // The background belongs to whoever is looking, not to the card — it never
  // travels in the link.
  const { image, blur } = useBackground()

  const playable = playableCount(card.squares, card.size)
  const completed = useMemo(
    () => findCompletedLines(card.squares, marks, card.size),
    [card.squares, marks, card.size],
  )
  const winning = useMemo(() => squaresInLines(completed), [completed])

  return (
    <Shell>
      <CardBackdrop image={image} blur={blur} />

      <header className="flex min-h-11 items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Grid3x3 className="size-4 shrink-0" aria-hidden="true" />
          <span className="text-sm">Bingo Card Generator</span>
        </div>
        {markedCount > 0 ? (
          <Button variant="ghost" size="sm" className="h-11" onClick={clearMarks}>
            <RotateCcw data-icon="inline-start" />
            Reset marks
          </Button>
        ) : null}
      </header>

      <main className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 text-center">
          <h1 className="text-xl font-semibold tracking-tight md:text-2xl">
            {card.title || 'Untitled card'}
          </h1>
          {/* One live region, not two: a second would talk over this one. */}
          <p
            className={cn('text-sm', completed.length > 0 ? 'font-medium text-success' : 'text-muted-foreground')}
            role="status"
          >
            {completed.length > 0
              ? `Bingo! ${completed.length} ${completed.length === 1 ? 'line' : 'lines'} complete`
              : markedCount === 0
                ? 'Tap a square when it happens.'
                : `${markedCount} of ${playable} marked`}
          </p>
        </div>

        <div
          role="group"
          aria-label="Bingo squares"
          className={cn('grid', tileScale(card.size).grid)}
        >
          {card.squares.map((text, index) => (
            <SharedSquare
              key={index}
              index={index}
              text={text}
              size={card.size}
              isMarked={marks[index] ?? false}
              isWinning={winning.has(index)}
              hasBackground={image !== null}
              onToggle={() => toggleMark(index)}
            />
          ))}
        </div>
      </main>
    </Shell>
  )
}

function BrokenLink({ reason }: { reason: 'malformed' | 'unsupported' }) {
  return (
    <Shell>
      <main className="flex flex-col items-center gap-3 py-12 text-center">
        <Grid3x3 className="size-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-xl font-semibold tracking-tight">This card would not open</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          {reason === 'unsupported'
            ? 'The link was made by a newer version of this app.'
            : 'The link looks incomplete — copying only part of it will do this.'}
        </p>
        <Button variant="outline" className="h-11" asChild>
          <a href="#">Make your own card</a>
        </Button>
      </main>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col gap-5 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-4">
      {children}
    </div>
  )
}
