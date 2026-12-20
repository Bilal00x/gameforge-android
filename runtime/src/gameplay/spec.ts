import { z } from 'zod';

export const GAMEPLAY_LIMITS = {
  maxEnemies: 100,
  maxCollectibles: 200,
  maxTriggers: 100,
  maxPowerups: 50,
  maxPatrol: 10,
  maxActions: 10,
} as const;

const Id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, 'letters, digits, _ or - only, up to 40 characters');
const Name = z.string().regex(/^[a-z0-9_]{1,30}$/, 'lowercase letters, digits or _, up to 30 characters');
const Vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

/** What a trigger does when the player enters it. */
export const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('win') }),
  z.object({ type: z.literal('lose') }),
  z.object({ type: z.literal('checkpoint') }),
  z.object({ type: z.literal('message'), text: z.string().min(1).max(200) }),
  z.object({ type: z.literal('sound'), name: Name }),
  z.object({ type: z.literal('animationState'), target: Id, state: Name }),
  z.object({ type: z.literal('heal'), amount: z.number().int().min(1).max(10) }),
  z.object({ type: z.literal('damage'), amount: z.number().int().min(1).max(10) }),
]);

const EnemySchema = z
  .object({
    target: Id,
    damage: z.number().int().min(1).max(5).default(1),
    speed: z.number().min(0).max(20).default(2),
    aggroRange: z.number().min(0).max(50).default(6),
    leash: z.number().min(0).max(100).default(12),
    patrol: z.array(Vec3).max(GAMEPLAY_LIMITS.maxPatrol).default([]),
  })
  .superRefine((e, ctx) => {
    if (e.leash < e.aggroRange) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['leash'], message: 'leash must be at least aggroRange' });
    }
  });

const CollectibleSchema = z.object({
  target: Id,
  value: z.number().int().min(0).max(1000).default(10),
});

const TriggerSchema = z.object({
  id: Id,
  target: Id,
  once: z.boolean().default(true),
  actions: z.array(ActionSchema).min(1).max(GAMEPLAY_LIMITS.maxActions),
});

const PowerupSchema = z.object({
  target: Id,
  kind: z.enum(['speed', 'shield']),
  seconds: z.number().min(0.5).max(60).default(5),
  multiplier: z.number().min(1).max(3).default(1.5),
});

export const GameplaySchema = z
  .object({
    version: z.literal(1),
    maxHealth: z.number().int().min(1).max(20).default(3),
    /** Total lives. With 1 life, the first death ends the game. */
    lives: z.number().int().min(1).max(9).default(1),
    invulnerableSeconds: z.number().min(0).max(10).default(1),
    /** 0 means no time limit. */
    timeLimit: z.number().min(0).max(3600).default(0),
    goal: z.enum(['collectAll', 'trigger', 'either']).default('either'),
    enemies: z.array(EnemySchema).max(GAMEPLAY_LIMITS.maxEnemies).default([]),
    collectibles: z.array(CollectibleSchema).max(GAMEPLAY_LIMITS.maxCollectibles).default([]),
    triggers: z.array(TriggerSchema).max(GAMEPLAY_LIMITS.maxTriggers).default([]),
    powerups: z.array(PowerupSchema).max(GAMEPLAY_LIMITS.maxPowerups).default([]),
  })
  .superRefine((g, ctx) => {
    const triggerIds = new Set<string>();
    g.triggers.forEach((t, i) => {
      if (triggerIds.has(t.id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['triggers', i, 'id'], message: `duplicate trigger id "${t.id}"` });
      }
      triggerIds.add(t.id);
    });

    const hasWinTrigger = g.triggers.some((t) => t.actions.some((a) => a.type === 'win'));
    if (g.goal === 'collectAll' && g.collectibles.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['goal'], message: 'goal "collectAll" needs at least one collectible' });
    }
    if (g.goal === 'trigger' && !hasWinTrigger) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['goal'], message: 'goal "trigger" needs a trigger with a win action' });
    }
  });

export type Gameplay = z.infer<typeof GameplaySchema>;
export type Action = z.infer<typeof ActionSchema>;

export type GameplayResult = { ok: true; spec: Gameplay } | { ok: false; errors: string[] };

export function parseGameplay(input: unknown): GameplayResult {
  const result = GameplaySchema.safeParse(input);
  if (result.success) return { ok: true, spec: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((i) => `${i.path.join('.') || 'gameplay'}: ${i.message}`),
  };
}

/** Checks that every entity the rules refer to exists in the scene. */
export function validateGameplayTargets(spec: Gameplay, entityIds: Set<string>): string[] {
  const errors: string[] = [];
  const check = (kind: string, target: string): void => {
    if (!entityIds.has(target)) errors.push(`${kind} "${target}" is not an entity in the scene`);
  };
  spec.enemies.forEach((e) => check('enemy', e.target));
  spec.collectibles.forEach((c) => check('collectible', c.target));
  spec.triggers.forEach((t) => check('trigger', t.target));
  spec.powerups.forEach((p) => check('powerup', p.target));
  return errors;
}
