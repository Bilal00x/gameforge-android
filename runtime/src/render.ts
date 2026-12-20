import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Scene } from './spec.js';
import type { Body, Vec3 } from './physics.js';
import type { Pose } from './animation/procedural.js';
import type { ParticleSystem } from './gameplay/particles.js';
import { TIER_SETTINGS, type Tier } from './quality.js';

export interface Renderer {
  /** Copies positions from the physics bodies to the meshes. */
  sync(bodies: Body[]): void;
  /** Applies animated rotation and scale on top of the base size. */
  applyPoses(poses: Map<string, Pose>): void;
  /** Advances model animations. */
  update(dt: number): void;
  setVisible(id: string, visible: boolean): void;
  /** Debug view: draws every mesh as wireframe. */
  setDebug(enabled: boolean): void;
  drawParticles(particles: ParticleSystem): void;
  setTier(tier: Tier): void;
  render(): void;
  dispose(): void;
}

function gradientTexture(top: string, bottom: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2, 256);
  return new THREE.CanvasTexture(canvas);
}

function bufferToModel(buffer: ArrayBuffer): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.parse(
      buffer,
      '',
      (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations }),
      (err) => reject(err),
    );
  });
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  scene: Scene,
  tier: Tier,
  assets: ReadonlyMap<string, ArrayBuffer>,
): Renderer {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: TIER_SETTINGS[tier].antialias,
    powerPreference: 'high-performance',
  });

  const world = new THREE.Scene();
  world.background = gradientTexture(scene.sky.top, scene.sky.bottom);
  world.add(new THREE.AmbientLight(0xffffff, scene.light.ambient));

  const sun = new THREE.DirectionalLight(0xffffff, scene.light.sunIntensity);
  sun.position.set(20, 40, 20);
  sun.castShadow = true;
  world.add(sun);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);

  const meshes = new Map<string, THREE.Object3D>();
  const baseScale = new Map<string, Vec3>();
  const mixers: THREE.AnimationMixer[] = [];

  for (const e of scene.entities) {
    if (e.shape === 'model') {
      // A model entity starts as an empty group. The model is added when its file is parsed.
      const group = new THREE.Group();
      group.position.set(e.position[0], e.position[1], e.position[2]);
      group.scale.set(e.size[0], e.size[1], e.size[2]);
      world.add(group);
      meshes.set(e.id, group);
      baseScale.set(e.id, [e.size[0], e.size[1], e.size[2]]);

      const buffer = e.asset ? assets.get(e.asset) : undefined;
      if (buffer) {
        bufferToModel(buffer)
          .then(({ scene: model, animations }) => {
            const box = new THREE.Box3().setFromObject(model);
            const dims = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            model.position.sub(center);
            model.traverse((o) => {
              o.castShadow = true;
              o.receiveShadow = true;
            });
            const unit: Vec3 = [
              e.size[0] / (dims.x || 1),
              e.size[1] / (dims.y || 1),
              e.size[2] / (dims.z || 1),
            ];
            baseScale.set(e.id, unit);
            group.scale.set(unit[0], unit[1], unit[2]);
            group.add(model);
            if (animations.length > 0) {
              const mixer = new THREE.AnimationMixer(model);
              mixer.clipAction(animations[0]!).play();
              mixers.push(mixer);
            }
          })
          .catch((err: unknown) => console.error('model failed to load', e.id, err));
      }
      continue;
    }

    const geometry = e.shape === 'sphere' ? new THREE.SphereGeometry(0.5, 24, 16) : new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({ color: e.color, roughness: 0.8 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(e.size[0], e.size[1], e.size[2]);
    mesh.position.set(e.position[0], e.position[1], e.position[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    world.add(mesh);
    meshes.set(e.id, mesh);
    baseScale.set(e.id, [e.size[0], e.size[1], e.size[2]]);
  }

  const thirdPerson = scene.camera.mode === 'thirdPerson';
  const distance = scene.camera.distance;

  let points: THREE.Points | null = null;
  let pointGeometry: THREE.BufferGeometry | null = null;

  function applyTier(t: Tier): void {
    const s = TIER_SETTINGS[t];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, s.maxPixelRatio));
    renderer.shadowMap.enabled = s.shadows;
    sun.shadow.mapSize.set(s.shadowMapSize, s.shadowMapSize);
  }

  function resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }

  applyTier(tier);
  resize();
  window.addEventListener('resize', resize);

  return {
    sync(bodies: Body[]): void {
      for (const b of bodies) {
        const mesh = meshes.get(b.id);
        if (mesh) mesh.position.set(b.position[0], b.position[1], b.position[2]);
      }

      const player = bodies.find((b) => b.dynamic);
      if (player) {
        const [px, py, pz] = player.position;
        if (thirdPerson) {
          camera.position.set(px, py + distance * 0.5, pz + distance);
          camera.lookAt(px, py + 0.5, pz);
        } else {
          camera.position.set(px, py + 0.6, pz);
          camera.lookAt(px, py + 0.6, pz - 1);
        }
      }
    },
    applyPoses(poses: Map<string, Pose>): void {
      for (const [id, pose] of poses) {
        const mesh = meshes.get(id);
        const base = baseScale.get(id);
        if (!mesh || !base) continue;
        mesh.rotation.set(pose.rotation[0], pose.rotation[1], pose.rotation[2]);
        mesh.scale.set(base[0] * pose.scale[0], base[1] * pose.scale[1], base[2] * pose.scale[2]);
      }
    },
    update(dt: number): void {
      for (const mixer of mixers) mixer.update(dt);
    },
    setVisible(id: string, visible: boolean): void {
      const mesh = meshes.get(id);
      if (mesh) mesh.visible = visible;
    },
    drawParticles(particles: ParticleSystem): void {
      if (!points || !pointGeometry) {
        pointGeometry = new THREE.BufferGeometry();
        pointGeometry.setAttribute('position', new THREE.BufferAttribute(particles.positions, 3));
        pointGeometry.setAttribute('color', new THREE.BufferAttribute(particles.colors, 3));
        const material = new THREE.PointsMaterial({
          size: 0.18,
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        points = new THREE.Points(pointGeometry, material);
        points.frustumCulled = false;
        world.add(points);
      }
      pointGeometry.setDrawRange(0, particles.count);
      (pointGeometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (pointGeometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    },
    setDebug(enabled: boolean): void {
      world.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          (o.material as THREE.MeshStandardMaterial).wireframe = enabled;
        }
      });
    },
    setTier(t: Tier): void {
      applyTier(t);
    },
    render(): void {
      renderer.render(world, camera);
    },
    dispose(): void {
      window.removeEventListener('resize', resize);
      renderer.dispose();
    },
  };
}
