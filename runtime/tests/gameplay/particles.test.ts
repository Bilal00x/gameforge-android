import { describe, it, expect } from 'vitest';
import { ParticleSystem } from '../../src/gameplay/particles.js';

const half = () => 0.5;

describe('ParticleSystem', () => {
  it('emits particles at the origin and respects capacity', () => {
    const ps = new ParticleSystem(5, 0);
    expect(ps.emit([1, 2, 3], 10, [1, 0, 0], 1, 1, half)).toBe(5);
    expect(ps.count).toBe(5);
    expect(ps.positions[0]).toBe(1);
    expect(ps.positions[1]).toBe(2);
  });

  it('removes particles after their life ends', () => {
    const ps = new ParticleSystem(10, 0);
    ps.emit([0, 0, 0], 3, [1, 1, 1], 0, 0.5, half);
    ps.update(10);
    expect(ps.count).toBe(0);
  });

  it('pulls particles down with gravity', () => {
    const ps = new ParticleSystem(10, 10);
    ps.emit([0, 5, 0], 1, [1, 1, 1], 0, 5, half);
    const startY = ps.positions[1]!;
    ps.update(0.1);
    expect(ps.positions[1]).toBeLessThan(startY);
  });

  it('keeps the remaining particles intact when others die', () => {
    const ps = new ParticleSystem(10, 0);
    ps.emit([0, 0, 0], 1, [1, 0, 0], 0, 0.1, half);
    ps.emit([7, 0, 0], 1, [0, 1, 0], 0, 5, half);
    ps.update(0.5);
    expect(ps.count).toBe(1);
    expect(ps.positions[0]).toBeCloseTo(7);
    expect(ps.colors[1]).toBeCloseTo(1);
  });
});
