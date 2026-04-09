import type { MapBundle, Building, Point } from '@delivery/shared';

const STREET_COLOR = '#c8c8d4';
const STREET_MINOR_COLOR = '#a8a8b8';

// Building 3D colors
const ROOF_COLOR = '#6a6a80';
const WALL_FRONT_COLOR = '#404058';
const WALL_SIDE_COLOR = '#505068';
const ROOF_OUTLINE = '#55556a';

/**
 * Screen-pixels of extrusion per meter of building height.
 * Divided by zoom at render time to get world-unit offset.
 */
const HEIGHT_PX_PER_METER = 25;

/** Highway types considered minor (drawn thinner/darker) */
const MINOR_HIGHWAYS = new Set(['footway', 'cycleway', 'path', 'service']);

function tracePath(ctx: CanvasRenderingContext2D, polygon: Point[]) {
  ctx.beginPath();
  ctx.moveTo(polygon[0].x, polygon[0].y);
  for (let i = 1; i < polygon.length; i++) {
    ctx.lineTo(polygon[i].x, polygon[i].y);
  }
  ctx.closePath();
}

export function renderStreets(ctx: CanvasRenderingContext2D, map: MapBundle) {
  ctx.fillStyle = STREET_MINOR_COLOR;
  for (const street of map.streets) {
    if (MINOR_HIGHWAYS.has(street.type)) {
      tracePath(ctx, street.polygon);
      ctx.fill();
    }
  }

  ctx.fillStyle = STREET_COLOR;
  for (const street of map.streets) {
    if (!MINOR_HIGHWAYS.has(street.type)) {
      tracePath(ctx, street.polygon);
      ctx.fill();
    }
  }
}

/**
 * Render buildings as 2.5D extruded volumes.
 * The extrusion direction follows the camera rotation so buildings always
 * project "up" on screen regardless of which direction the player faces.
 *
 * @param zoom Camera zoom (pixels per meter)
 * @param cameraAngle Camera rotation in radians (player facing direction)
 */
export function renderBuildings(
  ctx: CanvasRenderingContext2D,
  map: MapBundle,
  zoom: number,
  cameraAngle: number,
) {
  const hScale = HEIGHT_PX_PER_METER / zoom;

  // "Screen up" direction in world coordinates.
  // The camera applies rotation -cameraAngle + π/2, so screen-up in world is:
  const upAngle = cameraAngle;
  const upDx = Math.cos(upAngle) * hScale;
  const upDy = Math.sin(upAngle) * hScale;

  // Sort buildings: those further in the "up" direction drawn first (painter's algorithm)
  // Project each building center onto the camera's forward axis
  const cosUp = Math.cos(upAngle);
  const sinUp = Math.sin(upAngle);

  const sorted = [...map.buildings].sort((a, b) => {
    const aCenterDot = avgDot(a.polygon, cosUp, sinUp);
    const bCenterDot = avgDot(b.polygon, cosUp, sinUp);
    return bCenterDot - aCenterDot; // farther (higher dot product) drawn first
  });

  for (const building of sorted) {
    const poly = building.polygon;
    if (poly.length < 3) continue;

    const h = building.height;
    const offX = upDx * h;
    const offY = upDy * h;

    // Roof = base offset in the screen-up direction
    const roof = poly.map((p) => ({ x: p.x + offX, y: p.y + offY }));

    // Draw wall faces
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const b0 = poly[i], b1 = poly[j];
      const r0 = roof[i], r1 = roof[j];

      // Wall normal in world space
      const edgeDx = b1.x - b0.x;
      const edgeDy = b1.y - b0.y;
      // Outward normal (perpendicular, pointing right of edge direction)
      const nx = -edgeDy;
      const ny = edgeDx;

      // Only draw walls facing the viewer.
      // The viewer looks in the -up direction, so visible if dot(normal, -up) > 0
      const dotViewer = -(nx * cosUp + ny * sinUp);
      if (dotViewer <= 0) continue;

      // Shade based on angle: more frontal = darker (front wall), more oblique = lighter (side wall)
      const brightness = dotViewer / Math.sqrt(nx * nx + ny * ny);
      ctx.fillStyle = brightness > 0.7 ? WALL_FRONT_COLOR : WALL_SIDE_COLOR;

      ctx.beginPath();
      ctx.moveTo(b0.x, b0.y);
      ctx.lineTo(b1.x, b1.y);
      ctx.lineTo(r1.x, r1.y);
      ctx.lineTo(r0.x, r0.y);
      ctx.closePath();
      ctx.fill();
    }

    // Roof
    ctx.fillStyle = ROOF_COLOR;
    tracePath(ctx, roof);
    ctx.fill();
    ctx.strokeStyle = ROOF_OUTLINE;
    ctx.lineWidth = 0.3;
    ctx.stroke();
  }
}

/** Average dot product of polygon vertices with a direction */
function avgDot(polygon: Point[], cx: number, cy: number): number {
  let sum = 0;
  for (const p of polygon) {
    sum += p.x * cx + p.y * cy;
  }
  return sum / polygon.length;
}

// Backwards compat
export interface BackgroundCache { _unused: true; }
export function renderBackground(_map: MapBundle): BackgroundCache {
  return { _unused: true };
}
