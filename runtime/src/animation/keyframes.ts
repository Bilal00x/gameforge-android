import type { Vec3 } from '../physics.js';
import { EASINGS } from './easing.js';
import type { Clip, Key } from './spec.js';

export type Channel = 'position' | 'rotation' | 'scale';

/**
 * Samples one channel of a keyframe list at a given time.
 * Each keyframe's own easing controls the segment that starts at it.
 * Keys that do not define the channel are skipped.
 */
export function sampleChannel(
  keys: Key[],
  channel: Channel,
  time: number,
  duration: number,
  loop: boolean,
): Vec3 | undefined {
  const list = keys.filter((k) => k[channel] !== undefined);
  if (list.length === 0) return undefined;

  let t = time;
  if (loop && duration > 0) {
    t = ((t % duration) + duration) % duration;
  } else {
    t = Math.min(Math.max(t, 0), duration);
  }

  const first = list[0]!;
  const last = list[list.length - 1]!;
  if (t <= first.t) return first[channel];
  if (t >= last.t) return last[channel];

  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i]!;
    const b = list[i + 1]!;
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      const u = span > 0 ? (t - a.t) / span : 1;
      const e = EASINGS[a.ease ?? 'linear'](u);
      const from = a[channel]!;
      const to = b[channel]!;
      return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e, from[2] + (to[2] - from[2]) * e];
    }
  }
  return last[channel];
}

/** Samples the clip's track for one target. Returns undefined if the clip does not animate that target. */
export function sampleClipChannel(clip: Clip, target: string, channel: Channel, time: number): Vec3 | undefined {
  const track = clip.tracks.find((tr) => tr.target === target);
  if (!track) return undefined;
  return sampleChannel(track.keys, channel, time, clip.duration, clip.loop);
}
