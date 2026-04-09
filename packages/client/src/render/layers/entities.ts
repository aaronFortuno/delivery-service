import type { VehicleDefinition } from '@delivery/shared';

/**
 * Draw a player vehicle as a directional triangle.
 * Assumes the camera transform is already applied to ctx.
 *
 * @param x World X position (meters)
 * @param y World Y position (meters)
 * @param angle Facing angle in radians
 * @param vehicle Vehicle definition (for color)
 * @param isLocal Whether this is the local player (drawn slightly larger)
 */
export function drawVehicle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  vehicle: VehicleDefinition,
  isLocal: boolean,
) {
  const size = isLocal ? 3 : 2.5; // meters

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Vehicle body — pointed triangle
  ctx.beginPath();
  ctx.moveTo(size, 0);                         // nose
  ctx.lineTo(-size * 0.6, size * 0.5);         // back left
  ctx.lineTo(-size * 0.4, 0);                  // back indent
  ctx.lineTo(-size * 0.6, -size * 0.5);        // back right
  ctx.closePath();

  ctx.fillStyle = vehicle.color;
  ctx.fill();

  // Outline
  ctx.strokeStyle = isLocal ? '#ffffff' : 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 0.3;
  ctx.stroke();

  // Direction indicator dot at the nose
  if (isLocal) {
    ctx.beginPath();
    ctx.arc(size * 0.7, 0, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  ctx.restore();
}
