import type { Point } from '@delivery/shared';

export class Camera {
  /** Camera center in world coordinates (meters) */
  x = 0;
  y = 0;

  /** Zoom: pixels per meter */
  zoom = 3;

  /** Smoothed rotation angle tracking the player (radians) */
  rotation = 0;

  /** Enable rotation to follow player facing */
  followRotation = false;

  /**
   * Horizontal orbit offset in radians.
   * Controlled by right-click horizontal drag.
   * Decays smoothly back to 0 when player turns.
   */
  orbitOffset = 0;

  /** Target player angle (raw, not smoothed) */
  private targetAngle = 0;

  constructor(
    private canvasWidth: number,
    private canvasHeight: number,
  ) {}

  resize(width: number, height: number) {
    this.canvasWidth = width;
    this.canvasHeight = height;
  }

  /** Move camera to follow a target point and angle smoothly */
  follow(target: Point, angle: number, dt: number) {
    // Position: smooth follow
    const posSmoothing = 1 - Math.pow(0.02, dt);
    this.x += (target.x - this.x) * posSmoothing;
    this.y += (target.y - this.y) * posSmoothing;

    if (this.followRotation) {
      this.targetAngle = angle;

      // Rotation: much slower follow for cinematic feel
      const rotSmoothing = 1 - Math.pow(0.15, dt);
      let diff = angle - this.rotation;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      this.rotation += diff * rotSmoothing;

      // When player is turning, decay orbit offset back to 0
      if (Math.abs(diff) > 0.05) {
        this.orbitOffset *= Math.pow(0.05, dt);
      }
    }
  }

  /** Add horizontal orbit offset (from right-click drag) */
  addOrbitOffset(deltaRadians: number) {
    this.orbitOffset += deltaRadians;
    // Clamp to ±90 degrees
    this.orbitOffset = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.orbitOffset));
  }

  /** Get the effective camera angle (rotation + orbit offset) */
  getEffectiveAngle(): number {
    return this.rotation + this.orbitOffset;
  }

  /** Apply camera transform to a canvas context (legacy, used by old 2D renderer) */
  applyTransform(ctx: CanvasRenderingContext2D) {
    const cx = this.canvasWidth / 2;
    const cy = this.canvasHeight / 2;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(cx, cy);
    ctx.scale(this.zoom, -this.zoom);
    if (this.followRotation) {
      ctx.rotate(-this.rotation + Math.PI / 2);
    }
    ctx.translate(-this.x, -this.y);
  }

  screenToWorld(screenX: number, screenY: number): Point {
    const cx = this.canvasWidth / 2;
    const cy = this.canvasHeight / 2;
    const dx = (screenX - cx) / this.zoom;
    const dy = -(screenY - cy) / this.zoom;

    if (this.followRotation) {
      const angle = -this.rotation + Math.PI / 2;
      const cos = Math.cos(-angle);
      const sin = Math.sin(-angle);
      return {
        x: this.x + dx * cos - dy * sin,
        y: this.y + dx * sin + dy * cos,
      };
    }

    return { x: this.x + dx, y: this.y + dy };
  }

  handleWheel(deltaY: number) {
    const factor = deltaY > 0 ? 0.9 : 1.1;
    this.zoom = Math.max(0.5, Math.min(20, this.zoom * factor));
  }
}
