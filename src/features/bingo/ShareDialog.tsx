import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Link2, Loader2, Share2 } from 'lucide-react'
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
import { ambientFromDataUrl } from './ambient'
import { buildShareUrl } from './share'
import { ShortenError, shortenUrl } from './shorten'
import type { BingoCard } from './types'

/** How long the button stays on "Copied" before going back. */
const COPIED_FEEDBACK_MS = 2000

interface ShareDialogProps {
  card: BingoCard
  filledCount: number
  /** This device's background, if any. A soft version of it rides in the link. */
  backgroundImage: string | null
  backgroundBlur: boolean
}

/** Turns the card into a link, hands it to the OS share sheet, or copies it. */
export function ShareDialog({ card, filledCount, backgroundImage, backgroundBlur }: ShareDialogProps) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const urlRef = useRef<HTMLInputElement>(null)

  // The soft copy of the background that goes in the link, worked out from the
  // stored image the first time the dialog opens with it.
  const [ambient, setAmbient] = useState<{
    image: string
    blur: boolean
    text: string | null
  } | null>(null)
  const [built, setBuilt] = useState<{ card: BingoCard; ambient: string | null; url: string } | null>(null)

  const ambientReady =
    backgroundImage === null ||
    (ambient !== null && ambient.image === backgroundImage && ambient.blur === backgroundBlur)

  useEffect(() => {
    if (!open || backgroundImage === null) return
    let cancelled = false

    void ambientFromDataUrl(backgroundImage, backgroundBlur).then((text) => {
      if (!cancelled) setAmbient({ image: backgroundImage, blur: backgroundBlur, text })
    })

    return () => {
      cancelled = true
    }
  }, [open, backgroundImage, backgroundBlur])

  // Only while the dialog is open: otherwise every keystroke in the grid would
  // re-pack the whole card for a link nobody is looking at. Deferred a tick so
  // the dialog paints first - packing takes tens of milliseconds, a good deal
  // more on a phone.
  const wantedAmbient = backgroundImage === null ? null : (ambient?.text ?? null)

  useEffect(() => {
    if (!open || !ambientReady) return

    const timer = window.setTimeout(() => {
      setBuilt({ card, ambient: wantedAmbient, url: buildShareUrl(card, wantedAmbient) })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [open, ambientReady, card, wantedAmbient])

  // Shown only if it was built from exactly what is being asked for now. A link left
  // over from an earlier card or background must never reach the input or the clipboard,
  // even for the few frames before the new one is ready.
  const fullUrl =
    open && ambientReady && built && built.card === card && built.ambient === wantedAmbient
      ? built.url
      : ''

  // The optional is.gd link. Tied to the exact full link it was made from, so it can
  // never outlive an edit to the card.
  const [short, setShort] = useState<{ from: string; url: string } | null>(null)
  const [shortening, setShortening] = useState(false)
  const [shortenFailed, setShortenFailed] = useState<string | null>(null)
  const url = short !== null && short.from === fullUrl ? short.url : fullUrl
  const isShort = url !== fullUrl

  async function makeShort() {
    const from = fullUrl
    if (!from) return
    setShortening(true)
    setShortenFailed(null)
    try {
      setShort({ from, url: await shortenUrl(from) })
    } catch (error) {
      setShortenFailed(error instanceof ShortenError ? error.message : 'Could not make a short link.')
    } finally {
      setShortening(false)
    }
  }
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
          setShort(null)
          setShortenFailed(null)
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
          placeholder="Preparing link…"
          aria-label="Share link"
          className="h-11 text-base"
          onFocus={(event) => event.target.select()}
        />

        {url ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {url.length.toLocaleString()} characters
            {!isShort && wantedAmbient ? ' · carries a soft version of your background' : ''}
          </p>
        ) : null}

        {url ? (
          <div className="flex flex-col gap-2">
            <Button
              variant="outline"
              className="h-11"
              disabled={shortening}
              onClick={() => (isShort ? setShort(null) : void makeShort())}
            >
              {shortening ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <Link2 data-icon="inline-start" />}
              {shortening ? 'Shortening…' : isShort ? 'Back to the full link' : 'Make a short link'}
            </Button>
            <p className="text-sm text-muted-foreground">
              {isShort
                ? 'This short link goes through is.gd, which can read the card. It stops working if that service goes away.'
                : 'Optional: sends the link to is.gd, a free shortening service, which can then read the card.'}
            </p>
            {shortenFailed ? (
              <p className="text-sm text-destructive" role="status">
                {shortenFailed} The full link above still works.
              </p>
            ) : null}
          </div>
        ) : null}

        {copyFailed ? (
          <p className="text-sm text-muted-foreground">
            Copying was blocked — the link is selected, so copy it with your keyboard.
          </p>
        ) : null}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            className="h-11"
            disabled={!url}
            onClick={() => window.open(url, '_blank', 'noopener')}
          >
            <ExternalLink data-icon="inline-start" />
            Open in new tab
          </Button>
          <Button className="h-11" disabled={!url} onClick={() => void shareLink()}>
            {copied ? <Check data-icon="inline-start" /> : canShareNatively ? <Share2 data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
            {copied ? 'Copied' : canShareNatively ? 'Share' : 'Copy link'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
