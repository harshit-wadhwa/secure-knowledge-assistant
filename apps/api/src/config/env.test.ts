import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig, resetConfigCache } from './env.js';

describe('loadConfig', () => {
  beforeEach(() => {
    resetConfigCache();
  });
  it('rejects missing DATABASE_URL', () => {
    expect(() =>
      loadConfig({
        API_KEY_PEPPER: 'a'.repeat(32),
        JWT_SECRET: 'b'.repeat(32),
      } as NodeJS.ProcessEnv),
    ).toThrow(/Invalid environment configuration/);
  });

  it('accepts minimal valid configuration', () => {
    const cfg = loadConfig({
      DATABASE_URL: 'postgres://ska:ska@localhost:5432/ska',
      API_KEY_PEPPER: 'a'.repeat(32),
      JWT_SECRET: 'b'.repeat(32),
    } as NodeJS.ProcessEnv);
    expect(cfg.PORT).toBe(4000);
    expect(cfg.EMBEDDING_DIM).toBe(768);
    expect(cfg.AGENT_MAX_REWRITES).toBe(1);
  });
});