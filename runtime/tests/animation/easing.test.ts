import { describe, it, expect } from 'vitest';
import { EASINGS, EASE_NAMES } from '../../src/animation/easing.js';

describe('easing', () => {
  it.each(EASE_NAMES)('%s maps 0 to 0 and 1 to 1', (name) => {
    expect(EASINGS[name](0)).toBeCloseTo(0, 6);
    expect(EASINGS[name](1)).toBeCloseTo(1, 6);
  });

  it('computes known midpoints', () => {
    expect(EASINGS.easeInQuad(0.5)).toBeCloseTo(0.25);
    expect(EASINGS.easeOutQuad(0.5)).toBeCloseTo(0.75);
    expect(EASINGS.easeInOutCubic(0.5)).toBeCloseTo(0.5);
  });
});
