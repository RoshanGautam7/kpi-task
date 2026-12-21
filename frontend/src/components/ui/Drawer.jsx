import { cn } from '@/lib/cn';
import { DialogShell } from './Modal';

const SIDES = {
  left: 'left-0 border-r data-[state=open]:animate-slide-left',
  right: 'right-0 border-l data-[state=open]:animate-slide-right',
};

export function Drawer({ side = 'right', className, ...props }) {
  return (
    <DialogShell
      className={cn('inset-y-0 w-[min(22rem,88vw)]', SIDES[side], className)}
      {...props}
    />
  );
}
