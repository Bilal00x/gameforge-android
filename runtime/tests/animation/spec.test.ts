import { describe, it, expect } from 'vitest';
import { parseAnimations } from '../../src/animation/spec.js';

const valid = {
  version: 1,
  clips: [
    {
      id: 'open',
      duration: 1,
      tracks: [{ target: 'door', keys: [{ t: 0, position: [0, 0, 0] }, { t: 1, position: [0, 3, 0], ease: 'easeOutCubic' }] }],
    },
  ],
  procedural: [{ kind: 'spin', target: 'coin' }],
  machines: [{ target: 'door', initial: 'closed', states: { closed: { clip: 'open' }, open: { clip: 'open' } } }],
};

describe('parseAnimations', () => {
  it('accepts a valid spec and fills in defaults', () => {
    const r = parseAnimations(valid);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.spec.clips[0]!.loop).toBe(false);
      expect(r.spec.procedural[0]).toMatchObject({ kind: 'spin', axis: 'y', speed: 1 });
      expect(r.spec.machines[0]!.crossfade).toBe(0.2);
    }
  });

  it('rejects keys that are not sorted by time', () => {
    const bad = structuredClone(valid);
    bad.clips[0]!.tracks[0]!.keys = [{ t: 1, position: [0, 0, 0] }, { t: 0.5, position: [0, 1, 0] }] as never;
    expect(parseAnimations(bad).ok).toBe(false);
  });

  it('rejects a key later than the clip duration', () => {
    const bad = structuredClone(valid);
    bad.clips[0]!.tracks[0]!.keys.push({ t: 5, position: [0, 0, 0] } as never);
    expect(parseAnimations(bad).ok).toBe(false);
  });

  it('rejects a key with no channel', () => {
    const bad = structuredClone(valid);
    bad.clips[0]!.tracks[0]!.keys[0] = { t: 0 } as never;
    expect(parseAnimations(bad).ok).toBe(false);
  });

  it('rejects an unknown easing name', () => {
    const bad = structuredClone(valid);
    bad.clips[0]!.tracks[0]!.keys[1]!.ease = 'easeWobble' as never;
    expect(parseAnimations(bad).ok).toBe(false);
  });

  it('rejects an unknown procedural kind', () => {
    expect(parseAnimations({ version: 1, procedural: [{ kind: 'teleport', target: 'x' }] }).ok).toBe(false);
  });

  it('rejects a machine whose initial state does not exist', () => {
    const bad = structuredClone(valid);
    bad.machines[0]!.initial = 'missing';
    expect(parseAnimations(bad).ok).toBe(false);
  });

  it('rejects a state that points to an unknown clip', () => {
    const bad = structuredClone(valid);
    bad.machines[0]!.states.closed!.clip = 'ghost';
    const r = parseAnimations(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toMatch(/unknown clip/);
  });

  it('rejects two machines on the same target', () => {
    const bad = structuredClone(valid);
    bad.machines.push(structuredClone(bad.machines[0]!));
    expect(parseAnimations(bad).ok).toBe(false);
  });

  it('rejects duplicate clip ids', () => {
    const bad = structuredClone(valid);
    bad.clips.push(structuredClone(bad.clips[0]!));
    expect(parseAnimations(bad).ok).toBe(false);
  });
});
