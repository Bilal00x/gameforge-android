import { z } from 'zod';

export const LIMITS = { maxEntities: 500, maxSize: 100 } as const;

const Vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a hex color like #ff8800');

export const EntitySchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, 'letters, digits, _ or - only, up to 40 characters'),
  shape: z.enum(['box', 'sphere', 'model']),
  role: z.enum(['player', 'ground', 'obstacle', 'collectible', 'decor']).default('decor'),
  position: Vec3,
  size: Vec3.default([1, 1, 1]),
  color: Hex.default('#8888aa'),
  /** Asset id of an imported .glb file. Required for shape "model". */
  asset: z.string().regex(/^[a-z0-9_]{1,30}$/, 'lowercase letters, digits or _, up to 30 characters').optional(),
});

/**
 * The scene is data, not code. The AI describes a scene with this schema, and the runtime
 * builds it. Generated game code never runs inside the app, which keeps the sandbox simple.
 */
export const SceneSchema = z
  .object({
    version: z.literal(1),
    camera: z
      .object({
        mode: z.enum(['thirdPerson', 'firstPerson']).default('thirdPerson'),
        distance: z.number().min(2).max(40).default(8),
      })
      .default({}),
    sky: z
      .object({ top: Hex.default('#1d2b4a'), bottom: Hex.default('#0b0d14') })
      .default({}),
    light: z
      .object({
        ambient: z.number().min(0).max(2).default(0.6),
        sunIntensity: z.number().min(0).max(3).default(1.2),
      })
      .default({}),
    physics: z
      .object({
        gravity: z.number().min(0).max(60).default(20),
        playerSpeed: z.number().min(0).max(30).default(6),
        jumpSpeed: z.number().min(0).max(40).default(9),
      })
      .default({}),
    entities: z.array(EntitySchema).max(LIMITS.maxEntities).default([]),
  })
  .superRefine((scene, ctx) => {
    const seen = new Set<string>();
    let players = 0;
    scene.entities.forEach((e, i) => {
      if (seen.has(e.id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['entities', i, 'id'], message: `duplicate id "${e.id}"` });
      }
      seen.add(e.id);
      if (e.shape === 'model' && !e.asset) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['entities', i, 'asset'], message: 'shape "model" needs an asset id' });
      }
      if (e.role === 'player') players += 1;
      if (e.size.some((s) => s <= 0 || s > LIMITS.maxSize)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['entities', i, 'size'],
          message: `each size value must be above 0 and at most ${LIMITS.maxSize}`,
        });
      }
    });
    if (players > 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['entities'], message: 'at most one player entity' });
    }
  });

export type Scene = z.infer<typeof SceneSchema>;
export type Entity = z.infer<typeof EntitySchema>;

export type SceneResult = { ok: true; scene: Scene } | { ok: false; errors: string[] };

export function parseScene(input: unknown): SceneResult {
  const result = SceneSchema.safeParse(input);
  if (result.success) return { ok: true, scene: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((i) => `${i.path.join('.') || 'scene'}: ${i.message}`),
  };
}
