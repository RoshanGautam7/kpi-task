import { Link } from 'react-router';
import { AuthLayout } from '@/layouts/AuthLayout';

export function TextLink({ to, children }) {
  return (
    <Link to={to} className="text-accent font-medium underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

export function AuthPage({ title, description, children, footer }) {
  return (
    <AuthLayout>
      <div className="grid gap-5">
        <div className="grid gap-1">
          <h1 className="text-xl font-semibold">{title}</h1>
          {description && <p className="text-muted">{description}</p>}
        </div>
        {children}
        {footer && <p className="text-muted flex flex-wrap gap-x-4 gap-y-1 text-sm">{footer}</p>}
      </div>
    </AuthLayout>
  );
}
