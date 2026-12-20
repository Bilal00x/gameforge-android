import type { Config } from './config.js';

export type Plan = 'free' | 'pro';

/**
 * The plan is read from app_metadata, which only the service role can write
 * (for example from a billing webhook). Clients cannot change it.
 */
export function resolvePlan(appMetadata: unknown): Plan {
  const plan = (appMetadata as { plan?: unknown } | null | undefined)?.plan;
  return plan === 'pro' ? 'pro' : 'free';
}

export function dailyTokenLimit(
  plan: Plan,
  config: Pick<Config, 'FREE_DAILY_TOKENS' | 'PRO_DAILY_TOKENS'>,
): number {
  return plan === 'pro' ? config.PRO_DAILY_TOKENS : config.FREE_DAILY_TOKENS;
}
