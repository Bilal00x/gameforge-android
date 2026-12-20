import type { Vec3 } from '../physics.js';
import { StateMachine, type StateWeight } from './blend.js';
import { sampleClipChannel, type Channel } from './keyframes.js';
import { applyProcedural, type Pose } from './procedural.js';
import type { AnimationsSpec, Clip, Machine } from './spec.js';

export type { Pose } from './procedural.js';

interface MachineEntry {
  machine: StateMachine;
  def: Machine;
}

interface Part {
  weight: number;
  time: number;
  clip: Clip | undefined;
}

/** Checks that every target named in the animations exists in the scene. */
export function validateAnimationTargets(spec: AnimationsSpec, entityIds: Set<string>): string[] {
  const errors: string[] = [];
  for (const m of spec.machines) {
    if (!entityIds.has(m.target)) errors.push(`machine target "${m.target}" is not an entity in the scene`);
  }
  for (const p of spec.procedural) {
    if (!entityIds.has(p.target)) errors.push(`procedural target "${p.target}" is not an entity in the scene`);
  }
  for (const c of spec.clips) {
    for (const tr of c.tracks) {
      if (!entityIds.has(tr.target)) {
        errors.push(`clip "${c.id}" targets "${tr.target}", which is not an entity in the scene`);
      }
    }
  }
  return errors;
}

function blend(parts: Part[], channel: Channel, target: string, fallback: Vec3): Vec3 {
  const out: Vec3 = [0, 0, 0];
  for (const p of parts) {
    const sample = (p.clip ? sampleClipChannel(p.clip, target, channel, p.time) : undefined) ?? fallback;
    out[0] += p.weight * sample[0];
    out[1] += p.weight * sample[1];
    out[2] += p.weight * sample[2];
  }
  return out;
}

/**
 * Computes a pose for every animated entity each frame.
 * Keyframe clips are blended by state machines, then procedural effects are added on top.
 * Animated static bodies also move, so collisions follow the animation.
 */
export class Animator {
  private readonly clips = new Map<string, Clip>();
  private readonly machines = new Map<string, MachineEntry>();

  constructor(
    private readonly spec: AnimationsSpec,
    private readonly bases: Map<string, Vec3>,
  ) {
    for (const c of spec.clips) this.clips.set(c.id, c);
    for (const m of spec.machines) {
      this.machines.set(m.target, { machine: new StateMachine(m.initial, m.crossfade), def: m });
    }
  }

  /** Switches an entity's state machine. Returns false for an unknown target or state. */
  setState(target: string, state: string): boolean {
    const entry = this.machines.get(target);
    if (!entry || !Object.hasOwn(entry.def.states, state)) return false;
    return entry.machine.set(state);
  }

  update(dt: number, time: number): Map<string, Pose> {
    for (const entry of this.machines.values()) entry.machine.update(dt);

    const targets = new Set<string>([...this.machines.keys(), ...this.spec.procedural.map((p) => p.target)]);
    const poses = new Map<string, Pose>();

    for (const target of targets) {
      const base = this.bases.get(target) ?? [0, 0, 0];
      const pose: Pose = { position: [...base] as Vec3, rotation: [0, 0, 0], scale: [1, 1, 1] };

      const entry = this.machines.get(target);
      if (entry) {
        const parts = entry.machine.weights().map((w: StateWeight) => ({
          weight: w.weight,
          time: w.time,
          clip: this.clips.get(entry.def.states[w.state]!.clip),
        }));
        pose.position = blend(parts, 'position', target, base);
        pose.rotation = blend(parts, 'rotation', target, [0, 0, 0]);
        pose.scale = blend(parts, 'scale', target, [1, 1, 1]);
      }

      for (const effect of this.spec.procedural) {
        if (effect.target === target) applyProcedural(effect, pose, time);
      }
      poses.set(target, pose);
    }
    return poses;
  }
}
