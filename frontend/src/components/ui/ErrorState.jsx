import { RotateCw, TriangleAlert } from 'lucide-react';
import { Button } from './Button';
import { EmptyState } from './EmptyState';

export function ErrorState({ title = 'Something went wrong', description, onRetry, retrying }) {
  return (
    <div role="alert">
      <EmptyState
        icon={TriangleAlert}
        title={title}
        description={description}
        action={
          onRetry && (
            <Button variant="secondary" onClick={onRetry} loading={retrying}>
              {!retrying && <RotateCw className="size-4" aria-hidden="true" />}
              Try again
            </Button>
          )
        }
      />
    </div>
  );
}
