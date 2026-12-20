import { parseScene, type Scene } from './spec.js';
import { parseInbound, type Outbound } from './bridge.js';
import { stepWorld, type Body, type Vec3 } from './physics.js';
import { applyInput, findPlayer, toBodies, tryJump, type Input } from './world.js';
import { FpsCounter } from './fps.js';
import { QualityController, type Tier } from './quality.js';
import { createRenderer, type Renderer } from './render.js';
import { decodeAssets } from './assets.js';
import { parseAnimations } from './animation/spec.js';
import { Animator, validateAnimationTargets, type Pose } from './animation/animator.js';
import { parseGameplay, validateGameplayTargets } from './gameplay/spec.js';
import { GameplayEngine, type GameEvent } from './gameplay/engine.js';
import { ParticleSystem } from './gameplay/particles.js';

interface Runtime {
  scene: Scene;
  bodies: Body[];
  bodyById: Map<string, Body>;
  renderer: Renderer;
  animator: Animator | null;
  gameplay: GameplayEngine | null;
  particles: ParticleSystem;
  time: number;
  hudTimer: number;
  input: Input;
  jumpRequested: boolean;
  paused: boolean;
  fps: FpsCounter;
  quality: QualityController;
}

declare global {
  interface Window {
    GameForge?: { postMessage(json: string): void };
    gameforge?: { receive(json: string): void };
    /** Set by an exported standalone page. It holds the project to play without the app. */
    __GAMEFORGE_PROJECT__?: { assets?: Record<string, string>; scene?: unknown; animations?: unknown; gameplay?: unknown };
  }
}

const canvas = document.getElementById('game') as HTMLCanvasElement;
let runtime: Runtime | null = null;
/** Decoded .glb files by asset id. Set by loadAssets before a scene is loaded. */
const assets = new Map<string, ArrayBuffer>();

function post(message: Outbound): void {
  const json = JSON.stringify(message);
  if (window.GameForge) window.GameForge.postMessage(json);
  else console.log('[runtime]', json);
}

function setTier(tier: Tier): void {
  if (!runtime) return;
  const changed = runtime.quality.force(tier);
  if (changed) {
    runtime.renderer.setTier(changed);
    post({ type: 'qualityChanged', tier: changed });
  }
}

function loadScene(input: unknown): void {
  const parsed = parseScene(input);
  if (!parsed.ok) {
    post({ type: 'error', message: `invalid scene: ${parsed.errors.join('; ')}` });
    return;
  }

  const previousTier = runtime?.quality.current ?? 'high';
  runtime?.renderer.dispose();

  const missing = parsed.scene.entities.filter((e) => e.shape === 'model' && e.asset && !assets.has(e.asset));
  if (missing.length > 0) {
    post({ type: 'error', message: `missing asset: ${missing.map((e) => e.asset).join(', ')}` });
  }

  const bodies = toBodies(parsed.scene);
  runtime = {
    scene: parsed.scene,
    bodies,
    bodyById: new Map(bodies.map((b) => [b.id, b])),
    renderer: createRenderer(canvas, parsed.scene, previousTier, assets),
    animator: null,
    gameplay: null,
    particles: new ParticleSystem(400, parsed.scene.physics.gravity),
    time: 0,
    hudTimer: 0,
    input: { x: 0, y: 0 },
    jumpRequested: false,
    paused: false,
    fps: new FpsCounter(),
    quality: new QualityController(previousTier),
  };
  post({ type: 'sceneLoaded', entities: parsed.scene.entities.length });
}

function loadAssets(input: Record<string, string>): void {
  const decoded = decodeAssets(input);
  if (!decoded.ok) {
    post({ type: 'error', message: `invalid assets: ${decoded.errors.join('; ')}` });
    return;
  }
  assets.clear();
  for (const [id, buffer] of decoded.assets) assets.set(id, buffer);
}

function loadAnimations(input: unknown): void {
  if (!runtime) {
    post({ type: 'error', message: 'load a scene before loading animations' });
    return;
  }
  const parsed = parseAnimations(input);
  if (!parsed.ok) {
    post({ type: 'error', message: `invalid animations: ${parsed.errors.join('; ')}` });
    return;
  }
  const ids = new Set(runtime.scene.entities.map((e) => e.id));
  const errors = validateAnimationTargets(parsed.spec, ids);
  if (errors.length > 0) {
    post({ type: 'error', message: `invalid animations: ${errors.join('; ')}` });
    return;
  }

  const bases = new Map<string, Vec3>(runtime.scene.entities.map((e) => [e.id, [...e.position] as Vec3]));
  runtime.animator = new Animator(parsed.spec, bases);
  post({
    type: 'animationsLoaded',
    clips: parsed.spec.clips.length,
    machines: parsed.spec.machines.length,
    procedural: parsed.spec.procedural.length,
  });
}

function loadGameplay(input: unknown): void {
  if (!runtime) {
    post({ type: 'error', message: 'load a scene before loading gameplay rules' });
    return;
  }
  const parsed = parseGameplay(input);
  if (!parsed.ok) {
    post({ type: 'error', message: `invalid gameplay: ${parsed.errors.join('; ')}` });
    return;
  }
  const ids = new Set(runtime.scene.entities.map((e) => e.id));
  const errors = validateGameplayTargets(parsed.spec, ids);
  if (errors.length > 0) {
    post({ type: 'error', message: `invalid gameplay: ${errors.join('; ')}` });
    return;
  }
  try {
    runtime.gameplay = new GameplayEngine(parsed.spec, runtime.bodies);
  } catch (err) {
    post({ type: 'error', message: `invalid gameplay: ${(err as Error).message}` });
    return;
  }
  post({
    type: 'gameplayLoaded',
    enemies: parsed.spec.enemies.length,
    collectibles: parsed.spec.collectibles.length,
    triggers: parsed.spec.triggers.length,
    powerups: parsed.spec.powerups.length,
  });
}

/** Turns gameplay events into visuals, animation changes and messages for Flutter. */
function handleEvents(rt: Runtime, events: GameEvent[]): void {
  for (const event of events) {
    post({ type: 'gameEvent', event });
    switch (event.type) {
      case 'collect': {
        rt.renderer.setVisible(event.target, false);
        const body = rt.bodyById.get(event.target);
        if (body) rt.particles.emit(body.position, 12, [1, 0.8, 0.2], 3, 0.6);
        break;
      }
      case 'powerup':
        rt.renderer.setVisible(event.target, false);
        break;
      case 'damage': {
        const player = findPlayer(rt.bodies);
        if (player) rt.particles.emit(player.position, 16, [1, 0.25, 0.25], 4, 0.5);
        break;
      }
      case 'animationState':
        rt.animator?.setState(event.target, event.state);
        break;
    }
  }
}

function tick(dt: number): void {
  if (!runtime || runtime.paused) return;
  const rt = runtime;
  rt.time += dt;

  const player = findPlayer(rt.bodies);
  if (player) {
    const multiplier = rt.gameplay?.speedMultiplier() ?? 1;
    applyInput(player, rt.input, rt.scene.physics.playerSpeed * multiplier);
    if (rt.jumpRequested) tryJump(player, rt.scene.physics.jumpSpeed);
  }
  rt.jumpRequested = false;

  let poses: Map<string, Pose> | null = null;
  if (rt.animator) {
    poses = rt.animator.update(dt, rt.time);
    // Static bodies follow their animation, so collisions move with the visuals.
    for (const [id, pose] of poses) {
      const body = rt.bodyById.get(id);
      if (body && !body.dynamic) {
        body.position[0] = pose.position[0];
        body.position[1] = pose.position[1];
        body.position[2] = pose.position[2];
      }
    }
  }

  stepWorld(rt.bodies, dt, { gravity: rt.scene.physics.gravity });

  if (rt.gameplay) {
    handleEvents(rt, rt.gameplay.tick(dt));
    rt.hudTimer += dt;
    if (rt.hudTimer >= 0.25) {
      rt.hudTimer = 0;
      post({ type: 'hud', hud: rt.gameplay.hud() });
    }
  }

  rt.renderer.sync(rt.bodies);
  if (poses) rt.renderer.applyPoses(poses);
  rt.renderer.update(dt);

  rt.particles.update(dt);
  rt.renderer.drawParticles(rt.particles);
  rt.renderer.render();

  const fps = rt.fps.frame(dt);
  if (fps !== null) {
    post({ type: 'fps', value: Math.round(fps), tier: rt.quality.current });
    const next = rt.quality.sample(fps, 1);
    if (next) {
      rt.renderer.setTier(next);
      post({ type: 'qualityChanged', tier: next });
    }
  }
}

function handleMessage(raw: string): void {
  const parsed = parseInbound(raw);
  if (!parsed.ok) {
    post({ type: 'error', message: `bad message: ${parsed.error}` });
    return;
  }
  const msg = parsed.message;
  switch (msg.type) {
    case 'loadScene':
      loadScene(msg.scene);
      break;
    case 'loadAssets':
      loadAssets(msg.assets);
      break;
    case 'loadAnimations':
      loadAnimations(msg.animations);
      break;
    case 'loadGameplay':
      loadGameplay(msg.gameplay);
      break;
    case 'setAnimationState': {
      const ok = runtime?.animator?.setState(msg.target, msg.state) ?? false;
      if (!ok) post({ type: 'error', message: `no animation state "${msg.state}" for "${msg.target}"` });
      break;
    }
    case 'setQuality':
      setTier(msg.tier);
      break;
    case 'setDebug':
      runtime?.renderer.setDebug(msg.enabled);
      break;
    case 'pause':
      if (runtime) runtime.paused = true;
      break;
    case 'resume':
      if (runtime) runtime.paused = false;
      break;
    case 'input':
      if (runtime) {
        runtime.input = { x: msg.x, y: msg.y };
        if (msg.jump) runtime.jumpRequested = true;
      }
      break;
  }
}

window.gameforge = { receive: handleMessage };

window.addEventListener('error', (event) => {
  post({ type: 'error', message: event.message, stack: event.error?.stack });
});

let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(dt);
}

/** An exported page carries its project in window.__GAMEFORGE_PROJECT__, so it can start without the app. */
function preloadProject(): void {
  const project = window.__GAMEFORGE_PROJECT__;
  if (!project) return;
  if (project.assets) loadAssets(project.assets);
  if (project.scene) loadScene(project.scene);
  if (project.animations) loadAnimations(project.animations);
  if (project.gameplay) loadGameplay(project.gameplay);
}

post({ type: 'ready' });
preloadProject();
requestAnimationFrame((now) => {
  last = now;
  requestAnimationFrame(frame);
});
