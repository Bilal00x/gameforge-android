import { describe, it, expect } from 'vitest';
import { sampleChannel } from '../../src/animation/keyframes.js';
import type { Key } from '../../src/animation/spec.js';

const line: Key[] = [
  { t: 0, position: [0, 0, 0] },
  { t: 2, position: [10, 0, 0] },
];

describe('sampleChannel', () => {
  it('interpolates linearly between keys', () => {
    expect(sampleChannel(line, 'position', 1, 2, false)).toEqual([5, 0, 0]);
  });

  it('holds the first and last values outside the range (no loop)', () => {
    expect(sampleChannel(line, 'position', -1, 2, false)).toEqual([0, 0, 0]);
    expect(sampleChannel(line, 'position', 5, 2, false)).toEqual([10, 0, 0]);
  });

  it('wraps time when looping', () => {
    expect(sampleChannel(line, 'position', 3, 2, true)?.[0]).toBeCloseTo(5);
  });

  it('returns undefined when no key defines the channel', () => {
    expect(sampleChannel(line, 'scale', 1, 2, false)).toBeUndefined();
  });

  it('applies the easing of the key that starts the segment', () => {
    const eased: Key[] = [
      { t: 0, position: [0, 0, 0], ease: 'easeInQuad' },
      { t: 2, position: [10, 0, 0] },
    ];
    expect(sampleChannel(eased, 'position', 1, 2, false)?.[0]).toBeCloseTo(2.5);
  });

  it('ignores keys that define other channels', () => {
    const mixed: Key[] = [
      { t: 0, position: [0, 0, 0] },
      { t: 1, scale: [2, 2, 2] },
      { t: 2, position: [10, 0, 0] },
    ];
    expect(sampleChannel(mixed, 'position', 1, 2, false)?.[0]).toBeCloseTo(5);
  });
});
