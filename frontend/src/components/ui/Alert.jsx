import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/cn';

const TONES = {
  danger: { className: 'border-danger/30 bg-danger-soft text-danger', icon: AlertCircle },
  success: { className: 'border-success/30 bg-success-soft text-success', icon: CheckCircle2 },
  info: { className: 'border-line bg-sunken text-muted', icon: Info },
};

/** Inline status banner for forms. Renders nothing without children. */
export function Alert({ tone = 'danger', className, children }) {
  if (!children) return null;
  const { className: toneClass, icon: Icon } = TONES[tone] ?? TONES.info;
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2 rounded-lg border px-3 py-2 text-sm',
        toneClass,
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span className="text-pretty">{children}</span>
    </div>
  );
}
