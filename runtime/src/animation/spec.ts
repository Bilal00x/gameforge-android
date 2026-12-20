import { z } from 'zod';
import { EASE_NAMES, type EaseName } from './easing.js';

export const ANIMATION_LIMITS = {
  maxClips: 100,
  maxTracks: 50,
  maxKeys: 200,
  maxProcedural: 200,
  maxMachines: 100,
  maxTime: 600,
} as const;

const Vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const Id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, 'letters, digits, _ or - only, up to 40 characters');
const StateName = z.string().regex(/^[a-z0-9_]{1,30}$/, 'lowercase letters, digits or _, up to 30 characters');
const Axis = z.enum(['x', 'y', 'z']).default('y');
const Ease = z.enum(EASE_NAMES as unknown as [EaseName, ...EaseName[]]);

const KeySchema = z
  .object({
    t: z.number().min(0).max(ANIMATION_LIMITS.maxTime),
    position: Vec3.optional(),
    rotation: Vec3.optional(),
    scale: Vec3.optional(),
    ease: Ease.optional(),
  })
  .refine((k) => k.position !== undefined || k.rotation !== undefined || k.scale !== undefined, {
    message: 'a key needs position, rotation or scale',
  });

const TrackSchema = z
  .object({
    target: Id,
    keys: z.array(KeySchema).min(1).max(ANIMATION_LIMITS.maxKeys),
  })
  .superRefine((track, ctx) => {
    track.keys.forEach((k, i) => {
      if (i > 0 && k.t < track.keys[i - 1]!.t) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['keys', i, 't'], message: 'keys must be sorted by time' });
      }
    });
  });

const ClipSchema = z
  .object({
    id: Id,
    duration: z.number().positive().max(ANIMATION_LIMITS.maxTime),
    loop: z.boolean().default(false),
    tracks: z.array(TrackSchema).max(ANIMATION_LIMITS.maxTracks).default([]),
  })
  .superRefine((clip, ctx) => {
    clip.tracks.forEach((track, ti) =>
      track.keys.forEach((k, ki) => {
        if (k.t > clip.duration) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['tracks', ti, 'keys', ki, 't'],
            message: 'key time is after the clip duration',
          });
        }
      }),
    );
  });

const ProceduralSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('spin'), target: Id, axis: Axis, speed: z.number().min(-20).max(20).default(1) }),
  z.object({
    kind: z.literal('bob'),
    target: Id,
    axis: Axis,
    amplitude: z.number().min(0).max(20).default(0.5),
    frequency: z.number().min(0).max(10).default(0.5),
  }),
  z.object({
    kind: z.literal('sway'),
    target: Id,
    axis: Axis,
    amplitude: z.number().min(0).max(1.6).default(0.2),
    frequency: z.number().min(0).max(10).default(0.5),
  }),
  z.object({
    kind: z.literal('pulse'),
    target: Id,
    amplitude: z.number().min(0).max(1).default(0.1),
    frequency: z.number().min(0).max(10).default(1),
  }),
  z.object({
    kind: z.literal('shake'),
    target: Id,
    amplitude: z.number().min(0).max(2).default(0.1),
    frequency: z.number().min(0).max(30).default(10),
    /** 0 means the shake never stops. Otherwise it fades out over this many seconds. */
    duration: z.number().min(0).max(60).default(0),
  }),
]);

const MachineSchema = z
  .object({
    target: Id,
    initial: StateName,
    crossfade: z.number().min(0).max(5).default(0.2),
    states: z
      .record(StateName, z.object({ clip: Id }))
      .refine((s) => Object.keys(s).length > 0, { message: 'at least one state is required' }),
  })
  .superRefine((m, ctx) => {
    if (!Object.hasOwn(m.states, m.initial)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['initial'], message: 'initial must be one of the states' });
    }
  });

export const AnimationsSchema = z
  .object({
    version: z.literal(1),
    clips: z.array(ClipSchema).max(ANIMATION_LIMITS.maxClips).default([]),
    procedural: z.array(ProceduralSchema).max(ANIMATION_LIMITS.maxProcedural).default([]),
    machines: z.array(MachineSchema).max(ANIMATION_LIMITS.maxMachines).default([]),
  })
  .superRefine((a, ctx) => {
    const clipIds = new Set<string>();
    a.clips.forEach((c, i) => {
      if (clipIds.has(c.id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['clips', i, 'id'], message: `duplicate clip id "${c.id}"` });
      }
      clipIds.add(c.id);
    });

    const machineTargets = new Set<string>();
    a.machines.forEach((m, i) => {
      if (machineTargets.has(m.target)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['machines', i, 'target'],
          message: `only one state machine per target ("${m.target}")`,
        });
      }
      machineTargets.add(m.target);

      for (const [state, def] of Object.entries(m.states)) {
        if (!clipIds.has(def.clip)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['machines', i, 'states', state, 'clip'],
            message: `unknown clip "${def.clip}"`,
          });
        }
      }
    });
  });

export type AnimationsSpec = z.infer<typeof AnimationsSchema>;
export type Clip = AnimationsSpec['clips'][number];
export type Track = Clip['tracks'][number];
export type Key = Track['keys'][number];
export type Procedural = AnimationsSpec['procedural'][number];
export type Machine = AnimationsSpec['machines'][number];

export type AnimationsResult = { ok: true; spec: AnimationsSpec } | { ok: false; errors: string[] };

export function parseAnimations(input: unknown): AnimationsResult {
  const result = AnimationsSchema.safeParse(input);
  if (result.success) return { ok: true, spec: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((i) => `${i.path.join('.') || 'animations'}: ${i.message}`),
  };
}
