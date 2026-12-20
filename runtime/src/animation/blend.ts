export interface StateWeight {
  state: string;
  weight: number;
  /** Seconds this state has been active, used as the clip's local time. */
  time: number;
}

/**
 * Plays one state at a time and crossfades when the state changes.
 * The weights always sum to 1.
 */
export class StateMachine {
  private current: string;
  private previous: string | null = null;
  private progress = 1;
  private readonly times = new Map<string, number>();

  constructor(
    initial: string,
    private readonly crossfade: number,
  ) {
    this.current = initial;
    this.times.set(initial, 0);
  }

  get state(): string {
    return this.current;
  }

  /** Switches to a state. Returns false when it is already the current state. */
  set(state: string): boolean {
    if (state === this.current) return false;
    this.previous = this.current;
    this.current = state;
    this.times.set(state, 0);
    if (this.crossfade === 0) {
      this.previous = null;
      this.progress = 1;
    } else {
      this.progress = 0;
    }
    return true;
  }

  update(dt: number): void {
    this.times.set(this.current, (this.times.get(this.current) ?? 0) + dt);
    if (this.previous !== null) {
      this.times.set(this.previous, (this.times.get(this.previous) ?? 0) + dt);
      this.progress = Math.min(1, this.progress + dt / this.crossfade);
      if (this.progress >= 1) this.previous = null;
    }
  }

  weights(): StateWeight[] {
    const timeOf = (s: string): number => this.times.get(s) ?? 0;
    if (this.previous === null) {
      return [{ state: this.current, weight: 1, time: timeOf(this.current) }];
    }
    return [
      { state: this.previous, weight: 1 - this.progress, time: timeOf(this.previous) },
      { state: this.current, weight: this.progress, time: timeOf(this.current) },
    ];
  }
}
