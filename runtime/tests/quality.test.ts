import { describe, it, expect } from 'vitest';
import { QualityController } from '../src/quality.js';

describe('QualityController', () => {
  it('lowers quality after sustained low FPS, not after a brief dip', () => {
    const q = new QualityController('high');
    expect(q.sample(20, 1)).toBeNull();
    expect(q.sample(20, 1)).toBeNull();
    expect(q.sample(60, 1)).toBeNull(); // recovery resets the count
    expect(q.sample(20, 1)).toBeNull();
    expect(q.sample(20, 1)).toBeNull();
    expect(q.sample(20, 1)).toBe('medium');
    expect(q.current).toBe('medium');
  });

  it('never goes below low', () => {
    const q = new QualityController('low');
    for (let i = 0; i < 10; i++) expect(q.sample(10, 1)).toBeNull();
    expect(q.current).toBe('low');
  });

  it('raises quality only after sustained high FPS', () => {
    const q = new QualityController('low');
    for (let i = 0; i < 9; i++) expect(q.sample(60, 1)).toBeNull();
    expect(q.sample(60, 1)).toBe('medium');
  });

  it('never goes above high', () => {
    const q = new QualityController('high');
    for (let i = 0; i < 20; i++) expect(q.sample(60, 1)).toBeNull();
    expect(q.current).toBe('high');
  });

  it('does nothing in the middle band between the thresholds', () => {
    const q = new QualityController('medium');
    for (let i = 0; i < 30; i++) expect(q.sample(40, 1)).toBeNull();
    expect(q.current).toBe('medium');
  });

  it('forces a tier and reports a change only when it differs', () => {
    const q = new QualityController('high');
    expect(q.force('low')).toBe('low');
    expect(q.force('low')).toBeNull();
  });
});
