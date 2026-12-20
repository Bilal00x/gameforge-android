import { Pool } from 'pg';
import { loadConfig } from './config.js';
import { createLocalAuthenticator, createSupabaseAuthenticator, type Authenticator } from './auth.js';
import { AnthropicChatModel } from './anthropic.js';
import { MemoryUsageStore, PgUsageStore, QuotaService } from './quota.js';
import { SlidingWindowLimiter } from './rateLimit.js';
import { buildServer } from './server.js';

async function main(): Promise<void> {
  const config = loadConfig();

  // Postgres quotas only apply in cloud mode. Local mode keeps quotas in memory.
  const pool =
    config.AUTH_MODE === 'supabase' && config.DATABASE_URL
      ? new Pool({ connectionString: config.DATABASE_URL, max: 10 })
      : null;
  const usageStore = pool ? new PgUsageStore(pool) : new MemoryUsageStore();
  if (!pool) console.warn('Quotas are kept in memory and reset when the server restarts.');

  const auth: Authenticator =
    config.AUTH_MODE === 'local'
      ? createLocalAuthenticator(config.LOCAL_API_TOKEN!)
      : createSupabaseAuthenticator(config.SUPABASE_URL!, config.SUPABASE_SERVICE_ROLE_KEY!);

  const userLimiter = new SlidingWindowLimiter(config.RATE_LIMIT_PER_MINUTE, 60_000);
  const ipLimiter = new SlidingWindowLimiter(config.IP_RATE_LIMIT_PER_MINUTE, 60_000);

  const app = await buildServer(
    {
      config,
      auth,
      model: new AnthropicChatModel(config.ANTHROPIC_API_KEY, config.ANTHROPIC_MODEL, config.ANTHROPIC_MAX_TOKENS),
      quota: new QuotaService(usageStore),
      userLimiter,
      ipLimiter,
      runtimePath: config.RUNTIME_FILE,
    },
    { logLevel: config.LOG_LEVEL },
  );

  const sweeper = setInterval(() => {
    userLimiter.sweep();
    ipLimiter.sweep();
  }, 60_000);
  sweeper.unref();

  await app.listen({ port: config.PORT, host: config.HOST });
  app.log.info({ host: config.HOST, port: config.PORT, auth: config.AUTH_MODE }, 'proxy listening');

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, 'shutting down');
    clearInterval(sweeper);
    await app.close();
    await pool?.end();
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
