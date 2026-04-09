import type { MapMeta } from '@delivery/shared';
import { SurfaceType } from '@delivery/shared';

export class CollisionMap {
  constructor(
    private grid: Uint8Array,
    private meta: MapMeta,
  ) {}

  /**
   * Get the surface type at a world position (meters from center).
   * Returns SurfaceType.Blocked if out of bounds.
   */
  getSurface(worldX: number, worldY: number): SurfaceType {
    const { bounds, collisionScale: scale, collisionWidth: w, collisionHeight: h } = this.meta;

    const px = Math.floor((worldX - bounds.minX) / scale);
    const py = Math.floor((worldY - bounds.minY) / scale);

    if (px < 0 || px >= w || py < 0 || py >= h) {
      return SurfaceType.Blocked;
    }

    return this.grid[py * w + px] as SurfaceType;
  }

  /**
   * Check if a position is walkable (any non-blocked surface).
   */
  isWalkable(worldX: number, worldY: number): boolean {
    return this.getSurface(worldX, worldY) !== SurfaceType.Blocked;
  }

  /**
   * Check if a circular area is walkable (check center + cardinal points).
   * Used for player collision with a hitbox radius.
   */
  isAreaWalkable(worldX: number, worldY: number, radius: number): boolean {
    return (
      this.isWalkable(worldX, worldY) &&
      this.isWalkable(worldX + radius, worldY) &&
      this.isWalkable(worldX - radius, worldY) &&
      this.isWalkable(worldX, worldY + radius) &&
      this.isWalkable(worldX, worldY - radius)
    );
  }

  /** Map radius in meters (half the map side length) */
  getRadius(): number {
    return this.meta.radius;
  }

  /** Check if the map has any walkable pixel at all */
  hasAnyWalkable(): boolean {
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i] !== SurfaceType.Blocked) return true;
    }
    return false;
  }
}
