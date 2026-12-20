import Fastify, { type FastifyInstance } from 'fastify';
import { readFile } from 'node:fs/promises';
import { HttpError } from './errors.js';
import { registerChatRoutes, type ChatDeps } from './routes/chat.js';
import type { SlidingWindowLimiter } from './rateLimit.js';

export interface ServerDeps extends ChatDeps {
  /** Per-IP limit that also covers unauthenticated traffic. */
  ipLimiter: SlidingWindowLimiter;
  /** Path to the built runtime HTML, served at GET /runtime. */
  runtimePath?: string;
}

export interface ServerOptions {
  logLevel?: string;
  /** Pass false in tests to silence logs. */
  logger?: boolean;
}

export async function buildServer(deps: ServerDeps, options: ServerOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      options.logger === false
        ? false
        : { level: options.logLevel ?? 'info', redact: ['req.headers.authorization'] },
    bodyLimit: 256 * 1024,
  });

  app.addHook('onRequest', async (request) => {
    if (request.url === '/health') return;
    const waitSeconds = deps.ipLimiter.take(request.ip);
    if (waitSeconds !== null) {
      throw new HttpError(429, 'rate_limited', 'Too many requests from this network.', waitSeconds);
    }
  });

  app.get('/health', async () => ({ status: 'ok' }));

  app.setErrorHandler((err, request, reply) => {
    if (reply.sent) return;

    if (err instanceof HttpError) {
      if (err.retryAfterSeconds !== undefined) {
        reply.header('Retry-After', String(err.retryAfterSeconds));
      }
      return reply.status(err.status).send({ error: { code: err.code, message: err.message } });
    }

    const statusCode = (err as { statusCode?: number }).statusCode;
    if (statusCode && statusCode >= 400 && statusCode < 500) {
      return reply.status(statusCode).send({ error: { code: 'bad_request', message: (err as Error).message } });
    }

    request.log.error({ err }, 'unhandled error');
    return reply.status(500).send({ error: { code: 'internal_error', message: 'Unexpected server error.' } });
  });

  /** Serves the 3D runtime page to the WebView. Local only, since the server binds to 127.0.0.1 by default. */
  app.get('/runtime', async (_request, reply) => {
    if (!deps.runtimePath) {
      reply.status(404);
      return { error: { code: 'not_found', message: 'runtime is not configured' } };
    }
    try {
      const html = await readFile(deps.runtimePath, 'utf8');
      reply.header('Content-Type', 'text/html; charset=utf-8');
      reply.header('Cache-Control', 'no-cache');
      return html;
    } catch {
      reply.status(404);
      return {
        error: {
          code: 'not_found',
          message: `runtime file missing at ${deps.runtimePath}. Copy runtime/dist/index.html there.`,
        },
      };
    }
  });

  await registerChatRoutes(app, deps);
  await app.ready();
  return app;
}
