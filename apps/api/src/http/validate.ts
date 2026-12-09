import type { z } from 'zod';

export function strictBody<T extends z.ZodTypeAny>(
  schema: T,
  body: unknown,
): { ok: true; data: z.infer<T> } | { ok: false; message: string } {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const hasTeam = typeof body === 'object' && body !== null && 'team' in body;
    if (hasTeam) {
      return { ok: false, message: 'Unknown field: team' };
    }
    return { ok: false, message: 'Invalid request body' };
  }
  return { ok: true, data: parsed.data };
}