import { Component } from 'react';
import { ErrorState } from '@/components/ui/ErrorState';

export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <ErrorState
        description="Reload the page to continue."
        onRetry={() => window.location.reload()}
      />
    );
  }
}
