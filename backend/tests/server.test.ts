import { describe, it, expect, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../src/server.js';
import { loadConfig } from '../src/config.js';
import { MemoryUsageStore, QuotaService } from '../src/quota.js';
import { SlidingWindowLimiter } from '../src/rateLimit.js';
import { fakeAuth, FakeModel, VALID_TOKEN, USER_ID, testEnv } from './helpers.js';

const apps: FastifyInstance[] = [];
afterEach(async () => {
  while (apps.length) await apps.pop()!.close();
});

async function setup(model = new FakeModel()) {
  const config = loadConfig(testEnv);
  const quota = new QuotaService(new MemoryUsageStore());
  const app = await buildServer(
    {
      config,
      auth: fakeAuth,
      model,
      quota,
      userLimiter: new SlidingWindowLimiter(20, 60_000),
      ipLimiter: new SlidingWindowLimiter(1000, 60_000),
    },
    { logger: false },
  );
  apps.push(app);
  return { app, quota, model };
}

const validBody = { messages: [{ role: 'user', content: 'make a platformer' }] };

describe('auth', () => {
  it('rejects requests without a token', async () => {
    const { app } = await setup();
    const res = await app.inject({ method: 'POST', url: '/v1/chat/stream', payload: validBody });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('unauthorized');
  });

  it('rejects an invalid token', async () => {
    const { app } = await setup();
    const res = await app.inject({
      method: 'POST',
      url: '/v1/chat/stream',
      headers: { authorization: 'Bearer wrong' },
      payload: validBody,
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('validation and quotas', () => {
  it('returns 400 for an invalid conversation', async () => {
    const { app } = await setup();
    const res = await app.inject({
      method: 'POST',
      url: '/v1/chat/stream',
      headers: { authorization: `Bearer ${VALID_TOKEN}` },
      payload: { messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hey' }] },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('invalid_request');
  });

  it('returns 429 with Retry-After once the daily quota is spent', async () => {
    const { app, quota } = await setup();
    await quota.record(USER_ID, 100);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/chat/stream',
      headers: { authorization: `Bearer ${VALID_TOKEN}` },
      payload: validBody,
    });
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe('quota_exceeded');
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('reports usage at GET /v1/usage', async () => {
    const { app } = await setup();
    const res = await app.inject({
      method: 'GET',
      url: '/v1/usage',
      headers: { authorization: `Bearer ${VALID_TOKEN}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ used: 0, limit: 100, remaining: 100 });
  });
});

describe('streaming', () => {
  it('streams deltas, records usage, and sends the project summary to the model', async () => {
    const { app, quota, model } = await setup();
    const base = await app.listen({ port: 0, host: '127.0.0.1' });

    const res = await fetch(`${base}/v1/chat/stream`, {
      method: 'POST',
      headers: { authorization: `Bearer ${VALID_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ...validBody, projectSummary: 'Platformer with double jump' }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const text = await res.text();
    expect(text).toContain('event: start');
    expect(text).toContain('event: delta\ndata: {"text":"Hello"}');
    expect(text).toContain('event: done');

    expect(model.calls[0]!.system).toContain('<project_summary>');
    expect((await quota.status(USER_ID, 100)).used).toBe(50);
  });
});
