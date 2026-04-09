import type { Street, Building, Point, MapMeta } from '@delivery/shared';
import { SurfaceType } from '@delivery/shared';

/** Map OSM highway type to surface type */
const HIGHWAY_SURFACE: Record<string, SurfaceType> = {
  primary: SurfaceType.Road,
  secondary: SurfaceType.Road,
  tertiary: SurfaceType.Road,
  residential: SurfaceType.Road,
  living_street: SurfaceType.Road,
  unclassified: SurfaceType.Road,
  service: SurfaceType.Road,
  pedestrian: SurfaceType.Road,
  footway: SurfaceType.Sidewalk,
  cycleway: SurfaceType.Cycleway,
  path: SurfaceType.Park,
};

/**
 * Rasterize a polygon into a Uint8Array grid.
 * Uses scanline fill algorithm.
 */
function rasterizePolygon(
  grid: Uint8Array,
  width: number,
  height: number,
  polygon: Point[],
  offsetX: number,
  offsetY: number,
  scale: number,
  value: number,
): void {
  if (polygon.length < 3) return;

  const pixelPoly = polygon.map((p) => ({
    x: Math.round((p.x - offsetX) / scale),
    y: Math.round((p.y - offsetY) / scale),
  }));

  let minY = height, maxY = 0, minX = width, maxX = 0;
  for (const p of pixelPoly) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
  }
  minY = Math.max(0, minY);
  maxY = Math.min(height - 1, maxY);
  minX = Math.max(0, minX);
  maxX = Math.min(width - 1, maxX);

  for (let y = minY; y <= maxY; y++) {
    const intersections: number[] = [];
    for (let i = 0, j = pixelPoly.length - 1; i < pixelPoly.length; j = i++) {
      const yi = pixelPoly[i].y, yj = pixelPoly[j].y;
      const xi = pixelPoly[i].x, xj = pixelPoly[j].x;
      if ((yi <= y && yj > y) || (yj <= y && yi > y)) {
        const x = xi + ((y - yi) / (yj - yi)) * (xj - xi);
        intersections.push(x);
      }
    }
    intersections.sort((a, b) => a - b);

    for (let i = 0; i < intersections.length - 1; i += 2) {
      const xStart = Math.max(minX, Math.ceil(intersections[i]));
      const xEnd = Math.min(maxX, Math.floor(intersections[i + 1]));
      for (let x = xStart; x <= xEnd; x++) {
        grid[y * width + x] = value;
      }
    }
  }
}

/**
 * Build collision bitmap.
 *
 * Logic: everything is walkable by default (open ground = slow).
 * Streets are stamped on top (fast). Buildings are stamped last (blocked).
 * This means plazas, parks, sidewalks, and gaps between buildings are all
 * walkable at reduced speed — only actual buildings block movement.
 */
export function buildCollisionMap(
  streets: Street[],
  buildings: Building[],
  meta: MapMeta,
): Uint8Array {
  const { collisionWidth: w, collisionHeight: h, collisionScale: scale, bounds } = meta;

  // Initialize everything as open ground (walkable, slow)
  const grid = new Uint8Array(w * h);
  grid.fill(SurfaceType.Park); // Park = slow but walkable

  // Stamp streets on top (faster surfaces)
  for (const street of streets) {
    const surface = HIGHWAY_SURFACE[street.type] ?? SurfaceType.Sidewalk;
    rasterizePolygon(grid, w, h, street.polygon, bounds.minX, bounds.minY, scale, surface);
  }

  // Stamp buildings as blocked (only buildings are impassable)
  for (const building of buildings) {
    rasterizePolygon(grid, w, h, building.polygon, bounds.minX, bounds.minY, scale, SurfaceType.Blocked);
  }

  return grid;
}
