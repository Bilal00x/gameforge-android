import type { Vec3 } from '../physics.js';

export interface EnemyRuntime {
  speed: number;
  aggroRange: number;
  leash: number;
  patrol: Vec3[];
  waypoint: number;
  chasing: boolean;
}

const distXZ = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[2] - b[2]);

/**
 * One AI step on the ground plane. The enemy patrols between waypoints.
 * It chases the player when the player is within aggroRange, and gives up when the player
 * is beyond leash. Height (y) never changes. Returns the new position.
 */
export function stepEnemy(e: EnemyRuntime, pos: Vec3, target: Vec3, dt: number): Vec3 {
  const d = distXZ(pos, target);
  if (!e.chasing && d <= e.aggroRange) e.chasing = true;
  else if (e.chasing && d > e.leash) e.chasing = false;

  let goal: Vec3 | null = null;
  if (e.chasing) {
    goal = target;
  } else if (e.patrol.length > 0) {
    goal = e.patrol[e.waypoint % e.patrol.length]!;
    if (distXZ(pos, goal) < 0.1) {
      e.waypoint = (e.waypoint + 1) % e.patrol.length;
      goal = e.patrol[e.waypoint]!;
    }
  }

  if (goal === null || e.speed <= 0) return [...pos] as Vec3;

  const dx = goal[0] - pos[0];
  const dz = goal[2] - pos[2];
  const len = Math.hypot(dx, dz);
  const step = e.speed * dt;
  if (len === 0 || len <= step) return [goal[0], pos[1], goal[2]];
  return [pos[0] + (dx / len) * step, pos[1], pos[2] + (dz / len) * step];
}
