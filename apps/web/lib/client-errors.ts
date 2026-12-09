export function clientErrorMessage(status: number, code?: string): string {
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 429 || code === 'rate_limited') return 'Too many requests. Please wait a moment and try again.';
  if (status === 503 || code === 'service_unavailable') {
    return 'The assistant is temporarily unavailable. Please try again later.';
  }
  return 'Something went wrong. Please try again.';
}