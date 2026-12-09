import { describe, expect, it } from 'vitest';
import { hashApiKeySecret, parseRawApiKey } from './keys.service.js';

describe('api key helpers', () => {
  it('parses valid ska key format', () => {
    const parsed = parseRawApiKey('ska_a1b2c3d4_supersecretpartxxxxxxxx');
    expect(parsed?.prefix).toBe('a1b2c3d4');
    expect(parsed?.secret).toBe('supersecretpartxxxxxxxx');
  });

  it('rejects malformed keys', () => {
    expect(parseRawApiKey('bad')).toBeNull();
    expect(parseRawApiKey('ska_short_x')).toBeNull();
  });

  it('hashes deterministically with pepper', () => {
    const a = hashApiKeySecret('secret', 'pepper-value-must-be-32-chars-ok');
    const b = hashApiKeySecret('secret', 'pepper-value-must-be-32-chars-ok');
    expect(a.equals(b)).toBe(true);
  });
});