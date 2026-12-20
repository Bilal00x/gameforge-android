export type Tier = 'low' | 'medium' | 'high';

export const TIERS: readonly Tier[] = ['low', 'medium', 'high'];

export interface TierSettings {
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  particleScale: number;
}

export const TIER_SETTINGS: Record<Tier, TierSettings> = {
  low: { maxPixelRatio: 1, shadows: false, shadowMapSize: 512, antialias: false, particleScale: 0.4 },
  medium: { maxPixelRatio: 1.5, shadows: true, shadowMapSize: 1024, antialias: true, particleScale: 0.7 },
  high: { maxPixelRatio: 2, shadows: true, shadowMapSize: 2048, antialias: true, particleScale: 1 },
};

export interface QualityOptions {
  /** Below this FPS the quality drops after downgradeAfter seconds. */
  lowFps: number;
  /** Above this FPS the quality rises after upgradeAfter seconds. */
  highFps: number;
  downgradeAfter: number;
  upgradeAfter: number;
}

export const DEFAULT_QUALITY: QualityOptions = {
  lowFps: 30,
  highFps: 55,
  downgradeAfter: 3,
  upgradeAfter: 10,
};

/**
 * Adjusts quality from measured FPS. It lowers quality quickly and raises it slowly,
 * so the image does not flicker between tiers.
 */
export class QualityController {
  private below = 0;
  private above = 0;

  constructor(
    private tier: Tier = 'high',
    private readonly opts: QualityOptions = DEFAULT_QUALITY,
  ) {}

  get current(): Tier {
    return this.tier;
  }

  /** Call once per measurement window with the FPS measured in it. Returns the new tier when it changes. */
  sample(fps: number, seconds = 1): Tier | null {
    if (fps < this.opts.lowFps) {
      this.below += seconds;
      this.above = 0;
      if (this.below >= this.opts.downgradeAfter && this.tier !== 'low') {
        return this.set(TIERS[TIERS.indexOf(this.tier) - 1]!);
      }
    } else if (fps > this.opts.highFps) {
      this.above += seconds;
      this.below = 0;
      if (this.above >= this.opts.upgradeAfter && this.tier !== 'high') {
        return this.set(TIERS[TIERS.indexOf(this.tier) + 1]!);
      }
    } else {
      this.below = 0;
      this.above = 0;
    }
    return null;
  }

  /** Forces a tier, for example when the device reports overheating. */
  force(tier: Tier): Tier | null {
    return tier === this.tier ? null : this.set(tier);
  }

  private set(tier: Tier): Tier {
    this.tier = tier;
    this.below = 0;
    this.above = 0;
    return tier;
  }
}
