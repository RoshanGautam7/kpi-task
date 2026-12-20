import { Compass } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/ui/EmptyState';
import { AuthLayout } from '@/layouts/AuthLayout';

export function NotFoundPage() {
  return (
    <AuthLayout>
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="This address does not match any page."
        action={
          <Link to="/" className="text-accent font-medium underline underline-offset-4">
            Back to system status
          </Link>
        }
        className="px-0 py-4"
      />
    </AuthLayout>
  );
}
