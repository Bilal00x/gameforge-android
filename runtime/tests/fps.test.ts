import { describe, it, expect } from 'vitest';
import { FpsCounter } from '../src/fps.js';

describe('FpsCounter', () => {
  it('reports about 60 FPS once a second has passed at 60 frames per second', () => {
    const counter = new FpsCounter();
    const reports: number[] = [];
    for (let i = 0; i < 130; i++) {
      const fps = counter.frame(1 / 60);
      if (fps !== null) reports.push(fps);
    }
    expect(reports.length).toBeGreaterThanOrEqual(2);
    for (const r of reports) expect(Math.abs(r - 60)).toBeLessThan(1);
  });

  it('returns null until a full second has passed', () => {
    const counter = new FpsCounter();
    for (let i = 0; i < 10; i++) expect(counter.frame(1 / 60)).toBeNull();
  });
});
