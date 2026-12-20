import { describe, it, expect } from 'vitest';
import { applyProcedural, type Pose } from '../../src/animation/procedural.js';
import { parseAnimations } from '../../src/animation/spec.js';
import type { Procedural } from '../../src/animation/spec.js';

const pose = (): Pose => ({ position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });

function effect(raw: Record<string, unknown>): Procedural {
  const r = parseAnimations({ version: 1, procedural: [{ target: 'x', ...raw }] });
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.spec.procedural[0]!;
}

describe('applyProcedural', () => {
  it('spins around the axis at speed * time', () => {
    const p = pose();
    applyProcedural(effect({ kind: 'spin', axis: 'y', speed: 2 }), p, 1.5);
    expect(p.rotation[1]).toBeCloseTo(3);
    expect(p.rotation[0]).toBe(0);
  });

  it('bobs within the amplitude', () => {
    for (let t = 0; t < 4; t += 0.05) {
      const p = pose();
      applyProcedural(effect({ kind: 'bob', axis: 'y', amplitude: 2, frequency: 0.5 }), p, t);
      expect(Math.abs(p.position[1])).toBeLessThanOrEqual(2 + 1e-9);
    }
  });

  it('pulses the scale around 1', () => {
    const p = pose();
    applyProcedural(effect({ kind: 'pulse', amplitude: 0.1, frequency: 1 }), p, 0.25);
    expect(p.scale[0]).toBeCloseTo(1.1);
  });

  it('fades a timed shake out completely at its duration', () => {
    const p = pose();
    applyProcedural(effect({ kind: 'shake', amplitude: 1, frequency: 10, duration: 0.5 }), p, 0.5);
    expect(p.position).toEqual([0, 0, 0]);
  });

  it('keeps a shake with no duration going', () => {
    const p = pose();
    applyProcedural(effect({ kind: 'shake', amplitude: 1, frequency: 10, duration: 0 }), p, 0.5);
    expect(p.position.some((v) => v !== 0)).toBe(true);
  });
});
