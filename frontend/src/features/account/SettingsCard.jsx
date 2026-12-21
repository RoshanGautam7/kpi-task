import { Card } from '@/components/ui/Card';

export function SettingsCard({ title, description, actions, children }) {
  return (
    <Card className="grid gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid gap-1">
          <h2 className="text-base font-semibold">{title}</h2>
          {description && <p className="text-muted text-sm text-pretty">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </Card>
  );
}
