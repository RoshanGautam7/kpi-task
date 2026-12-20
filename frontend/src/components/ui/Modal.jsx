import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { cn } from '@/lib/cn';
import { Button } from './Button';

/** Shared shell for Modal and Drawer: focus trap, Escape and scroll lock come from Radix. */
export function DialogShell({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  className,
  children,
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="bg-scrim data-[state=open]:animate-fade-in fixed inset-0 z-40" />
        <Dialog.Content
          className={cn(
            'bg-raised shadow-float border-line fixed z-50 flex flex-col gap-4 overflow-y-auto border p-5',
            className,
          )}
          {...(!description && { 'aria-describedby': undefined })}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="grid gap-1">
              <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="text-muted">{description}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" className="-mt-2 -mr-2" aria-label="Close">
                <X className="size-4" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const DialogClose = Dialog.Close;

/** Bottom sheet on phones, centred dialog from the small breakpoint. */
export function Modal({ className, ...props }) {
  return (
    <DialogShell
      className={cn(
        'data-[state=open]:animate-rise inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl',
        'sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl',
        className,
      )}
      {...props}
    />
  );
}
