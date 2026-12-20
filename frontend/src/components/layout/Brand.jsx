import { cn } from '@/lib/cn';

export function Brand({ labelClassName }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className="size-7" />
      <span className={cn('truncate text-[15px] font-semibold tracking-tight', labelClassName)}>
        {__APP_NAME__}
      </span>
    </div>
  );
}
