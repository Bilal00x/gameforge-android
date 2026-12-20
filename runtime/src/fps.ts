/** Counts frames and reports the average FPS once per second. */
export class FpsCounter {
  private frames = 0;
  private elapsed = 0;

  /** Returns the average FPS when a full second has passed, otherwise null. */
  frame(dtSeconds: number): number | null {
    this.frames += 1;
    this.elapsed += dtSeconds;
    if (this.elapsed < 0.999) return null;
    const fps = this.frames / this.elapsed;
    this.frames = 0;
    this.elapsed = 0;
    return fps;
  }
}
