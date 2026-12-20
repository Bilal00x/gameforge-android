import type { Vec3 } from '../physics.js';

/** Fixed-capacity particle pool. Dead particles are replaced by the last alive one, so no allocations happen per frame. */
export class ParticleSystem {
  readonly positions: Float32Array;
  readonly colors: Float32Array;
  private readonly velocities: Float32Array;
  private readonly life: Float32Array;
  count = 0;

  constructor(
    readonly capacity = 400,
    private readonly gravity = 9.8,
  ) {
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
  }

  /** Emits up to n particles from origin. Returns how many were actually added. */
  emit(
    origin: Vec3,
    n: number,
    color: Vec3,
    speed: number,
    lifeSeconds: number,
    random: () => number = Math.random,
  ): number {
    let added = 0;
    for (let k = 0; k < n && this.count < this.capacity; k++) {
      const i = this.count++;
      this.positions[i * 3] = origin[0];
      this.positions[i * 3 + 1] = origin[1];
      this.positions[i * 3 + 2] = origin[2];
      this.velocities[i * 3] = (random() * 2 - 1) * speed;
      this.velocities[i * 3 + 1] = random() * speed * 1.2;
      this.velocities[i * 3 + 2] = (random() * 2 - 1) * speed;
      this.colors[i * 3] = color[0];
      this.colors[i * 3 + 1] = color[1];
      this.colors[i * 3 + 2] = color[2];
      this.life[i] = lifeSeconds * (0.6 + 0.4 * random());
      added++;
    }
    return added;
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.count) {
      this.life[i]! -= dt;
      if (this.life[i]! <= 0) {
        this.swap(i, this.count - 1);
        this.count--;
        continue;
      }
      this.velocities[i * 3 + 1] -= this.gravity * dt;
      for (let a = 0; a < 3; a++) {
        this.positions[i * 3 + a]! += this.velocities[i * 3 + a]! * dt;
      }
      i++;
    }
  }

  private swap(a: number, b: number): void {
    if (a === b) return;
    for (let k = 0; k < 3; k++) {
      this.swapValues(this.positions, a * 3 + k, b * 3 + k);
      this.swapValues(this.velocities, a * 3 + k, b * 3 + k);
      this.swapValues(this.colors, a * 3 + k, b * 3 + k);
    }
    this.swapValues(this.life, a, b);
  }

  private swapValues(arr: Float32Array, i: number, j: number): void {
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
}
