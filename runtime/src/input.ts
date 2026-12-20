export interface Vec2 {
  x: number;
  y: number;
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/**
 * Converts a joystick offset in pixels into a direction and strength in [-1, 1].
 * Offsets inside the dead zone return zero, which avoids drift from a loose thumb.
 */
export function joystickVector(dx: number, dy: number, radius: number, deadZone = 0.12): Vec2 {
  const length = Math.hypot(dx, dy);
  if (radius <= 0 || length === 0) return { x: 0, y: 0 };

  const normalized = Math.min(1, length / radius);
  if (normalized <= deadZone) return { x: 0, y: 0 };

  const strength = (normalized - deadZone) / (1 - deadZone);
  const ux = dx / length;
  const uy = dy / length;
  return { x: clamp(ux * strength, -1, 1), y: clamp(uy * strength, -1, 1) };
}
