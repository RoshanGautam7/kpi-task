import { ApiError } from '@/api/client';

/** Turns an API failure into a sentence safe to show under a form. */
export function toFormMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error instanceof ApiError) {
    if (error.code === 'NETWORK_ERROR') {
      return 'Could not reach the server. Check your connection and try again.';
    }
    return error.message || fallback;
  }
  return fallback;
}
