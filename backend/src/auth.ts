import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { resolvePlan, type Plan } from './plans.js';

export interface AuthedUser {
  id: string;
  plan: Plan;
}

export interface Authenticator {
  /** Returns the user for a valid token, or null. */
  verify(token: string): Promise<AuthedUser | null>;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthedUser;
  }
}

/** Fixed ID for the single local user. Quotas are keyed by it. */
export const LOCAL_USER_ID = '00000000-0000-4000-8000-000000000001';

export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1]! : null;
}

/**
 * Local mode: the phone or PC owner holds one secret token. The comparison is
 * constant-time so the token cannot be guessed byte by byte from response timing.
 */
export function createLocalAuthenticator(expectedToken: string): Authenticator {
  const expected = Buffer.from(expectedToken, 'utf8');
  return {
    async verify(token: string): Promise<AuthedUser | null> {
      const given = Buffer.from(token, 'utf8');
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
      return { id: LOCAL_USER_ID, plan: 'pro' };
    },
  };
}

/**
 * Cloud mode: validates tokens with Supabase Auth on the server, so revoked or
 * expired sessions are rejected. The service role key never leaves the backend.
 */
export function createSupabaseAuthenticator(url: string, serviceRoleKey: string): Authenticator {
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async verify(token: string): Promise<AuthedUser | null> {
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return null;
      return { id: data.user.id, plan: resolvePlan(data.user.app_metadata) };
    },
  };
}
