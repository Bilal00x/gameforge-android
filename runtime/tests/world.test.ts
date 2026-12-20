import { describe, it, expect } from 'vitest';
import { applyInput, tryJump, toBodies, findPlayer } from '../src/world.js';
import { parseScene } from '../src/spec.js';
import type { Body } from '../src/physics.js';

const body = (grounded: boolean): Body => ({
  id: 'p',
  dynamic: true,
  position: [0, 0, 0],
  velocity: [0, 0, 0],
  halfSize: [0.5, 0.5, 0.5],
  grounded,
});

describe('toBodies', () => {
  it('makes only the player dynamic and halves sizes into half extents', () => {
    const parsed = parseScene({
      version: 1,
      entities: [
        { id: 'ground', shape: 'box', role: 'ground', position: [0, 0, 0], size: [10, 1, 10] },
        { id: 'hero', shape: 'sphere', role: 'player', position: [0, 3, 0], size: [1, 2, 1] },
      ],
    });
    if (!parsed.ok) throw new Error('scene should be valid');
    const bodies = toBodies(parsed.scene);
    expect(bodies[0]!.dynamic).toBe(false);
    expect(bodies[0]!.halfSize).toEqual([5, 0.5, 5]);
    expect(bodies[1]!.dynamic).toBe(true);
    expect(findPlayer(bodies)?.id).toBe('hero');
  });
});

describe('applyInput', () => {
  it('moves forward (negative z) when the joystick is pushed up', () => {
    const p = body(true);
    applyInput(p, { x: 0, y: 1 }, 6);
    expect(p.velocity).toEqual([0, 0, -6]);
  });

  it('moves right with positive x', () => {
    const p = body(true);
    applyInput(p, { x: 0.5, y: 0 }, 6);
    expect(p.velocity[0]).toBeCloseTo(3);
  });
});

describe('tryJump', () => {
  it('jumps only when grounded', () => {
    const grounded = body(true);
    expect(tryJump(grounded, 9)).toBe(true);
    expect(grounded.velocity[1]).toBe(9);
    expect(grounded.grounded).toBe(false);

    const airborne = body(false);
    expect(tryJump(airborne, 9)).toBe(false);
    expect(airborne.velocity[1]).toBe(0);
  });
});
