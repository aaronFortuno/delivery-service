import type { MapMeta } from '@delivery/shared';

export class ElevationMap {
  constructor(
    private grid: Float32Array,
    private meta: MapMeta,
  ) {}

  /**
   * Get the elevation at a world position (meters from center).
   * Returns 0 if out of bounds.
   */
  getElevation(worldX: number, worldY: number): number {
    const { bounds, elevationScale: scale, elevationWidth: w, elevationHeight: h } = this.meta;

    const px = (worldX - bounds.minX) / scale;
    const py = (worldY - bounds.minY) / scale;

    const x0 = Math.floor(px);
    const y0 = Math.floor(py);

    if (x0 < 0 || x0 >= w - 1 || y0 < 0 || y0 >= h - 1) {
      return 0;
    }

    // Bilinear interpolation for smooth elevation
    const fx = px - x0;
    const fy = py - y0;

    const e00 = this.grid[y0 * w + x0];
    const e10 = this.grid[y0 * w + x0 + 1];
    const e01 = this.grid[(y0 + 1) * w + x0];
    const e11 = this.grid[(y0 + 1) * w + x0 + 1];

    return (
      e00 * (1 - fx) * (1 - fy) +
      e10 * fx * (1 - fy) +
      e01 * (1 - fx) * fy +
      e11 * fx * fy
    );
  }

  /**
   * Calculate slope (gradient) in a given direction.
   * Returns the slope as rise/run — positive = uphill, negative = downhill.
   * @param worldX Current position X
   * @param worldY Current position Y
   * @param angle Direction of movement in radians
   */
  getSlope(worldX: number, worldY: number, angle: number): number {
    const sampleDist = 3; // meters ahead to sample
    const dx = Math.cos(angle) * sampleDist;
    const dy = Math.sin(angle) * sampleDist;

    const elevHere = this.getElevation(worldX, worldY);
    const elevAhead = this.getElevation(worldX + dx, worldY + dy);

    return (elevAhead - elevHere) / sampleDist;
  }
}
