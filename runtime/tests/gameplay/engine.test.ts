import { describe, it, expect } from 'vitest';
import { GameplayEngine } from '../../src/gameplay/engine.js';
import { parseGameplay } from '../../src/gameplay/spec.js';
import type { Body } from '../../src/physics.js';

const box = (id: string, x: number, y = 0, z = 0, dynamic = false, half: [number, number, number] = [0.5, 0.5, 0.5]): Body => ({
  id,
  dynamic,
  position: [x, y, z],
  velocity: [0, 0, 0],
  halfSize: half,
  grounded: false,
});

function build(raw: Record<string, unknown>, bodies: Body[]) {
  const r = parseGameplay({ version: 1, ...raw });
  if (!r.ok) throw new Error(r.errors.join('; '));
  return new GameplayEngine(r.spec, bodies);
}

describe('GameplayEngine: items and goals', () => {
  it('collects a coin, adds its score, and wins when all coins are taken', () => {
    const player = box('hero', 0, 0, 0, true);
    const coin = box('coin', 0.2);
    const engine = build({ collectibles: [{ target: 'coin', value: 10 }], goal: 'collectAll' }, [player, coin]);
    const events = engine.tick(0.016);
    expect(engine.score).toBe(10);
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['collect', 'score', 'win']));
    expect(engine.status).toBe('won');
  });

  it('does not collect a coin that is far away', () => {
    const engine = build({ collectibles: [{ target: 'coin', value: 10 }] }, [box('hero', 0, 0, 0, true), box('coin', 10)]);
    engine.tick(0.016);
    expect(engine.score).toBe(0);
  });

  it('makes gameplay items non-solid so they never block the player', () => {
    const coin = box('coin', 0);
    build({ collectibles: [{ target: 'coin', value: 1 }] }, [box('hero', 0, 0, 0, true), coin]);
    expect(coin.solid).toBe(false);
  });
});

describe('GameplayEngine: health and lives', () => {
  it('takes damage from an enemy on contact, then ignores it while invulnerable', () => {
    const player = box('hero', 0, 0, 0, true);
    const slime = box('slime', 0);
    const engine = build({ maxHealth: 3, invulnerableSeconds: 1, enemies: [{ target: 'slime', damage: 1, speed: 0 }] }, [player, slime]);
    engine.tick(0.1);
    expect(engine.health).toBe(2);
    engine.tick(0.1);
    expect(engine.health).toBe(2);
    for (let i = 0; i < 12; i++) engine.tick(0.1);
    expect(engine.health).toBe(1);
  });

  it('loses the game when health reaches zero with one life', () => {
    const engine = build({ maxHealth: 1, enemies: [{ target: 'slime', speed: 0 }] }, [box('hero', 0, 0, 0, true), box('slime', 0)]);
    const events = engine.tick(0.1);
    expect(engine.status).toBe('lost');
    expect(events).toContainEqual({ type: 'lose', reason: 'health' });
  });

  it('respawns at the start with full health when lives remain', () => {
    const player = box('hero', 4, 0, 0, true);
    const engine = build({ maxHealth: 1, lives: 2, enemies: [{ target: 'slime', speed: 0 }] }, [player, box('slime', 4)]);
    const events = engine.tick(0.1);
    expect(engine.status).toBe('playing');
    expect(engine.lives).toBe(1);
    expect(engine.health).toBe(1);
    expect(events).toContainEqual({ type: 'respawn', lives: 1 });
    expect(player.position).toEqual([4, 0, 0]);
  });

  it('respawns at the last checkpoint instead of the start', () => {
    const player = box('hero', 0, 0, 0, true);
    const engine = build(
      {
        maxHealth: 1,
        lives: 2,
        invulnerableSeconds: 0,
        triggers: [{ id: 'cp', target: 'flag', actions: [{ type: 'checkpoint' }] }],
        enemies: [{ target: 'slime', speed: 0 }],
      },
      [player, box('flag', 5), box('slime', 20)],
    );
    player.position = [5, 0, 0];
    engine.tick(0.01);
    expect(engine.checkpoint).toEqual([5, 0, 0]);

    player.position = [20, 0, 0];
    engine.tick(0.01);
    expect(player.position).toEqual([5, 0, 0]);
  });

  it('caps healing at the maximum', () => {
    const player = box('hero', 0, 0, 0, true);
    const engine = build({ maxHealth: 3, triggers: [{ id: 'h', target: 'pad', actions: [{ type: 'heal', amount: 5 }] }] }, [player, box('pad', 0)]);
    engine.health = 1;
    engine.tick(0.01);
    expect(engine.health).toBe(3);
  });
});

describe('GameplayEngine: power-ups', () => {
  it('a shield blocks damage while it is active', () => {
    const player = box('hero', 0, 0, 0, true);
    const engine = build(
      { maxHealth: 3, powerups: [{ target: 'orb', kind: 'shield', seconds: 2 }], enemies: [{ target: 'slime', speed: 0 }] },
      [player, box('orb', 5), box('slime', 0)],
    );
    player.position = [5, 0, 0];
    engine.tick(0.01);
    expect(engine.hasEffect('shield')).toBe(true);

    player.position = [0, 0, 0];
    engine.tick(0.01);
    expect(engine.health).toBe(3);
  });

  it('a speed boost raises the multiplier and expires', () => {
    const player = box('hero', 0, 0, 0, true);
    const engine = build({ powerups: [{ target: 'bolt', kind: 'speed', seconds: 1, multiplier: 2 }] }, [player, box('bolt', 0)]);
    expect(engine.speedMultiplier()).toBe(1);
    engine.tick(0.01);
    expect(engine.speedMultiplier()).toBe(2);
    for (let i = 0; i < 120; i++) engine.tick(0.01);
    expect(engine.speedMultiplier()).toBe(1);
  });
});

describe('GameplayEngine: triggers, timer and goals', () => {
  it('fires a once-trigger only the first time', () => {
    const player = box('hero', 0, 0, 0, true);
    const engine = build({ triggers: [{ id: 'msg', target: 'zone', actions: [{ type: 'message', text: 'hi' }] }] }, [player, box('zone', 0)]);
    const first = engine.tick(0.01).filter((e) => e.type === 'message');
    expect(first).toHaveLength(1);

    player.position = [20, 0, 0];
    engine.tick(0.01);
    player.position = [0, 0, 0];
    expect(engine.tick(0.01).filter((e) => e.type === 'message')).toHaveLength(0);
  });

  it('fires a repeating trigger every time the player re-enters', () => {
    const player = box('hero', 0, 0, 0, true);
    const engine = build(
      { triggers: [{ id: 'snd', target: 'zone', once: false, actions: [{ type: 'sound', name: 'beep' }] }] },
      [player, box('zone', 0)],
    );
    engine.tick(0.01);
    player.position = [20, 0, 0];
    engine.tick(0.01);
    player.position = [0, 0, 0];
    expect(engine.tick(0.01).filter((e) => e.type === 'sound')).toHaveLength(1);
  });

  it('a win trigger ends the game', () => {
    const engine = build(
      { goal: 'trigger', triggers: [{ id: 'exit', target: 'flag', actions: [{ type: 'win' }] }] },
      [box('hero', 0, 0, 0, true), box('flag', 0)],
    );
    engine.tick(0.01);
    expect(engine.status).toBe('won');
  });

  it('loses when the timer runs out', () => {
    const engine = build({ timeLimit: 1 }, [box('hero', 0, 0, 0, true)]);
    const events = engine.tick(1.5);
    expect(engine.status).toBe('lost');
    expect(events).toContainEqual({ type: 'lose', reason: 'timeout' });
  });

  it('stops reporting events once the game is over', () => {
    const engine = build({ timeLimit: 1 }, [box('hero', 0, 0, 0, true)]);
    engine.tick(2);
    expect(engine.tick(1)).toEqual([]);
  });
});
