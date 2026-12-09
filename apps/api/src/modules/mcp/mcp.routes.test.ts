import '../../config/loadDotenv.js';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadConfig } from '../../config/env.js';

describe('MCP HTTP route', () => {
  it('returns 401 without credentials', async () => {
    const app = createApp(loadConfig(process.env));
    const res = await request(app).post('/mcp').send({ jsonrpc: '2.0', id: 1, method: 'ping' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid or missing credentials.');
  });
});