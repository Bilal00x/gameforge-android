import { z } from 'zod';
import type { Tier } from './quality.js';
import type { GameEvent, Hud } from './gameplay/engine.js';

/** Messages from Flutter to the runtime, sent as JSON strings through runJavaScript. */
const InboundSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('loadScene'), scene: z.unknown() }),
  z.object({ type: z.literal('loadAssets'), assets: z.record(z.string(), z.string()) }),
  z.object({ type: z.literal('loadAnimations'), animations: z.unknown() }),
  z.object({ type: z.literal('loadGameplay'), gameplay: z.unknown() }),
  z.object({
    type: z.literal('setAnimationState'),
    target: z.string().min(1).max(40),
    state: z.string().min(1).max(30),
  }),
  z.object({ type: z.literal('setQuality'), tier: z.enum(['low', 'medium', 'high']) }),
  z.object({ type: z.literal('setDebug'), enabled: z.boolean() }),
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('resume') }),
  z.object({
    type: z.literal('input'),
    x: z.number().min(-1).max(1),
    y: z.number().min(-1).max(1),
    jump: z.boolean().optional(),
  }),
]);

export type Inbound = z.infer<typeof InboundSchema>;

/** Messages from the runtime to Flutter, received through the GameForge JavaScript channel. */
export type Outbound =
  | { type: 'ready' }
  | { type: 'sceneLoaded'; entities: number }
  | { type: 'animationsLoaded'; clips: number; machines: number; procedural: number }
  | { type: 'gameplayLoaded'; enemies: number; collectibles: number; triggers: number; powerups: number }
  | { type: 'gameEvent'; event: GameEvent }
  | { type: 'hud'; hud: Hud }
  | { type: 'fps'; value: number; tier: Tier }
  | { type: 'qualityChanged'; tier: Tier }
  | { type: 'error'; message: string; stack?: string };

export type InboundResult = { ok: true; message: Inbound } | { ok: false; error: string };

export function parseInbound(raw: string): InboundResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'message is not valid JSON' };
  }
  const result = InboundSchema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    return { ok: false, error: first ? `${first.path.join('.') || 'message'}: ${first.message}` : 'invalid message' };
  }
  return { ok: true, message: result.data };
}
