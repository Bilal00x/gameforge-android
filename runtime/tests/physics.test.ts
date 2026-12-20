import { describe, it, expect } from 'vitest';
import { stepWorld, type Body } from '../src/physics.js';

const ground = (): Body => ({
  id: 'ground',
  dynamic: false,
  position: [0, -0.5, 0],
  velocity: [0, 0, 0],
  halfSize: [20, 0.5, 20],
  grounded: false,
});

const player = (y: number, extra: Partial<Body> = {}): Body => ({
  id: 'player',
  dynamic: true,
  position: [0, y, 0],
  velocity: [0, 0, 0],
  halfSize: [0.5, 0.5, 0.5],
  grounded: false,
  ...extra,
});

const GRAVITY = { gravity: 20 };

describe('stepWorld', () => {
  it('lets the player fall and rest on top of the ground', () => {
    const bodies = [ground(), player(5)];
    for (let i = 0; i < 300; i++) stepWorld(bodies, 1 / 60, GRAVITY);
    const p = bodies[1]!;
    expect(p.position[1]).toBeCloseTo(0.5, 2);
    expect(p.grounded).toBe(true);
    expect(p.velocity[1]).toBe(0);
  });

  it('does not tunnel through thin ground at high speed', () => {
    const bodies = [ground(), player(2, { velocity: [0, -200, 0] })];
    stepWorld(bodies, 1 / 60, GRAVITY);
    const p = bodies[1]!;
    expect(p.position[1]).toBeGreaterThanOrEqual(0.5 - 1e-6);
    expect(p.grounded).toBe(true);
  });

  it('never moves static bodies', () => {
    const bodies = [ground(), player(5)];
    const before = [...bodies[0]!.position];
    for (let i = 0; i < 60; i++) stepWorld(bodies, 1 / 60, GRAVITY);
    expect(bodies[0]!.position).toEqual(before);
  });

  it('stops the player at a wall instead of letting it pass through', () => {
    const wall: Body = {
      id: 'wall',
      dynamic: false,
      position: [3, 1, 0],
      velocity: [0, 0, 0],
      halfSize: [0.5, 1, 5],
      grounded: false,
    };
    const bodies = [ground(), wall, player(0.5, { velocity: [10, 0, 0] })];
    for (let i = 0; i < 120; i++) stepWorld(bodies, 1 / 60, { gravity: 0 });
    const p = bodies[2]!;
    expect(p.position[0]).toBeLessThanOrEqual(3 - 0.5 - 0.5 + 1e-6);
  });

  it('does nothing when dt is zero or negative', () => {
    const bodies = [ground(), player(5)];
    stepWorld(bodies, 0, GRAVITY);
    stepWorld(bodies, -1, GRAVITY);
    expect(bodies[1]!.position[1]).toBe(5);
  });
});
