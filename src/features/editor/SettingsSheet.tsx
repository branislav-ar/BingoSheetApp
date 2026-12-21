import { type ReactNode } from 'react'
import { cn } from 'cn'
import { Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { BackgroundPicker } from '@/features/background'
import { TOUCH_TARGET } from '@/lib/styles'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { GRID_SIZES, isGridSize, type GridSize } from '@/core'

interface SettingsSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  size: GridSize
  /** May be called with text already in the card; the caller confirms any loss. */
  onSizeChange: (size: GridSize) => void
  background: string | null
  /** The file the background came from, when this device still knows. */
  backgroundName: string | null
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
  backgroundName,
  blur,
  onBlurChange,
  onPickBackground,
  onRemoveBackground,
}: SettingsSheetProps) {
  const isDesktop = useIsDesktop()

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
          <SheetTitle className="text-xl">Settings</SheetTitle>
        </SheetHeader>

        <div className="flex flex-col gap-6 px-4 pb-4">
          <Separator />

          <Section title="Grid size">
            <p className="text-sm text-muted-foreground">
              Your text comes with you. If a smaller grid cannot hold all of it, you will be asked first.
            </p>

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
          </Section>

          <Separator />

          <Section title="Background image">
            <p className="text-sm text-muted-foreground">
              Supports PNG, JPEG, WebP or GIF formats, up to 10MB.
            </p>

            <BackgroundPicker
              image={background}
              name={backgroundName}
              onPick={onPickBackground}
              onRemove={onRemoveBackground}
            />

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
