import type { VehicleDefinition } from '@delivery/shared';
import { SurfaceType, clamp } from '@delivery/shared';

/** Surface speed multipliers */
const SURFACE_SPEED: Record<SurfaceType, number> = {
  [SurfaceType.Blocked]: 0,
  [SurfaceType.Road]: 1.0,
  [SurfaceType.Sidewalk]: 0.7,
  [SurfaceType.Cycleway]: 1.1,
  [SurfaceType.Park]: 0.5,
};

/**
 * Calculate effective speed multiplier based on surface type.
 */
export function getSurfaceMultiplier(surface: SurfaceType): number {
  return SURFACE_SPEED[surface] ?? 0;
}

/**
 * Calculate elevation speed modifier.
 * @param slope Rise/run (positive = uphill, negative = downhill)
 * @param vehicle Vehicle definition with hill penalty/boost
 * @returns Multiplier (< 1 for uphill, > 1 for downhill)
 */
export function getElevationMultiplier(
  slope: number,
  vehicle: VehicleDefinition,
): number {
  if (slope > 0) {
    // Uphill — moderate penalty. 10% slope + hillPenalty 2.5 → ~0.5x speed
    // Min 0.35 so player always moves, even on steep slopes
    return clamp(1 - slope * vehicle.hillPenalty * 4, 0.35, 1.0);
  } else if (slope < 0) {
    // Downhill — noticeable boost
    return clamp(1 + Math.abs(slope) * vehicle.downhillBoost * 6, 1.0, 2.0);
  }
  return 1.0;
}

/**
 * Calculate friction/deceleration when no input.
 */
export function getFriction(surface: SurfaceType): number {
  switch (surface) {
    case SurfaceType.Road:
    case SurfaceType.Cycleway:
      return 4.0;
    case SurfaceType.Sidewalk:
      return 5.0;
    case SurfaceType.Park:
      return 6.0;
    default:
      return 10.0;
  }
}
