import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseScene } from '../src/spec.js';
import { parseAnimations, } from '../src/animation/spec.js';
import { validateAnimationTargets } from '../src/animation/animator.js';
import { parseGameplay, validateGameplayTargets } from '../src/gameplay/spec.js';

/** The examples the system prompt describes must pass the real runtime schemas. */
const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const load = (name: string): unknown => JSON.parse(readFileSync(join(dir, name), 'utf8'));

describe('contract examples', () => {
  const scene = load('scene.json');

  it('scene example is valid', () => {
    const r = parseScene(scene);
    expect(r.ok, r.ok ? '' : r.errors.join('; ')).toBe(true);
  });

  it('animations example is valid and points at real entities', () => {
    const r = parseAnimations(load('animations.json'));
    expect(r.ok, r.ok ? '' : r.errors.join('; ')).toBe(true);
    if (r.ok) {
      const ids = new Set((parseScene(scene) as { scene: { entities: { id: string }[] } }).scene.entities.map((e) => e.id));
      expect(validateAnimationTargets(r.spec, ids)).toEqual([]);
    }
  });

  it('gameplay example is valid and points at real entities', () => {
    const r = parseGameplay(load('gameplay.json'));
    expect(r.ok, r.ok ? '' : r.errors.join('; ')).toBe(true);
    if (r.ok) {
      const ids = new Set((parseScene(scene) as { scene: { entities: { id: string }[] } }).scene.entities.map((e) => e.id));
      expect(validateGameplayTargets(r.spec, ids)).toEqual([]);
    }
  });
});
