import type { Pool } from 'pg';
import { HttpError } from './errors.js';

export interface UsageStore {
  get(userId: string, day: string): Promise<number>;
  add(userId: string, day: string, tokens: number): Promise<number>;
}

export class MemoryUsageStore implements UsageStore {
  private readonly rows = new Map<string, number>();

  private key(userId: string, day: string): string {
    return `${userId}|${day}`;
  }

  async get(userId: string, day: string): Promise<number> {
    return this.rows.get(this.key(userId, day)) ?? 0;
  }

  async add(userId: string, day: string, tokens: number): Promise<number> {
    const k = this.key(userId, day);
    const next = (this.rows.get(k) ?? 0) + tokens;
    this.rows.set(k, next);
    return next;
  }
}

export class PgUsageStore implements UsageStore {
  constructor(private readonly pool: Pool) {}

  async get(userId: string, day: string): Promise<number> {
    const { rows } = await this.pool.query<{ tokens: string }>(
      'select tokens from public.token_usage where user_id = $1 and usage_date = $2',
      [userId, day],
    );
    return rows[0] ? Number(rows[0].tokens) : 0;
  }

  async add(userId: string, day: string, tokens: number): Promise<number> {
    const { rows } = await this.pool.query<{ tokens: string }>(
      `insert into public.token_usage (user_id, usage_date, tokens, requests)
       values ($1, $2, $3, 1)
       on conflict (user_id, usage_date)
       do update set tokens = public.token_usage.tokens + excluded.tokens,
                     requests = public.token_usage.requests + 1,
                     updated_at = now()
       returning tokens`,
      [userId, day, tokens],
    );
    return Number(rows[0]!.tokens);
  }
}

export interface QuotaStatus {
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
}

export class QuotaService {
  constructor(
    private readonly store: UsageStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async status(userId: string, limit: number): Promise<QuotaStatus> {
    const used = await this.store.get(userId, this.day());
    return {
      used,
      limit,
      remaining: Math.max(0, limit - used),
      resetsAt: this.nextReset(),
    };
  }

  /** Throws a 429 when the user has no tokens left today (UTC). */
  async assertAvailable(userId: string, limit: number): Promise<QuotaStatus> {
    const status = await this.status(userId, limit);
    if (status.remaining <= 0) {
      const retry = Math.max(
        1,
        Math.ceil((Date.parse(status.resetsAt) - this.now().getTime()) / 1000),
      );
      throw new HttpError(
        429,
        'quota_exceeded',
        'Daily token quota reached. It resets at midnight UTC.',
        retry,
      );
    }
    return status;
  }

  async record(userId: string, tokens: number): Promise<void> {
    if (tokens > 0) await this.store.add(userId, this.day(), tokens);
  }

  private day(): string {
    return this.now().toISOString().slice(0, 10);
  }

  private nextReset(): string {
    const next = new Date(this.now().getTime());
    next.setUTCHours(24, 0, 0, 0);
    return next.toISOString();
  }
}
