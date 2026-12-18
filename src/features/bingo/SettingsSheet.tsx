import { useRef, type ReactNode } from 'react'
import { cn } from 'cn'
import { ImagePlus, Settings, Trash } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { BACKGROUND_ACCEPT } from './background'
import { TOUCH_TARGET } from './touch'
import { useIsDesktop } from './useMediaQuery'
import { GRID_SIZES, isGridSize, type GridSize } from './types'

interface SettingsSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  size: GridSize
  /** May be called with text already in the card; the caller confirms any loss. */
  onSizeChange: (size: GridSize) => void
  background: string | null
  blur: boolean
  onBlurChange: (blur: boolean) => void
  onPickBackground: (file: File) => void
  onRemoveBackground: () => void
}

/**
 * Every setting lives here. Slides up from the bottom on a phone and in from
 * the side on a desktop, because `side` is a static prop and a phone sheet
 * belongs within thumb reach.
 */
export function SettingsSheet({
  open,
  onOpenChange,
  size,
  onSizeChange,
  background,
  blur,
  onBlurChange,
  onPickBackground,
  onRemoveBackground,
}: SettingsSheetProps) {
  const isDesktop = useIsDesktop()
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Settings" className={TOUCH_TARGET}>
          <Settings />
        </Button>
      </SheetTrigger>

      <SheetContent
        side={isDesktop ? 'right' : 'bottom'}
        className="max-h-[85dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetHeader className="pr-12">
          <SheetTitle>Settings</SheetTitle>
          <SheetDescription>Grid size is part of your card. Your background image stays on this device.</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-6 px-4 pb-4">
          <Section title="Grid size">
            <ToggleGroup
              type="single"
              value={String(size)}
              onValueChange={(next) => {
                // Radix clears the value when the active item is clicked again;
                // a bingo card always has a size, so ignore that.
                const parsed = Number(next)
                if (isGridSize(parsed)) onSizeChange(parsed)
              }}
              className="w-full"
              aria-label="Grid size"
            >
              {GRID_SIZES.map((option) => (
                <ToggleGroupItem
                  key={option}
                  value={String(option)}
                  aria-label={`${option} by ${option}`}
                  className="h-11 flex-1 text-sm"
                >
                  {option}×{option}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>

            <p className="text-sm text-muted-foreground">
              Your text comes with you. If a smaller grid cannot hold all of it, you will be asked first.
            </p>
          </Section>

          <Separator />

          <Section title="Background image">
            {background ? (
              <div className="flex items-center gap-3">
                <img
                  src={background}
                  alt="Current background"
                  className="size-16 shrink-0 rounded-md border border-border object-cover"
                />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" className="h-11" onClick={() => fileRef.current?.click()}>
                    Change
                  </Button>
                  <Button variant="outline" size="sm" className="h-11" onClick={onRemoveBackground}>
                    <Trash data-icon="inline-start" />
                    Remove
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" className="h-11 justify-start" onClick={() => fileRef.current?.click()}>
                <ImagePlus data-icon="inline-start" />
                Choose an image
              </Button>
            )}

            <p className="text-sm text-muted-foreground">PNG, JPEG, WebP or GIF, up to 10MB.</p>
            <p className="text-sm text-muted-foreground">
              A share link carries only a soft wash of its colours, so friends see a hint of it.
              Export to file keeps the full image.
            </p>

            {/* The whole row is the label, so the tap target is the row (44px), not the 20px box. */}
            <Label
              htmlFor="blur-background"
              className={cn(
                'min-h-11 cursor-pointer gap-3 text-sm',
                !background && 'cursor-not-allowed opacity-50',
              )}
            >
              <Checkbox
                id="blur-background"
                checked={blur}
                disabled={!background}
                onCheckedChange={(checked) => onBlurChange(checked === true)}
                className="size-5"
              />
              Blur background
            </Label>

            <input
              ref={fileRef}
              type="file"
              accept={BACKGROUND_ACCEPT}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                // Cleared either way, so re-picking the same file fires again.
                event.target.value = ''
                if (file) onPickBackground(file)
              }}
            />
          </Section>
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** Later steps drop another one of these in without restructuring anything. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-medium text-foreground">{title}</h3>
      {children}
    </section>
  )
}
