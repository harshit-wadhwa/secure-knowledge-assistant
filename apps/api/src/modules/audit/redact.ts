const KEY_PATTERN = /\bska_[a-zA-Z0-9_-]{10,}\b/g;
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._-]+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;

export function redactForAudit(text: string | undefined | null, maxLen = 500): string | null {
  if (!text) return null;
  let out = text.replace(KEY_PATTERN, '[REDACTED_KEY]');
  out = out.replace(BEARER_PATTERN, 'Bearer [REDACTED]');
  out = out.replace(JWT_PATTERN, '[REDACTED_JWT]');
  if (out.length > maxLen) return out.slice(0, maxLen);
  return out;
}