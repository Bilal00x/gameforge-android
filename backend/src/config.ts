import { z } from 'zod';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().positive().default(8080),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    // local: one shared token, no cloud services (default). supabase: multi-user cloud mode.
    AUTH_MODE: z.enum(['local', 'supabase']).default('local'),
    LOCAL_API_TOKEN: z.string().min(16, 'must be at least 16 characters').optional(),

    SUPABASE_URL: z.string().url().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    DATABASE_URL: z.string().url().optional(),

    ANTHROPIC_API_KEY: z.string().min(1, 'ANTHROPIC_API_KEY is required'),
    ANTHROPIC_MODEL: z.string().min(1).default('claude-sonnet-5-5'),
    ANTHROPIC_MAX_TOKENS: z.coerce.number().int().min(256).max(8192).default(8192),

    FREE_DAILY_TOKENS: z.coerce.number().int().positive().default(200_000),
    PRO_DAILY_TOKENS: z.coerce.number().int().positive().default(3_000_000),
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(20),
    IP_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),

    /** The built 3D runtime (runtime/dist/index.html), served at GET /runtime. */
    RUNTIME_FILE: z.string().min(1).default('static/runtime.html'),
  })
  .superRefine((cfg, ctx) => {
    const need = (path: string, ok: boolean, message: string): void => {
      if (!ok) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    };

    if (cfg.AUTH_MODE === 'local') {
      need('LOCAL_API_TOKEN', Boolean(cfg.LOCAL_API_TOKEN), 'required when AUTH_MODE=local');
    } else {
      need('SUPABASE_URL', Boolean(cfg.SUPABASE_URL), 'required when AUTH_MODE=supabase');
      need('SUPABASE_SERVICE_ROLE_KEY', Boolean(cfg.SUPABASE_SERVICE_ROLE_KEY), 'required when AUTH_MODE=supabase');
      need(
        'DATABASE_URL',
        cfg.NODE_ENV !== 'production' || Boolean(cfg.DATABASE_URL),
        'required in production so quotas survive restarts',
      );
    }
  });

export type Config = z.infer<typeof EnvSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid configuration: ${issues}`);
  }
  return parsed.data;
}
