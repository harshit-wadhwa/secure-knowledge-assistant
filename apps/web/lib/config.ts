export const SESSION_COOKIE = 'ska_session';

export function getApiInternalUrl(): string {
  const url = process.env.API_INTERNAL_URL?.trim() || 'http://localhost:4000';
  return url.replace(/\/$/, '');
}