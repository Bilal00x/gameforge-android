import { describe, it, expect } from 'vitest';
import { StateMachine } from '../../src/animation/blend.js';

describe('StateMachine', () => {
  it('plays only the initial state at full weight', () => {
    const m = new StateMachine('closed', 0.5);
    expect(m.weights()).toEqual([{ state: 'closed', weight: 1, time: 0 }]);
  });

  it('crossfades between states and always sums weights to 1', () => {
    const m = new StateMachine('closed', 1);
    expect(m.set('open')).toBe(true);
    m.update(0.25);
    const w = m.weights();
    expect(w).toHaveLength(2);
    expect(w.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1);
    expect(w.find((x) => x.state === 'open')!.weight).toBeCloseTo(0.25);
  });

  it('ends the crossfade and keeps only the new state', () => {
    const m = new StateMachine('closed', 0.5);
    m.set('open');
    m.update(1);
    expect(m.weights()).toEqual([{ state: 'open', weight: 1, time: 1 }]);
  });

  it('switches instantly when the crossfade is zero', () => {
    const m = new StateMachine('a', 0);
    m.set('b');
    expect(m.weights()).toEqual([{ state: 'b', weight: 1, time: 0 }]);
  });

  it('ignores setting the state it is already in', () => {
    const m = new StateMachine('a', 0.2);
    expect(m.set('a')).toBe(false);
  });
});
