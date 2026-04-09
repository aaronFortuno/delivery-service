import { lerp } from '@delivery/shared';

interface Snapshot {
  x: number;
  y: number;
  angle: number;
  speed: number;
  timestamp: number;
}

/**
 * Buffers remote player position updates and interpolates between them
 * for smooth rendering at 60fps from 20Hz server updates.
 */
export class StateBuffer {
  private buffer: Snapshot[] = [];
  private readonly interpolationDelay = 100; // ms behind real-time

  push(x: number, y: number, angle: number, speed: number) {
    this.buffer.push({ x, y, angle, speed, timestamp: performance.now() });
    // Keep only the last 10 snapshots
    if (this.buffer.length > 10) {
      this.buffer.shift();
    }
  }

  /**
   * Get interpolated state for the current render time.
   */
  getInterpolated(): { x: number; y: number; angle: number; speed: number } | null {
    if (this.buffer.length < 2) {
      // Not enough data — return latest if available
      return this.buffer[this.buffer.length - 1] ?? null;
    }

    const renderTime = performance.now() - this.interpolationDelay;

    // Find the two snapshots surrounding renderTime
    let i = 0;
    for (; i < this.buffer.length - 1; i++) {
      if (this.buffer[i + 1].timestamp >= renderTime) break;
    }

    const a = this.buffer[i];
    const b = this.buffer[Math.min(i + 1, this.buffer.length - 1)];

    if (a === b) return a;

    const range = b.timestamp - a.timestamp;
    const t = range > 0 ? Math.max(0, Math.min(1, (renderTime - a.timestamp) / range)) : 0;

    // Interpolate angle carefully (wrap around)
    let angleDiff = b.angle - a.angle;
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;

    return {
      x: lerp(a.x, b.x, t),
      y: lerp(a.y, b.y, t),
      angle: a.angle + angleDiff * t,
      speed: lerp(a.speed, b.speed, t),
    };
  }
}
