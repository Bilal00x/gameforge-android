import type { FastifyInstance, FastifyRequest } from 'fastify';
import Anthropic from '@anthropic-ai/sdk';
import type { Config } from '../config.js';
import { bearerToken, type Authenticator } from '../auth.js';
import type { ChatModel } from '../anthropic.js';
import type { QuotaService } from '../quota.js';
import type { SlidingWindowLimiter } from '../rateLimit.js';
import { dailyTokenLimit } from '../plans.js';
import { ChatRequestSchema } from '../schemas.js';
import { SYSTEM_PROMPT } from '../prompts/system.js';
import { HttpError } from '../errors.js';
import { formatSse } from '../sse.js';

export interface ChatDeps {
  config: Config;
  auth: Authenticator;
  model: ChatModel;
  quota: QuotaService;
  userLimiter: SlidingWindowLimiter;
}

export async function registerChatRoutes(app: FastifyInstance, deps: ChatDeps): Promise<void> {
  const { config, auth, model, quota, userLimiter } = deps;

  /** Auth first, then the per-user rate limit, so limits are keyed by real user IDs. */
  const requireUser = async (request: FastifyRequest): Promise<void> => {
    const token = bearerToken(request.headers.authorization);
    if (!token) throw new HttpError(401, 'unauthorized', 'Missing bearer token.');

    const user = await auth.verify(token);
    if (!user) throw new HttpError(401, 'unauthorized', 'Invalid or expired session.');

    const waitSeconds = userLimiter.take(user.id);
    if (waitSeconds !== null) {
      throw new HttpError(429, 'rate_limited', 'Too many requests. Please wait a moment.', waitSeconds);
    }
    request.user = user;
  };

  app.get('/v1/usage', { preHandler: requireUser }, async (request) => {
    const user = request.user!;
    return quota.status(user.id, dailyTokenLimit(user.plan, config));
  });

  app.post('/v1/chat/stream', { preHandler: requireUser }, async (request, reply) => {
    const user = request.user!;
    const limit = dailyTokenLimit(user.plan, config);

    await quota.assertAvailable(user.id, limit);

    const parsed = ChatRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      const message = parsed.error.issues
        .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
        .join('; ');
      throw new HttpError(400, 'invalid_request', message);
    }

    const { messages, projectSummary } = parsed.data;
    const system = projectSummary
      ? `${SYSTEM_PROMPT}\n\n<project_summary>\n${projectSummary}\n</project_summary>`
      : SYSTEM_PROMPT;

    // From here on the response is an SSE stream, so errors are sent as events.
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const abort = new AbortController();
    let finished = false;
    res.on('close', () => {
      if (!finished) abort.abort(); // client went away: stop paying for generation
    });

    const send = (event: string, data: unknown): void => {
      if (!res.writableEnded) res.write(formatSse(event, data));
    };

    send('start', { model: config.ANTHROPIC_MODEL });

    try {
      const result = await model.stream(
        { system, messages, signal: abort.signal },
        (text) => send('delta', { text }),
      );
      finished = true;

      await quota.record(user.id, result.inputTokens + result.outputTokens);
      send('done', {
        stopReason: result.stopReason,
        usage: { inputTokens: result.inputTokens, outputTokens: result.outputTokens },
        quota: await quota.status(user.id, limit),
      });
    } catch (err) {
      if (abort.signal.aborted) {
        // Partial output from an aborted stream is not billed, a known simplification.
        request.log.info('client disconnected mid-stream');
      } else {
        request.log.error({ err }, 'chat stream failed');
        const { code, message } = describeUpstreamError(err);
        send('error', { code, message });
      }
    } finally {
      finished = true;
      res.end();
    }
  });
}

function describeUpstreamError(err: unknown): { code: string; message: string } {
  if (err instanceof Anthropic.RateLimitError) {
    return { code: 'upstream_busy', message: 'The AI service is busy. Please try again shortly.' };
  }
  if (err instanceof Anthropic.APIError) {
    return { code: 'upstream_error', message: 'The AI service could not complete this request.' };
  }
  return { code: 'internal_error', message: 'Something went wrong. Please try again.' };
}
