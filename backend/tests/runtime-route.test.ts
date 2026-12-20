import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../src/server.js';
import { loadConfig } from '../src/config.js';
import { MemoryUsageStore, QuotaService } from '../src/quota.js';
import { SlidingWindowLimiter } from '../src/rateLimit.js';
import { fakeAuth, FakeModel, testEnv } from './helpers.js';

const apps: FastifyInstance[] = [];
const dirs: string[] = [];
afterEach(async () => {
  while (apps.length) await apps.pop()!.close();
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

async function app(runtimePath?: string) {
  const config = loadConfig(testEnv);
  const server = await buildServer(
    {
      config,
      auth: fakeAuth,
      model: new FakeModel(),
      quota: new QuotaService(new MemoryUsageStore()),
      userLimiter: new SlidingWindowLimiter(20, 60_000),
      ipLimiter: new SlidingWindowLimiter(1000, 60_000),
      runtimePath,
    },
    { logger: false },
  );
  apps.push(server);
  return server;
}

describe('GET /runtime', () => {
  it('serves the runtime HTML when the file exists', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gf-runtime-'));
    dirs.push(dir);
    const file = join(dir, 'runtime.html');
    writeFileSync(file, '<html>GameForge runtime</html>');

    const res = await (await app(file)).inject({ method: 'GET', url: '/runtime' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('GameForge runtime');
  });

  it('returns a clear 404 when the file is missing', async () => {
    const res = await (await app('/nonexistent/runtime.html')).inject({ method: 'GET', url: '/runtime' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.message).toMatch(/runtime\/dist\/index\.html/);
  });

  it('does not require the token', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gf-runtime-'));
    dirs.push(dir);
    const file = join(dir, 'runtime.html');
    writeFileSync(file, 'ok');
    const res = await (await app(file)).inject({ method: 'GET', url: '/runtime' });
    expect(res.statusCode).toBe(200);
  });
});
