import { describe, it, expect } from 'vitest';
import { joystickVector } from '../src/input.js';

describe('joystickVector', () => {
  it('returns zero inside the dead zone', () => {
    expect(joystickVector(5, 0, 100)).toEqual({ x: 0, y: 0 });
  });

  it('returns a full-strength vector at the edge of the radius', () => {
    const v = joystickVector(100, 0, 100);
    expect(v.x).toBeCloseTo(1);
    expect(v.y).toBeCloseTo(0);
  });

  it('clamps beyond the radius to strength 1', () => {
    const v = joystickVector(300, 0, 100);
    expect(v.x).toBeCloseTo(1);
  });

  it('keeps the direction of the drag', () => {
    const v = joystickVector(0, -80, 100);
    expect(v.x).toBeCloseTo(0);
    expect(v.y).toBeLessThan(0);
  });

  it('returns zero for a zero radius', () => {
    expect(joystickVector(10, 10, 0)).toEqual({ x: 0, y: 0 });
  });
});
