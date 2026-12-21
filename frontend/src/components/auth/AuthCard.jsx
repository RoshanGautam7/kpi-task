import { Card } from '@/components/ui/Card';

export function AuthCard({ title, description, children, footer }) {
  return (
    <div className="grid gap-5">
      <Card className="grid gap-6 p-6 sm:p-7">
        <div className="grid gap-1.5">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="text-muted text-sm text-pretty">{description}</p>}
        </div>
        {children}
      </Card>
      {footer && <div className="text-muted text-center text-sm">{footer}</div>}
    </div>
  );
}
