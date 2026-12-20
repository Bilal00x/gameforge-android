import { describe, it, expect } from 'vitest';
import { MemoryUsageStore, QuotaService } from '../src/quota.js';

const at = (iso: string) => () => new Date(iso);

describe('QuotaService', () => {
  it('reports remaining tokens and resets at the next UTC midnight', async () => {
    const quota = new QuotaService(new MemoryUsageStore(), at('2026-12-19T10:00:00Z'));
    await quota.record('u1', 30);
    const status = await quota.status('u1', 100);
    expect(status).toMatchObject({ used: 30, limit: 100, remaining: 70 });
    expect(status.resetsAt).toBe('2026-12-20T00:00:00.000Z');
  });

  it('throws a 429 with a retry time when the quota is exhausted', async () => {
    const quota = new QuotaService(new MemoryUsageStore(), at('2026-12-19T10:00:00Z'));
    await quota.record('u1', 100);
    await expect(quota.assertAvailable('u1', 100)).rejects.toMatchObject({
      status: 429,
      code: 'quota_exceeded',
      retryAfterSeconds: 50_400, // 14 hours until midnight UTC
    });
  });

  it('keeps users separate', async () => {
    const quota = new QuotaService(new MemoryUsageStore(), at('2026-12-19T10:00:00Z'));
    await quota.record('alice', 100);
    const bob = await quota.status('bob', 100);
    expect(bob.used).toBe(0);
  });
});
