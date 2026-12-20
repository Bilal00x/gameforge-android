import type { Vec3 } from '../physics.js';
import type { Procedural } from './spec.js';

export interface Pose {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

const AXIS = { x: 0, y: 1, z: 2 } as const;
const TAU = Math.PI * 2;

/** Adds one procedural effect to a pose at absolute time t in seconds. */
export function applyProcedural(effect: Procedural, pose: Pose, t: number): void {
  switch (effect.kind) {
    case 'spin':
      pose.rotation[AXIS[effect.axis]] += effect.speed * t;
      break;
    case 'sway':
      pose.rotation[AXIS[effect.axis]] += effect.amplitude * Math.sin(TAU * effect.frequency * t);
      break;
    case 'bob':
      pose.position[AXIS[effect.axis]] += effect.amplitude * Math.sin(TAU * effect.frequency * t);
      break;
    case 'pulse': {
      const s = 1 + effect.amplitude * Math.sin(TAU * effect.frequency * t);
      pose.scale = [pose.scale[0] * s, pose.scale[1] * s, pose.scale[2] * s];
      break;
    }
    case 'shake': {
      const decay = effect.duration > 0 ? Math.max(0, 1 - t / effect.duration) : 1;
      for (let i = 0; i < 3; i++) {
        pose.position[i] += effect.amplitude * decay * Math.sin(TAU * effect.frequency * t + i * 1.7);
      }
      break;
    }
  }
}
