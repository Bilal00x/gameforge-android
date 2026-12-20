import type { Scene } from './spec.js';
import type { Body, Vec3 } from './physics.js';

export interface Input {
  /** -1 (left) to 1 (right) */
  x: number;
  /** -1 (back) to 1 (forward) */
  y: number;
}

export function toBodies(scene: Scene): Body[] {
  return scene.entities.map((e) => ({
    id: e.id,
    dynamic: e.role === 'player',
    position: [...e.position] as Vec3,
    velocity: [0, 0, 0] as Vec3,
    halfSize: [e.size[0] / 2, e.size[1] / 2, e.size[2] / 2] as Vec3,
    grounded: false,
  }));
}

export function findPlayer(bodies: Body[]): Body | undefined {
  return bodies.find((b) => b.dynamic);
}

/** Forward on the joystick (positive y) moves toward -z, the default "into the screen" direction. */
export function applyInput(player: Body, input: Input, speed: number): void {
  player.velocity[0] = input.x * speed;
  player.velocity[2] = -input.y * speed;
}

export function tryJump(player: Body, jumpSpeed: number): boolean {
  if (!player.grounded) return false;
  player.velocity[1] = jumpSpeed;
  player.grounded = false;
  return true;
}
