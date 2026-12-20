import { describe, it, expect } from 'vitest';
import { parseGameplay, validateGameplayTargets } from '../../src/gameplay/spec.js';

const base = {
  version: 1,
  enemies: [{ target: 'slime', patrol: [[0, 0, 0], [5, 0, 0]] }],
  collectibles: [{ target: 'coin1', value: 10 }],
  triggers: [{ id: 'goal', target: 'flag', actions: [{ type: 'win' }] }],
};

describe('parseGameplay', () => {
  it('accepts a valid rule set and fills in defaults', () => {
    const r = parseGameplay(base);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.spec.maxHealth).toBe(3);
      expect(r.spec.lives).toBe(1);
      expect(r.spec.goal).toBe('either');
      expect(r.spec.enemies[0]).toMatchObject({ damage: 1, speed: 2, aggroRange: 6, leash: 12 });
      expect(r.spec.triggers[0]!.once).toBe(true);
    }
  });

  it('rejects collectAll with no collectibles', () => {
    expect(parseGameplay({ version: 1, goal: 'collectAll' }).ok).toBe(false);
  });

  it('rejects trigger goal without a win action', () => {
    expect(parseGameplay({ version: 1, goal: 'trigger', triggers: [{ id: 't', target: 'a', actions: [{ type: 'sound', name: 'hi' }] }] }).ok).toBe(false);
  });

  it('rejects leash smaller than aggroRange', () => {
    expect(parseGameplay({ version: 1, enemies: [{ target: 'e', aggroRange: 10, leash: 5 }] }).ok).toBe(false);
  });

  it('rejects duplicate trigger ids', () => {
    const t = { id: 'same', target: 'a', actions: [{ type: 'win' }] };
    expect(parseGameplay({ version: 1, triggers: [t, { ...t, target: 'b' }] }).ok).toBe(false);
  });

  it('rejects an unknown action type', () => {
    expect(parseGameplay({ version: 1, triggers: [{ id: 't', target: 'a', actions: [{ type: 'explode' }] }] }).ok).toBe(false);
  });

  it('rejects an unknown power-up kind', () => {
    expect(parseGameplay({ version: 1, powerups: [{ target: 'p', kind: 'jetpack' }] }).ok).toBe(false);
  });
});

describe('validateGameplayTargets', () => {
  it('reports rule targets that are not scene entities', () => {
    const r = parseGameplay(base);
    if (!r.ok) throw new Error('setup');
    const errors = validateGameplayTargets(r.spec, new Set(['slime', 'coin1']));
    expect(errors.join(' ')).toMatch(/flag/);
    expect(errors).toHaveLength(1);
  });
});
