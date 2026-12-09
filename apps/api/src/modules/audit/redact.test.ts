import { describe, expect, it } from 'vitest';
import { redactForAudit } from './redact.js';

describe('redactForAudit', () => {
  it('redacts api keys and bearer tokens', () => {
    const input =
      'team hr ska_abcd1234_abcdefghijklmnopqrstuvwxyz Bearer eyJhbGciOiJIUzI1NiJ9.abc.def';
    const out = redactForAudit(input)!;
    expect(out).not.toContain('ska_abcd1234');
    expect(out).not.toContain('eyJhbGci');
    expect(out).toContain('[REDACTED_KEY]');
  });
});