import { describe, it, expect } from 'vitest';
import { Animator, validateAnimationTargets } from '../../src/animation/animator.js';
import { parseAnimations } from '../../src/animation/spec.js';
import type { Vec3 } from '../../src/physics.js';

function spec(raw: unknown) {
  const r = parseAnimations(raw);
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.spec;
}

const doorSpec = () =>
  spec({
    version: 1,
    clips: [
      { id: 'rest', duration: 1, tracks: [] },
      {
        id: 'rise',
        duration: 1,
        tracks: [{ target: 'door', keys: [{ t: 0, position: [0, 0, 0] }, { t: 1, position: [0, 3, 0] }] }],
      },
    ],
    machines: [
      { target: 'door', initial: 'closed', crossfade: 0, states: { closed: { clip: 'rest' }, open: { clip: 'rise' } } },
    ],
  });

describe('Animator', () => {
  it('keeps the base position while the initial state holds still', () => {
    const bases = new Map<string, Vec3>([['door', [4, 0, 2]]]);
    const a = new Animator(doorSpec(), bases);
    const pose = a.update(0.1, 0.1).get('door')!;
    expect(pose.position).toEqual([4, 0, 2]);
  });

  it('moves along the keyframes after a state change', () => {
    const bases = new Map<string, Vec3>([['door', [0, 0, 0]]]);
    const a = new Animator(doorSpec(), bases);
    expect(a.setState('door', 'open')).toBe(true);
    const pose = a.update(0.5, 0.5).get('door')!;
    expect(pose.position[1]).toBeCloseTo(1.5);
  });

  it('rejects unknown targets and states', () => {
    const a = new Animator(doorSpec(), new Map());
    expect(a.setState('ghost', 'open')).toBe(false);
    expect(a.setState('door', 'constructor')).toBe(false);
    expect(a.setState('door', 'flying')).toBe(false);
  });

  it('makes an animated entity bob without any state machine', () => {
    const s = spec({ version: 1, procedural: [{ kind: 'bob', target: 'platform', amplitude: 1, frequency: 0.25 }] });
    const a = new Animator(s, new Map<string, Vec3>([['platform', [0, 5, 0]]]));
    const pose = a.update(0, 1).get('platform')!;
    expect(pose.position[1]).toBeCloseTo(6);
  });

  it('leaves entities with no animation out of the result', () => {
    const a = new Animator(doorSpec(), new Map<string, Vec3>([['door', [0, 0, 0]]]));
    expect(a.update(0.1, 0.1).has('ground')).toBe(false);
  });
});

describe('validateAnimationTargets', () => {
  it('reports targets that are not entities in the scene', () => {
    const s = spec({
      version: 1,
      procedural: [{ kind: 'spin', target: 'ghost' }],
      clips: [{ id: 'c', duration: 1, tracks: [{ target: 'phantom', keys: [{ t: 0, scale: [1, 1, 1] }] }] }],
    });
    const errors = validateAnimationTargets(s, new Set(['door']));
    expect(errors.join(' ')).toMatch(/ghost/);
    expect(errors.join(' ')).toMatch(/phantom/);
  });

  it('accepts targets that exist', () => {
    const s = spec({ version: 1, procedural: [{ kind: 'spin', target: 'door' }] });
    expect(validateAnimationTargets(s, new Set(['door']))).toEqual([]);
  });
});
