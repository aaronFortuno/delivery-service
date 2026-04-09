import * as THREE from 'three';
import type { MapBundle } from '@delivery/shared';

const STREET_LABEL_COLOR = '#e8e8f0';
const POI_LABEL_COLOR = '#ffd54f';
const POI_DOT_COLOR = '#ffd54f';

/**
 * Render street names and POI labels on the HUD canvas
 * by projecting 3D positions to screen coordinates.
 */
export function renderLabels(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  map: MapBundle,
  camera: THREE.PerspectiveCamera,
) {
  ctx.save();

  const halfW = canvasWidth / 2;
  const halfH = canvasHeight / 2;
  const vec = new THREE.Vector3();

  // Street names
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = STREET_LABEL_COLOR;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 0.7;

  for (const street of map.streets) {
    if (!street.name || street.centerline.length < 2) continue;

    // Only label longer streets
    const cl = street.centerline;
    const dx = cl[cl.length - 1].x - cl[0].x;
    const dy = cl[cl.length - 1].y - cl[0].y;
    if (Math.sqrt(dx * dx + dy * dy) < 40) continue;

    const mid = Math.floor(cl.length / 2);
    vec.set(cl[mid].x, cl[mid].y, 1);
    vec.project(camera);

    // Skip if behind camera
    if (vec.z > 1) continue;

    const sx = (vec.x * halfW) + halfW;
    const sy = -(vec.y * halfH) + halfH;

    // Skip if off screen
    if (sx < -100 || sx > canvasWidth + 100 || sy < -50 || sy > canvasHeight + 50) continue;

    ctx.fillText(street.name, sx, sy);
  }

  // POIs
  ctx.globalAlpha = 0.9;
  for (const poi of map.pois) {
    vec.set(poi.position.x, poi.position.y, 1);
    vec.project(camera);

    if (vec.z > 1) continue;

    const sx = (vec.x * halfW) + halfW;
    const sy = -(vec.y * halfH) + halfH;

    if (sx < -100 || sx > canvasWidth + 100 || sy < -50 || sy > canvasHeight + 50) continue;

    // Dot
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fillStyle = POI_DOT_COLOR;
    ctx.fill();

    // Name
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = POI_LABEL_COLOR;
    ctx.textAlign = 'left';
    ctx.fillText(poi.name, sx + 6, sy);
  }

  ctx.restore();
}
