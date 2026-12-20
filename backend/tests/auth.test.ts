import { describe, it, expect } from 'vitest';
import { bearerToken, createLocalAuthenticator, LOCAL_USER_ID } from '../src/auth.js';

const TOKEN = 'test-local-token-0123456789';

describe('local authenticator', () => {
  const auth = createLocalAuthenticator(TOKEN);

  it('accepts the exact token and returns the local user', async () => {
    await expect(auth.verify(TOKEN)).resolves.toEqual({ id: LOCAL_USER_ID, plan: 'pro' });
  });

  it('rejects a wrong token of the same length', async () => {
    await expect(auth.verify('x'.repeat(TOKEN.length))).resolves.toBeNull();
  });

  it('rejects a token of a different length', async () => {
    await expect(auth.verify(TOKEN + 'x')).resolves.toBeNull();
    await expect(auth.verify('')).resolves.toBeNull();
  });
});

describe('bearerToken', () => {
  it('extracts the token from a Bearer header', () => {
    expect(bearerToken('Bearer abc123')).toBe('abc123');
    expect(bearerToken('bearer abc123')).toBe('abc123');
  });

  it('returns null for missing or non-Bearer headers', () => {
    expect(bearerToken(undefined)).toBeNull();
    expect(bearerToken('Basic abc123')).toBeNull();
  });
});
