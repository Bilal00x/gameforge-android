import type { Body, Vec3 } from '../physics.js';
import { stepEnemy, type EnemyRuntime } from './enemy.js';
import type { Action, Gameplay } from './spec.js';

export type Status = 'playing' | 'won' | 'lost';
export type LoseReason = 'health' | 'timeout' | 'trigger';

/** Everything the engine reports. Flutter receives these, and the runtime reacts to some of them. */
export type GameEvent =
  | { type: 'collect'; target: string; value: number }
  | { type: 'score'; score: number }
  | { type: 'damage'; amount: number; health: number; source: string }
  | { type: 'heal'; amount: number; health: number }
  | { type: 'powerup'; target: string; kind: 'speed' | 'shield'; seconds: number }
  | { type: 'respawn'; lives: number }
  | { type: 'checkpoint' }
  | { type: 'trigger'; id: string }
  | { type: 'message'; text: string }
  | { type: 'sound'; name: string }
  | { type: 'animationState'; target: string; state: string }
  | { type: 'win' }
  | { type: 'lose'; reason: LoseReason };

interface Effect {
  kind: 'speed' | 'shield';
  timeLeft: number;
  multiplier: number;
}

export interface Hud {
  status: Status;
  health: number;
  maxHealth: number;
  lives: number;
  score: number;
  timeLeft: number;
  collected: number;
  collectibles: number;
}

/** Axis-aligned overlap test between two bodies. */
export function overlaps(a: Body, b: Body): boolean {
  return (
    Math.abs(a.position[0] - b.position[0]) < a.halfSize[0] + b.halfSize[0] &&
    Math.abs(a.position[1] - b.position[1]) < a.halfSize[1] + b.halfSize[1] &&
    Math.abs(a.position[2] - b.position[2]) < a.halfSize[2] + b.halfSize[2]
  );
}

/**
 * Game rules: health and lives, collecting items, enemy contact, power-ups, triggers,
 * checkpoints, the timer, and win and lose conditions.
 * It moves enemies by writing to their bodies, the same way the animator does.
 */
export class GameplayEngine {
  status: Status = 'playing';
  health: number;
  lives: number;
  score = 0;
  timeLeft: number;
  invulnerable = 0;
  checkpoint: Vec3 | null = null;
  readonly collected = new Set<string>();

  private readonly effects: Effect[] = [];
  private readonly fired = new Set<string>();
  private readonly inside = new Set<string>();
  private readonly picked = new Set<string>();
  private readonly bodyById = new Map<string, Body>();
  private readonly enemies: Array<{ body: Body; damage: number; runtime: EnemyRuntime }>;
  private readonly player: Body;
  private readonly spawn: Vec3;
  private pending: GameEvent[] = [];

  constructor(
    private readonly spec: Gameplay,
    bodies: Body[],
  ) {
    for (const b of bodies) this.bodyById.set(b.id, b);

    const player = bodies.find((b) => b.dynamic);
    if (!player) throw new Error('gameplay needs a player entity');
    this.player = player;
    this.spawn = [...player.position] as Vec3;

    this.health = spec.maxHealth;
    this.lives = spec.lives;
    this.timeLeft = spec.timeLimit;

    this.enemies = spec.enemies.map((e) => {
      const body = this.bodyById.get(e.target);
      if (!body) throw new Error(`enemy "${e.target}" is not an entity`);
      return {
        body,
        damage: e.damage,
        runtime: {
          speed: e.speed,
          aggroRange: e.aggroRange,
          leash: e.leash,
          patrol: e.patrol as Vec3[],
          waypoint: 0,
          chasing: false,
        },
      };
    });

    // Items, triggers and enemies must not block the player, so they become non-solid.
    const passive = [
      ...spec.enemies.map((e) => e.target),
      ...spec.collectibles.map((c) => c.target),
      ...spec.powerups.map((p) => p.target),
      ...spec.triggers.map((t) => t.target),
    ];
    for (const id of passive) {
      const body = this.bodyById.get(id);
      if (body) body.solid = false;
    }
  }

  /** 1 normally, or the largest active speed multiplier. */
  speedMultiplier(): number {
    let m = 1;
    for (const e of this.effects) if (e.kind === 'speed') m = Math.max(m, e.multiplier);
    return m;
  }

  hasEffect(kind: 'speed' | 'shield'): boolean {
    return this.effects.some((e) => e.kind === kind);
  }

  hud(): Hud {
    return {
      status: this.status,
      health: this.health,
      maxHealth: this.spec.maxHealth,
      lives: this.lives,
      score: this.score,
      timeLeft: this.timeLeft,
      collected: this.collected.size,
      collectibles: this.spec.collectibles.length,
    };
  }

  /** Advances the rules by dt seconds and returns the events that happened. Call after physics. */
  tick(dt: number): GameEvent[] {
    if (this.status !== 'playing') return [];

    if (this.spec.timeLimit > 0) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft === 0) this.lose('timeout');
    }

    for (const e of this.effects) e.timeLeft -= dt;
    for (let i = this.effects.length - 1; i >= 0; i--) {
      if (this.effects[i]!.timeLeft <= 0) this.effects.splice(i, 1);
    }
    this.invulnerable = Math.max(0, this.invulnerable - dt);

    this.moveEnemies(dt);
    this.checkEnemyContact();
    this.collect();
    this.pickPowerups();
    this.checkTriggers();
    this.checkGoal();

    const out = this.pending;
    this.pending = [];
    return out;
  }

  private emit(event: GameEvent): void {
    this.pending.push(event);
  }

  private moveEnemies(dt: number): void {
    const target = [...this.player.position] as Vec3;
    for (const enemy of this.enemies) {
      const next = stepEnemy(enemy.runtime, [...enemy.body.position] as Vec3, target, dt);
      enemy.body.position[0] = next[0];
      enemy.body.position[2] = next[2];
    }
  }

  private checkEnemyContact(): void {
    for (const enemy of this.enemies) {
      if (this.status !== 'playing') return;
      if (overlaps(enemy.body, this.player)) this.damage(enemy.damage, 'enemy');
    }
  }

  private collect(): void {
    for (const c of this.spec.collectibles) {
      if (this.status !== 'playing') return;
      if (this.collected.has(c.target)) continue;
      const body = this.bodyById.get(c.target);
      if (!body || !overlaps(body, this.player)) continue;

      this.collected.add(c.target);
      this.score += c.value;
      this.emit({ type: 'collect', target: c.target, value: c.value });
      this.emit({ type: 'score', score: this.score });
    }
  }

  private pickPowerups(): void {
    for (const p of this.spec.powerups) {
      if (this.status !== 'playing') return;
      if (this.picked.has(p.target)) continue;
      const body = this.bodyById.get(p.target);
      if (!body || !overlaps(body, this.player)) continue;

      this.picked.add(p.target);
      const multiplier = p.kind === 'speed' ? p.multiplier : 1;
      const existing = this.effects.find((e) => e.kind === p.kind);
      if (existing) {
        existing.timeLeft = Math.max(existing.timeLeft, p.seconds);
        existing.multiplier = Math.max(existing.multiplier, multiplier);
      } else {
        this.effects.push({ kind: p.kind, timeLeft: p.seconds, multiplier });
      }
      this.emit({ type: 'powerup', target: p.target, kind: p.kind, seconds: p.seconds });
    }
  }

  private checkTriggers(): void {
    for (const t of this.spec.triggers) {
      if (this.status !== 'playing') return;
      const body = this.bodyById.get(t.target);
      if (!body) continue;

      const isInside = overlaps(body, this.player);
      const wasInside = this.inside.has(t.id);
      if (isInside && !wasInside) {
        this.inside.add(t.id);
        if (!t.once || !this.fired.has(t.id)) {
          this.fired.add(t.id);
          this.emit({ type: 'trigger', id: t.id });
          for (const action of t.actions) {
            if (this.status !== 'playing') break;
            this.runAction(action);
          }
        }
      } else if (!isInside && wasInside) {
        this.inside.delete(t.id);
      }
    }
  }

  private runAction(action: Action): void {
    switch (action.type) {
      case 'win':
        this.status = 'won';
        this.emit({ type: 'win' });
        break;
      case 'lose':
        this.lose('trigger');
        break;
      case 'checkpoint':
        this.checkpoint = [...this.player.position] as Vec3;
        this.emit({ type: 'checkpoint' });
        break;
      case 'message':
        this.emit({ type: 'message', text: action.text });
        break;
      case 'sound':
        this.emit({ type: 'sound', name: action.name });
        break;
      case 'animationState':
        this.emit({ type: 'animationState', target: action.target, state: action.state });
        break;
      case 'heal':
        this.health = Math.min(this.spec.maxHealth, this.health + action.amount);
        this.emit({ type: 'heal', amount: action.amount, health: this.health });
        break;
      case 'damage':
        this.damage(action.amount, 'trigger');
        break;
    }
  }

  private checkGoal(): void {
    if (this.status !== 'playing') return;
    const usesItems = this.spec.goal === 'collectAll' || this.spec.goal === 'either';
    if (usesItems && this.spec.collectibles.length > 0 && this.collected.size === this.spec.collectibles.length) {
      this.status = 'won';
      this.emit({ type: 'win' });
    }
  }

  private damage(amount: number, source: string): void {
    if (this.status !== 'playing') return;
    if (this.invulnerable > 0 || this.hasEffect('shield')) return;

    this.health = Math.max(0, this.health - amount);
    this.invulnerable = this.spec.invulnerableSeconds;
    this.emit({ type: 'damage', amount, health: this.health, source });
    if (this.health > 0) return;

    if (this.lives > 1) {
      this.lives -= 1;
      this.health = this.spec.maxHealth;
      const at = this.checkpoint ?? this.spawn;
      this.player.position[0] = at[0];
      this.player.position[1] = at[1];
      this.player.position[2] = at[2];
      this.player.velocity[0] = 0;
      this.player.velocity[1] = 0;
      this.player.velocity[2] = 0;
      this.emit({ type: 'respawn', lives: this.lives });
    } else {
      this.lose('health');
    }
  }

  private lose(reason: LoseReason): void {
    if (this.status !== 'playing') return;
    this.status = 'lost';
    this.emit({ type: 'lose', reason });
  }
}
