export type Vec3 = [number, number, number];

export interface Body {
  id: string;
  /** Only the player is dynamic. Everything else is static and never moves on its own. */
  dynamic: boolean;
  position: Vec3;
  velocity: Vec3;
  halfSize: Vec3;
  grounded: boolean;
  /** Non-solid bodies (coins, triggers, enemies) are detected by gameplay but never block movement. Default: true. */
  solid?: boolean;
}

export interface PhysicsOptions {
  gravity: number;
}

/** Sub-steps are at most 1/120 s, so fast objects cannot pass through thin ground. */
const MAX_SUBSTEP = 1 / 120;

/**
 * Advances all bodies by dt seconds and mutates them in place.
 * Collisions are axis-aligned boxes. The smallest overlap axis decides which way to push out.
 */
export function stepWorld(bodies: Body[], dt: number, opts: PhysicsOptions): void {
  if (dt <= 0) return;
  const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
  const h = dt / steps;

  for (let s = 0; s < steps; s++) {
    for (const b of bodies) {
      if (!b.dynamic) continue;
      b.velocity[1] -= opts.gravity * h;
      b.position[0] += b.velocity[0] * h;
      b.position[1] += b.velocity[1] * h;
      b.position[2] += b.velocity[2] * h;
      b.grounded = false;
    }
    for (const b of bodies) {
      if (b.dynamic) resolveAgainstStatic(b, bodies);
    }
  }
}

function resolveAgainstStatic(b: Body, bodies: Body[]): void {
  for (const o of bodies) {
    if (o === b || o.dynamic || o.solid === false) continue;

    const dx = b.position[0] - o.position[0];
    const dy = b.position[1] - o.position[1];
    const dz = b.position[2] - o.position[2];
    const ox = b.halfSize[0] + o.halfSize[0] - Math.abs(dx);
    const oy = b.halfSize[1] + o.halfSize[1] - Math.abs(dy);
    const oz = b.halfSize[2] + o.halfSize[2] - Math.abs(dz);
    if (ox <= 0 || oy <= 0 || oz <= 0) continue;

    if (oy <= ox && oy <= oz) {
      const sign = dy >= 0 ? 1 : -1;
      b.position[1] += sign * oy;
      if (b.velocity[1] * sign < 0) b.velocity[1] = 0;
      if (sign > 0) b.grounded = true;
    } else if (ox <= oz) {
      const sign = dx >= 0 ? 1 : -1;
      b.position[0] += sign * ox;
      if (b.velocity[0] * sign < 0) b.velocity[0] = 0;
    } else {
      const sign = dz >= 0 ? 1 : -1;
      b.position[2] += sign * oz;
      if (b.velocity[2] * sign < 0) b.velocity[2] = 0;
    }
  }
}
