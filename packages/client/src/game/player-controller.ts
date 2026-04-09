import type { Point, VehicleDefinition } from '@delivery/shared';
import { clamp } from '@delivery/shared';
import { CollisionMap } from '../map/collision-map.js';
import { ElevationMap } from '../map/elevation-map.js';
import type { InputState } from './input-handler.js';
import { getSurfaceMultiplier, getElevationMultiplier, getFriction } from './physics.js';

/** Player hitbox radius in meters */
const HITBOX_RADIUS = 0.8;

export class PlayerController {
  x = 0;
  y = 0;
  angle = Math.PI / 2; // facing north
  speed = 0;

  /** Current slope for HUD display */
  currentSlope = 0;
  /** Current elevation in meters */
  currentElevation = 0;

  constructor(
    private vehicle: VehicleDefinition,
    private collisionMap: CollisionMap,
    private elevationMap: ElevationMap | null = null,
  ) {}

  /** Inject elevation data after it loads asynchronously */
  setElevationMap(em: ElevationMap) {
    this.elevationMap = em;
  }

  /** Spawn at a walkable position near the given point */
  spawn(targetX: number, targetY: number) {
    if (this.collisionMap.isAreaWalkable(targetX, targetY, HITBOX_RADIUS)) {
      this.x = targetX;
      this.y = targetY;
      return;
    }
    const maxRadius = this.collisionMap.getRadius();
    for (let r = 2; r < maxRadius; r += 2) {
      const steps = Math.max(16, Math.floor((r * Math.PI * 2) / 3));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const px = targetX + Math.cos(a) * r;
        const py = targetY + Math.sin(a) * r;
        if (this.collisionMap.isAreaWalkable(px, py, HITBOX_RADIUS)) {
          this.x = px;
          this.y = py;
          return;
        }
      }
    }
    this.x = targetX;
    this.y = targetY;
  }

  update(input: InputState, dt: number) {
    const { vehicle, collisionMap, elevationMap } = this;

    // Steering
    const steerSign = this.speed < 0 ? -1 : 1;
    if (input.left) {
      this.angle += vehicle.turnSpeed * dt * steerSign;
    }
    if (input.right) {
      this.angle -= vehicle.turnSpeed * dt * steerSign;
    }

    // Surface
    const surface = collisionMap.getSurface(this.x, this.y);
    const surfaceMul = getSurfaceMultiplier(surface);

    // Elevation
    let elevMul = 1.0;
    if (elevationMap) {
      this.currentSlope = elevationMap.getSlope(this.x, this.y, this.angle);
      this.currentElevation = elevationMap.getElevation(this.x, this.y);
      elevMul = getElevationMultiplier(this.currentSlope, vehicle);
    }

    const maxSpeed = vehicle.baseSpeed * surfaceMul * elevMul;

    // Acceleration / braking
    if (input.forward) {
      this.speed += vehicle.acceleration * elevMul * dt;
    } else if (input.backward) {
      this.speed -= vehicle.acceleration * 0.6 * dt;
    } else {
      // Friction + gravity on slopes
      const friction = getFriction(surface);
      let gravityForce = 0;
      if (elevationMap && Math.abs(this.currentSlope) > 0.003) {
        // Gravity pulls you downhill when not accelerating — moderate
        gravityForce = -this.currentSlope * 20;
      }
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - friction * dt + gravityForce * dt);
      } else if (this.speed < 0) {
        this.speed = Math.min(0, this.speed + friction * dt + gravityForce * dt);
      } else {
        // Standing still on a slope — start sliding if steep enough
        if (Math.abs(gravityForce) > friction * 0.3) {
          this.speed += gravityForce * dt;
        }
      }
    }

    // Clamp speed
    this.speed = clamp(this.speed, -maxSpeed * 0.3, maxSpeed);

    if (Math.abs(this.speed) < 0.01) {
      this.speed = 0;
      return;
    }

    // Movement + collision
    const dx = Math.cos(this.angle) * this.speed * dt;
    const dy = Math.sin(this.angle) * this.speed * dt;
    const newX = this.x + dx;
    const newY = this.y + dy;

    if (collisionMap.isAreaWalkable(newX, newY, HITBOX_RADIUS)) {
      this.x = newX;
      this.y = newY;
    } else if (collisionMap.isAreaWalkable(newX, this.y, HITBOX_RADIUS)) {
      this.x = newX;
      this.speed *= 0.5;
    } else if (collisionMap.isAreaWalkable(this.x, newY, HITBOX_RADIUS)) {
      this.y = newY;
      this.speed *= 0.5;
    } else {
      this.speed = 0;
    }
  }

  getPosition(): Point {
    return { x: this.x, y: this.y };
  }
}
