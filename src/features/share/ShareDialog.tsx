import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Info, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { TOUCH_TARGET } from '@/lib/styles'
import { ambientFromDataUrl } from './ambient'
import { buildShareUrl } from './share'
import { loadShortenConsent, saveShortenConsent } from './shorten'
import { useShareImage } from './useShareImage'
import { useShortLink } from './useShortLink'
import type { BingoCard } from '@/core'

/** How long the button stays on "Copied" before going back. */
const COPIED_FEEDBACK_MS = 2000

interface ShareDialogProps {
  card: BingoCard
  filledCount: number
  /** This device's background, if any. A soft version of it rides in the link. */
  backgroundImage: string | null
  /** The picture before it was shrunk for storage, when this device still has it. */
  backgroundOriginal: File | string | null
  backgroundBlur: boolean
  onToast: (message: string) => void
}

/** Turns the card into a link, hands it to the OS share sheet, or copies it. */
export function ShareDialog({
  card,
  filledCount,
  backgroundImage,
  backgroundOriginal,
  backgroundBlur,
  onToast,
}: ShareDialogProps) {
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
  const [built, setBuilt] = useState<{
    card: BingoCard
    ambient: string | null
    imageId: string | null
    url: string
  } | null>(null)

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

  // The real picture, put in the share store while the dialog is open so the link can
  // point at it.
  //
  // The link is NOT held back for this. It used to be, so that nobody could copy a link
  // that was about to grow an image id — but that made the upload a single point of
  // failure for the whole dialog: anything that left it unsettled (a slow network, a
  // route that never answers) showed an empty field and dead buttons, with no way to
  // share at all. A link that carries the wash is a complete, working link; the picture
  // is an upgrade applied the moment it lands.
  const shareImage = useShareImage(open, backgroundImage, backgroundOriginal)
  const uploading = shareImage.status === 'working'
  const wantedImageId = shareImage.status === 'ready' ? shareImage.id : null

  // Only while the dialog is open: otherwise every keystroke in the grid would
  // re-pack the whole card for a link nobody is looking at. Deferred a tick so
  // the dialog paints first - packing takes tens of milliseconds, a good deal
  // more on a phone.
  const wantedAmbient = backgroundImage === null ? null : (ambient?.text ?? null)

  useEffect(() => {
    if (!open || !ambientReady) return

    const timer = window.setTimeout(() => {
      setBuilt({
        card,
        ambient: wantedAmbient,
        imageId: wantedImageId,
        url: buildShareUrl(card, wantedAmbient, wantedImageId),
      })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [open, ambientReady, card, wantedAmbient, wantedImageId])

  // Shown only if it was built from exactly what is being asked for now. A link left
  // over from an earlier card or background must never reach the input or the clipboard,
  // even for the few frames before the new one is ready.
  const fullUrl =
    open &&
    ambientReady &&
    built &&
    built.card === card &&
    built.ambient === wantedAmbient &&
    built.imageId === wantedImageId
      ? built.url
      : ''

  // The card's own text goes to is.gd, so nothing is sent until the box below is
  // ticked. Once it is, the choice sticks and every later link is shortened on open.
  // A failure is not worth a word to the user: the long link works just as well.
  const [allowShorten, setAllowShorten] = useState(loadShortenConsent)
  const short = useShortLink(fullUrl, allowShorten)
  const shortening = short.status === 'working'

  // The field is the one source of truth: whatever is in it is what Share, Open and
  // Copy act on, so the three can never disagree with what is on screen.
  const url = short.status === 'ready' ? short.url : fullUrl
  const busy = url === '' || shortening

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
      onToast('Link copied to the clipboard.')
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
        {/* Same weight and size as the settings panel's title, so the two read as
            one family rather than two designs. */}
        <DialogHeader className="pr-10">
          <DialogTitle className="text-xl">Share your bingo card</DialogTitle>
        </DialogHeader>

        <Separator />

        <DialogDescription>
          The whole card travels inside the link, so anyone who opens it sees these squares and
          can tick off the ones that happen — without being able to change them.
        </DialogDescription>

        {filledCount === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing is written yet, so this link opens an empty card.
          </p>
        ) : null}

        <Input
          ref={urlRef}
          value={shortening ? '' : url}
          readOnly
          placeholder={shortening ? 'Making a short link…' : 'Preparing link…'}
          aria-label="Share link"
          aria-busy={busy}
          className="h-11 text-base"
          onFocus={(event) => event.target.select()}
        />

        <div className="flex flex-col gap-2">
          {/* The icon sits outside the label on purpose: inside it, opening the
              explanation would also tick the box. */}
          <div className="flex items-center gap-1">
            <Label htmlFor="allow-shorten" className="min-h-11 cursor-pointer gap-3 text-sm">
              <Checkbox
                id="allow-shorten"
                checked={allowShorten}
                onCheckedChange={(checked) => {
                  const next = checked === true
                  setAllowShorten(next)
                  saveShortenConsent(next)
                }}
                className="size-5"
              />
              Use is.gd to shorten my link
            </Label>

            <Popover>
              {/* Click, not hover: a phone has no hover, and this is exactly the
                  kind of thing someone on a phone wants to check before ticking. */}
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="About is.gd short links"
                  className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                >
                  <Info className="size-3.5" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent side="top" className="w-72 text-sm">
                Short links are created by is.gd, an external service. Your card's link, including
                its text, is sent to is.gd when a short link is made.
              </PopoverContent>
            </Popover>
          </div>

          {/* Only ever on a local build: a warning on the deployed site would be a lie. */}
          {short.status === 'local' ? (
            <p className="text-sm text-destructive">
              Short links are only available on the deployed version of the app.
            </p>
          ) : null}
        </div>

        {uploading ? (
          <p className="text-sm text-muted-foreground" role="status">
            Adding your background picture to the link…
          </p>
        ) : null}

        {wantedImageId ? (
          <p className="text-sm text-muted-foreground">
            Your background was uploaded so the link can show it. Anyone with the link can see
            that picture, and it stays up until you clear it.
          </p>
        ) : null}

        {shareImage.status === 'failed' && backgroundImage ? (
          <p className="text-sm text-muted-foreground" role="status">
            Your background picture could not be uploaded, so this link carries only a soft
            version of its colours. The card itself is unaffected.
          </p>
        ) : null}

        {copyFailed ? (
          <p className="text-sm text-muted-foreground">
            Copying was blocked — the link is selected, so copy it with your keyboard.
          </p>
        ) : null}

        <Button
          variant="outline"
          className="h-11 w-full"
          disabled={busy}
          onClick={() => window.open(url, '_blank', 'noopener')}
        >
          <ExternalLink data-icon="inline-start" />
          Open in new tab
        </Button>

        {/* One row on every width: the share button takes what is left after the
            44px copy button, so it keeps its thumb-sized target on a 360px phone. */}
        <DialogFooter className="flex-row gap-2 sm:gap-2">
          <Button className="h-11 flex-1" disabled={busy} onClick={() => void shareLink()}>
            {canShareNatively ? <Share2 data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
            {canShareNatively ? 'Share' : 'Copy link'}
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-11 shrink-0"
            disabled={busy}
            aria-label="Copy link"
            onClick={() => void copyLink()}
          >
            {copied ? <Check /> : <Copy />}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
