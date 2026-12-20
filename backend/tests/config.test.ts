import { describe, it, expect } from 'vitest';
import { loadConfig } from '../src/config.js';
import { testEnv } from './helpers.js';

describe('loadConfig', () => {
  it('defaults to local mode bound to 127.0.0.1', () => {
    const cfg = loadConfig(testEnv);
    expect(cfg.AUTH_MODE).toBe('local');
    expect(cfg.HOST).toBe('127.0.0.1');
    expect(cfg.FREE_DAILY_TOKENS).toBe(100);
    expect(cfg.ANTHROPIC_MODEL).toBe('claude-sonnet-5-5');
  });

  it('requires a local token of at least 16 characters', () => {
    expect(() => loadConfig({ ...testEnv, LOCAL_API_TOKEN: 'short' })).toThrow(/LOCAL_API_TOKEN/);
    const { LOCAL_API_TOKEN: _omit, ...rest } = testEnv;
    expect(() => loadConfig(rest)).toThrow(/LOCAL_API_TOKEN/);
  });

  it('fails fast when the Anthropic key is missing', () => {
    const { ANTHROPIC_API_KEY: _omit, ...rest } = testEnv;
    expect(() => loadConfig(rest)).toThrow(/ANTHROPIC_API_KEY/);
  });

  it('cloud mode needs Supabase settings', () => {
    const { SUPABASE_URL: _u, ...rest } = testEnv as typeof testEnv & { SUPABASE_URL?: string };
    expect(() => loadConfig({ ...rest, AUTH_MODE: 'supabase', SUPABASE_SERVICE_ROLE_KEY: 'k' })).toThrow(/SUPABASE_URL/);
  });

  it('cloud mode requires DATABASE_URL in production', () => {
    const cloud = {
      ...testEnv,
      AUTH_MODE: 'supabase',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'k',
      NODE_ENV: 'production',
    };
    expect(() => loadConfig(cloud)).toThrow(/DATABASE_URL/);
  });
});
