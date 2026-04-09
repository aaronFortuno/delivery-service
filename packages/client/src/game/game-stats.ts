import { GAME_SPEED } from '@delivery/shared';

export class GameStats {
  /** Game start timestamp (performance.now) */
  private startTime = 0;
  /** Total distance traveled in meters (game-world) */
  totalDistance = 0;
  /** Sum of all speeds sampled, for average calculation */
  private speedSum = 0;
  private speedSamples = 0;
  /** Current speed in m/s (game-world) */
  currentSpeed = 0;
  /** Max speed achieved in m/s (game-world) */
  maxSpeed = 0;
  /** Previous position for distance tracking */
  private lastX = 0;
  private lastY = 0;
  private initialized = false;

  start() {
    this.startTime = performance.now();
  }

  /** Call every frame with current player position and speed */
  update(x: number, y: number, speed: number) {
    this.currentSpeed = Math.abs(speed);

    if (this.currentSpeed > this.maxSpeed) {
      this.maxSpeed = this.currentSpeed;
    }

    if (!this.initialized) {
      this.lastX = x;
      this.lastY = y;
      this.initialized = true;
      return;
    }

    // Accumulate distance
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 0.01) {
      this.totalDistance += dist;
    }
    this.lastX = x;
    this.lastY = y;

    // Accumulate speed samples (only when moving)
    if (this.currentSpeed > 0.1) {
      this.speedSum += this.currentSpeed;
      this.speedSamples++;
    }
  }

  /** Elapsed time in seconds */
  get elapsedTime(): number {
    if (this.startTime === 0) return 0;
    return (performance.now() - this.startTime) / 1000;
  }

  /** Average speed in m/s (game-world), only counting moving time */
  get averageSpeed(): number {
    if (this.speedSamples === 0) return 0;
    return this.speedSum / this.speedSamples;
  }

  /** Convert game-world m/s to real-world km/h for display */
  toRealKmh(gameSpeed: number): number {
    return (gameSpeed / GAME_SPEED) * 3.6;
  }

  /** Convert game-world meters to real-world meters for display */
  toRealMeters(gameMeters: number): number {
    return gameMeters;  // distances are in real meters, speed is scaled
  }
}
