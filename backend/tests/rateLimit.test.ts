import { describe, it, expect } from 'vitest';
import { SlidingWindowLimiter } from '../src/rateLimit.js';

describe('SlidingWindowLimiter', () => {
  it('allows up to the limit, then blocks with a retry hint', () => {
    let t = 0;
    const limiter = new SlidingWindowLimiter(2, 60_000, () => t);
    expect(limiter.take('a')).toBeNull();
    expect(limiter.take('a')).toBeNull();
    expect(limiter.take('a')).toBe(60);
  });

  it('frees a slot once the window has passed', () => {
    let t = 0;
    const limiter = new SlidingWindowLimiter(2, 60_000, () => t);
    limiter.take('a');
    limiter.take('a');
    t = 60_000;
    expect(limiter.take('a')).toBeNull();
  });

  it('tracks keys independently', () => {
    let t = 0;
    const limiter = new SlidingWindowLimiter(1, 60_000, () => t);
    expect(limiter.take('a')).toBeNull();
    expect(limiter.take('b')).toBeNull();
    expect(limiter.take('a')).not.toBeNull();
  });

  it('sweep removes idle keys', () => {
    let t = 0;
    const limiter = new SlidingWindowLimiter(5, 1_000, () => t);
    limiter.take('a');
    limiter.take('b');
    t = 5_000;
    limiter.sweep();
    expect(limiter.size).toBe(0);
  });
});
