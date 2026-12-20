import { describe, it, expect } from 'vitest';
import { stepEnemy, type EnemyRuntime } from '../../src/gameplay/enemy.js';
import type { Vec3 } from '../../src/physics.js';

const enemy = (over: Partial<EnemyRuntime> = {}): EnemyRuntime => ({
  speed: 2,
  aggroRange: 5,
  leash: 10,
  patrol: [],
  waypoint: 0,
  chasing: false,
  ...over,
});

describe('stepEnemy', () => {
  it('moves toward the current waypoint', () => {
    const e = enemy({ patrol: [[10, 0, 0]] });
    const next = stepEnemy(e, [0, 0, 0], [-50, 0, -50], 1);
    expect(next[0]).toBeCloseTo(2);
    expect(next[2]).toBeCloseTo(0);
  });

  it('switches to the next waypoint on arrival', () => {
    const e = enemy({ patrol: [[0, 0, 0], [4, 0, 0]] });
    stepEnemy(e, [0, 0, 0], [-50, 0, -50], 0.01);
    expect(e.waypoint).toBe(1);
  });

  it('starts chasing when the player is within aggro range', () => {
    const e = enemy();
    stepEnemy(e, [0, 0, 0], [3, 0, 0], 0.1);
    expect(e.chasing).toBe(true);
  });

  it('ignores a player outside aggro range', () => {
    const e = enemy({ patrol: [[0, 0, 0]] });
    stepEnemy(e, [0, 0, 0], [30, 0, 0], 0.1);
    expect(e.chasing).toBe(false);
  });

  it('gives up the chase beyond leash range', () => {
    const e = enemy({ chasing: true });
    stepEnemy(e, [0, 0, 0], [20, 0, 0], 0.1);
    expect(e.chasing).toBe(false);
  });

  it('never overshoots its goal', () => {
    const e = enemy({ speed: 100, chasing: true });
    const next = stepEnemy(e, [0, 0, 0], [1, 0, 0], 1);
    expect(next[0]).toBeCloseTo(1);
  });

  it('keeps its height', () => {
    const e = enemy({ chasing: true });
    const pos: Vec3 = [0, 3, 0];
    expect(stepEnemy(e, pos, [4, 0, 0], 0.1)[1]).toBe(3);
  });

  it('stays still with no patrol route and no target in range', () => {
    const e = enemy();
    expect(stepEnemy(e, [1, 0, 1], [30, 0, 30], 1)).toEqual([1, 0, 1]);
  });
});
