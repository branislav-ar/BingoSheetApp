import { useMemo } from 'react'
import { Grid3x3, RotateCcw } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { ambientWash } from './ambient'
import { BACKDROP_CHIP } from './backdrop'
import { CardBackdrop } from './CardBackdrop'
import { SharedSquare } from './SharedSquare'
import { decodeCard, linkFingerprint } from './share'
import { shareImageUrl } from './shareImage'
import { findCompletedLines, playableCount, squaresInLines } from './lines'
import { BOARD, BOARD_STAGE, boardTracks } from './tile'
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
  return (
    <SharedCard
      key={encoded}
      card={result.card}
      ambient={result.ambient}
      imageId={result.imageId}
      fingerprint={linkFingerprint(encoded, result.card)}
    />
  )
}

interface SharedCardProps {
  card: BingoCard
  /** The sender's background wash from the link, if they had one. */
  ambient: string | null
  /** The id of the sender's full picture in the share store, if the link carried one. */
  imageId: string | null
  fingerprint: string
}

function SharedCard({ card, ambient, imageId, fingerprint }: SharedCardProps) {
  const { marks, markedCount, toggleMark, clearMarks } = useCardMarks(fingerprint, card.size)
  // A picture the viewer chose on this device always wins. Failing that, the sender's
  // own picture from the share store, with the wash that travelled in the link
  // underneath it — shown while it loads, and left in place if it never arrives.
  const { image, blur } = useBackground()
  const wash = useMemo(() => ambientWash(ambient), [ambient])
  const shared = useMemo(() => shareImageUrl(imageId), [imageId])

  const playable = playableCount(card.squares, card.size)
  const completed = useMemo(
    () => findCompletedLines(card.squares, marks, card.size),
    [card.squares, marks, card.size],
  )
  const winning = useMemo(() => squaresInLines(completed), [completed])
  const hasBackdrop = image !== null || wash !== null || shared !== null

  return (
    <Shell>
      <CardBackdrop image={image} wash={wash} shared={shared} blur={blur} />

      <header
        className={cn('flex min-h-11 items-center justify-between gap-3', hasBackdrop && `${BACKDROP_CHIP} px-3`)}
      >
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

      <main className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
        <div className={cn('flex flex-col gap-1 text-center', hasBackdrop && `${BACKDROP_CHIP} px-3 py-2`)}>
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

        <div className={BOARD_STAGE}>
          <div
            role="group"
            aria-label="Bingo squares"
            className={cn(BOARD, boardTracks(card.size))}
          >
            {card.squares.map((text, index) => (
              <SharedSquare
                key={index}
                index={index}
                text={text}
                size={card.size}
                isMarked={marks[index] ?? false}
                isWinning={winning.has(index)}
                hasBackground={hasBackdrop}
                onToggle={() => toggleMark(index)}
              />
            ))}
          </div>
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

/**
 * Exactly as tall as the viewport, so the board can take whatever the header
 * and title leave and no more.
 */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex h-dvh w-full flex-col gap-3 overflow-hidden px-2 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-4 sm:px-4">
      {children}
    </div>
  )
}
