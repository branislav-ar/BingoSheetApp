import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { TOUCH_TARGET } from './touch'
import { buildShareUrl } from './share'
import type { BingoCard } from './types'

/** How long the button stays on "Copied" before going back. */
const COPIED_FEEDBACK_MS = 2000

interface ShareDialogProps {
  card: BingoCard
  filledCount: number
}

/** Turns the card into a link, hands it to the OS share sheet, or copies it. */
export function ShareDialog({ card, filledCount }: ShareDialogProps) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const urlRef = useRef<HTMLInputElement>(null)

  // Only while the dialog is open: otherwise every keystroke in the grid would
  // re-encode the whole card for a link nobody is looking at.
  const url = useMemo(() => (open ? buildShareUrl(card) : ''), [open, card])
  const canShareNatively = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setCopyFailed(false)
    } catch {
      // No clipboard permission, or not a secure context. Select the text so
      // the keyboard shortcut still works instead of leaving a dead button.
      setCopyFailed(true)
      urlRef.current?.select()
    }
  }

  async function shareLink() {
    if (canShareNatively) {
      try {
        await navigator.share({ title: card.title || 'Bingo card', url })
        return
      } catch (error) {
        // Dismissing the OS sheet is not a failure, and must not then shove
        // the link onto the clipboard behind the user's back.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    await copyLink()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setCopied(false)
          setCopyFailed(false)
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="icon" className={TOUCH_TARGET} aria-label="Share">
          <Share2 />
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-[min(32rem,calc(100vw-1.5rem))]">
        <DialogHeader className="pr-10">
          <DialogTitle>Share this card</DialogTitle>
          <DialogDescription>
            The whole card travels inside the link, so anyone who opens it sees these squares and
            can tick off the ones that happen — without being able to change them.
          </DialogDescription>
        </DialogHeader>

        {filledCount === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing is written yet, so this link opens an empty card.
          </p>
        ) : null}

        <Input
          ref={urlRef}
          value={url}
          readOnly
          aria-label="Share link"
          className="h-11 text-base"
          onFocus={(event) => event.target.select()}
        />

        {copyFailed ? (
          <p className="text-sm text-muted-foreground">
            Copying was blocked — the link is selected, so copy it with your keyboard.
          </p>
        ) : null}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            className="h-11"
            onClick={() => window.open(url, '_blank', 'noopener')}
          >
            <ExternalLink data-icon="inline-start" />
            Open in new tab
          </Button>
          <Button className="h-11" onClick={() => void shareLink()}>
            {copied ? <Check data-icon="inline-start" /> : canShareNatively ? <Share2 data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
            {copied ? 'Copied' : canShareNatively ? 'Share' : 'Copy link'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
