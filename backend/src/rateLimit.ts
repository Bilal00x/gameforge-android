/** In-memory sliding-window limiter. Use one instance per process; move to Redis when scaling out. */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records a hit. Returns null when allowed, or the seconds to wait when the key is over its limit. */
  take(key: string): number | null {
    const t = this.now();
    const cutoff = t - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      const oldest = recent[0]!;
      return Math.max(1, Math.ceil((oldest + this.windowMs - t) / 1000));
    }

    recent.push(t);
    this.hits.set(key, recent);
    return null;
  }

  /** Drops keys with no hits inside the window so memory stays bounded. */
  sweep(): void {
    const cutoff = this.now() - this.windowMs;
    for (const [key, times] of this.hits) {
      if (!times.some((ts) => ts > cutoff)) this.hits.delete(key);
    }
  }

  get size(): number {
    return this.hits.size;
  }
}
