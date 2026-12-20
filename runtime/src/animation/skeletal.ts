import * as THREE from 'three';

/**
 * Plays skeletal clips from a loaded .glb model by clip name, with crossfades.
 * It needs model files, so it is not wired into the runtime until the asset pipeline (module 8).
 */
export class SkeletalPlayer {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private current: string | null = null;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const clip of clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
  }

  get clipNames(): string[] {
    return [...this.actions.keys()];
  }

  play(name: string, fadeSeconds = 0.2): boolean {
    const next = this.actions.get(name);
    if (!next) return false;
    if (this.current === name) return true;

    next.reset().setEffectiveWeight(1).play();
    if (this.current !== null) {
      this.actions.get(this.current)?.crossFadeTo(next, fadeSeconds, false);
    }
    this.current = name;
    return true;
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
