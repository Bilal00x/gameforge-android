import { describe, it, expect } from 'vitest';
import { parseScene } from '../src/spec.js';

const entity = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  shape: 'box',
  position: [0, 0, 0],
  ...extra,
});

describe('parseScene', () => {
  it('fills in defaults for a minimal scene', () => {
    const r = parseScene({ version: 1, entities: [entity('ground', { role: 'ground' })] });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.scene.camera.mode).toBe('thirdPerson');
      expect(r.scene.physics.gravity).toBe(20);
      expect(r.scene.entities[0]!.size).toEqual([1, 1, 1]);
      expect(r.scene.entities[0]!.color).toBe('#8888aa');
    }
  });

  it('rejects an unsupported version', () => {
    expect(parseScene({ version: 2, entities: [] }).ok).toBe(false);
  });

  it('rejects duplicate entity ids', () => {
    const r = parseScene({ version: 1, entities: [entity('a'), entity('a')] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toMatch(/duplicate/);
  });

  it('allows at most one player', () => {
    const r = parseScene({
      version: 1,
      entities: [entity('p1', { role: 'player' }), entity('p2', { role: 'player' })],
    });
    expect(r.ok).toBe(false);
  });

  it('rejects a bad color and a zero size', () => {
    expect(parseScene({ version: 1, entities: [entity('a', { color: 'red' })] }).ok).toBe(false);
    expect(parseScene({ version: 1, entities: [entity('a', { size: [0, 1, 1] })] }).ok).toBe(false);
  });

  it('rejects ids with unsafe characters', () => {
    expect(parseScene({ version: 1, entities: [entity('../x')] }).ok).toBe(false);
  });

  it('rejects more than the entity limit', () => {
    const many = Array.from({ length: 501 }, (_, i) => entity(`e${i}`));
    expect(parseScene({ version: 1, entities: many }).ok).toBe(false);
  });

  it('rejects an unknown shape', () => {
    expect(parseScene({ version: 1, entities: [entity('a', { shape: 'pyramid' })] }).ok).toBe(false);
  });
});
