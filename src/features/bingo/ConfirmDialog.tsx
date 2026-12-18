import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  cancelLabel: string
  confirmLabel: string
  onConfirm: () => void
}

/**
 * Controlled rather than self-triggering: both the actions it guards live in a
 * dropdown, and a dialog mounted inside a menu item dies the moment the menu
 * closes. The menu sets state, this renders alongside it.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  cancelLabel,
  confirmLabel,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {/*
        Radix makes an alert dialog ignore the overlay, on the grounds that a
        destructive choice should be deliberate. Here it only ever stands between
        the user and a cancel, so swallowing the tap just feels broken. Clicking
        outside dismisses it — and dismissing is always the safe answer, never the
        destructive one, because only the action button calls onConfirm.
      */}
      <AlertDialogContent overlayProps={{ onClick: () => onOpenChange(false) }}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11">{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction className="h-11" onClick={onConfirm}>
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
