import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseScene } from '../src/spec.js';
import { parseAnimations } from '../src/animation/spec.js';
import { parseGameplay, validateGameplayTargets } from '../src/gameplay/spec.js';
import { validateAnimationTargets } from '../src/animation/animator.js';

// The Flutter app ships these JSON files as assets. Checking them here keeps every template valid.
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../flutter-app/assets/templates');
const TEMPLATES = ['platformer', 'racing', 'arena', 'obstacles', 'openworld'];

const load = (folder: string, file: string): unknown => JSON.parse(readFileSync(resolve(root, folder, file), 'utf8'));

describe.each(TEMPLATES)('bundled template: %s', (folder) => {
  const scene = parseScene(load(folder, 'scene.json'));
  const animations = parseAnimations(load(folder, 'animations.json'));
  const gameplay = parseGameplay(load(folder, 'gameplay.json'));

  it('scene is valid', () => {
    expect(scene.ok, scene.ok ? '' : scene.errors.join('; ')).toBe(true);
  });

  it('animations are valid', () => {
    expect(animations.ok, animations.ok ? '' : animations.errors.join('; ')).toBe(true);
  });

  it('gameplay is valid', () => {
    expect(gameplay.ok, gameplay.ok ? '' : gameplay.errors.join('; ')).toBe(true);
  });

  it('every target exists in the scene', () => {
    if (!scene.ok || !animations.ok || !gameplay.ok) throw new Error('template invalid');
    const ids = new Set(scene.scene.entities.map((e) => e.id));
    expect(validateAnimationTargets(animations.spec, ids)).toEqual([]);
    expect(validateGameplayTargets(gameplay.spec, ids)).toEqual([]);
  });
});
