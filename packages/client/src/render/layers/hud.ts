import type { VehicleDefinition } from '@delivery/shared';
import type { GameStats } from '../../game/game-stats.js';

const PANEL_BG = 'rgba(10, 10, 20, 0.7)';
const PANEL_BORDER = 'rgba(255, 255, 255, 0.1)';
const TEXT_PRIMARY = '#e8e8f0';
const TEXT_SECONDARY = '#a0a0b0';
const TEXT_ACCENT = '#ffd54f';

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function formatSpeed(kmh: number): string {
  return kmh.toFixed(1);
}

function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}

/**
 * Draw a rounded rectangle.
 */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/**
 * Render the full game HUD overlay.
 * Called with identity transform (screen coordinates).
 */
export function renderHUD(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  stats: GameStats,
  vehicle: VehicleDefinition,
  slope: number = 0,
  elevation: number = 0,
  elevationPercent: number = -1,
  missionInfo?: {
    totalCheckpoints: number;
    visitedCount: number;
    nearestName: string;
    showDirectionArrow: boolean;
    nearestDist: number;
    nearestAngle: number; // radians, relative to screen up
    timeRemainingMs: number;
    finished: boolean;
  },
) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // === Bottom-left: Speedometer panel ===
  const speedPanelW = 180;
  const speedPanelH = 135;
  const speedPanelX = 16;
  const speedPanelY = canvasHeight - speedPanelH - 16;

  roundRect(ctx, speedPanelX, speedPanelY, speedPanelW, speedPanelH, 8);
  ctx.fillStyle = PANEL_BG;
  ctx.fill();
  ctx.strokeStyle = PANEL_BORDER;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Current speed — big number
  const currentKmh = stats.toRealKmh(stats.currentSpeed);
  ctx.fillStyle = TEXT_PRIMARY;
  ctx.font = 'bold 36px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(formatSpeed(currentKmh), speedPanelX + speedPanelW - 48, speedPanelY + 10);

  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = TEXT_SECONDARY;
  ctx.textAlign = 'left';
  ctx.fillText('km/h', speedPanelX + speedPanelW - 44, speedPanelY + 24);

  // Vehicle name with color indicator
  ctx.fillStyle = vehicle.color;
  ctx.beginPath();
  ctx.arc(speedPanelX + 16, speedPanelY + 22, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = TEXT_PRIMARY;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(vehicle.name, speedPanelX + 26, speedPanelY + 26);

  // Speed bar
  const barX = speedPanelX + 12;
  const barY = speedPanelY + 54;
  const barW = speedPanelW - 24;
  const barH = 6;
  const maxDisplayKmh = stats.toRealKmh(vehicle.baseSpeed);
  const speedRatio = Math.min(1, currentKmh / maxDisplayKmh);

  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  roundRect(ctx, barX, barY, barW, barH, 3);
  ctx.fill();

  if (speedRatio > 0) {
    const gradient = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    gradient.addColorStop(0, vehicle.color);
    gradient.addColorStop(1, '#ff5252');
    ctx.fillStyle = gradient;
    roundRect(ctx, barX, barY, barW * speedRatio, barH, 3);
    ctx.fill();
  }

  // Avg speed + max speed row
  const avgKmh = stats.toRealKmh(stats.averageSpeed);
  const maxKmh = stats.toRealKmh(stats.maxSpeed);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = TEXT_SECONDARY;
  ctx.textAlign = 'left';
  ctx.fillText(`Avg ${formatSpeed(avgKmh)}`, speedPanelX + 12, speedPanelY + 76);
  ctx.textAlign = 'center';
  ctx.fillText('·', speedPanelX + speedPanelW / 2, speedPanelY + 76);
  ctx.textAlign = 'right';
  ctx.fillText(`Max ${formatSpeed(maxKmh)}`, speedPanelX + speedPanelW - 12, speedPanelY + 76);

  // Distance + slope row
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_ACCENT;
  ctx.fillText(
    formatDistance(stats.toRealMeters(stats.totalDistance)),
    speedPanelX + 12,
    speedPanelY + 96,
  );

  // Slope indicator
  if (Math.abs(slope) > 0.005) {
    const slopePercent = (slope * 100).toFixed(1);
    const isUphill = slope > 0;
    ctx.textAlign = 'right';
    ctx.fillStyle = isUphill ? '#ff5252' : '#4CAF50';
    ctx.fillText(
      `${isUphill ? '▲' : '▼'} ${Math.abs(parseFloat(slopePercent))}%`,
      speedPanelX + speedPanelW - 12,
      speedPanelY + 96,
    );
  }

  // Elevation row
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  if (elevation > 0) {
    ctx.fillStyle = TEXT_SECONDARY;
    ctx.fillText(`Alt: ${elevation.toFixed(0)}m`, speedPanelX + 12, speedPanelY + 116);
  } else if (elevationPercent >= 0 && elevationPercent < 100) {
    ctx.fillStyle = '#666';
    ctx.fillText(`Alt: carregant ${elevationPercent}%`, speedPanelX + 12, speedPanelY + 116);
  } else {
    ctx.fillStyle = '#555';
    ctx.fillText('Alt: --', speedPanelX + 12, speedPanelY + 116);
  }

  // Slope bar visual
  if (Math.abs(slope) > 0.002) {
    const barCenterX = speedPanelX + speedPanelW / 2 + 20;
    const barY2 = speedPanelY + 116;
    const barMaxW = 50;
    const slopeFraction = Math.max(-1, Math.min(1, slope * 10));
    const barW = Math.abs(slopeFraction) * barMaxW;
    ctx.fillStyle = slopeFraction > 0 ? 'rgba(255,82,82,0.5)' : 'rgba(76,175,80,0.5)';
    if (slopeFraction > 0) {
      ctx.fillRect(barCenterX, barY2 - 4, barW, 6);
    } else {
      ctx.fillRect(barCenterX - barW, barY2 - 4, barW, 6);
    }
    // Center tick
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(barCenterX - 0.5, barY2 - 5, 1, 8);
  }

  // === Top-right: Timer panel ===
  const timerPanelW = 110;
  const timerPanelH = 44;
  const timerPanelX = canvasWidth - timerPanelW - 16;
  const timerPanelY = 16;

  roundRect(ctx, timerPanelX, timerPanelY, timerPanelW, timerPanelH, 8);
  ctx.fillStyle = PANEL_BG;
  ctx.fill();
  ctx.strokeStyle = PANEL_BORDER;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Timer icon (simple clock)
  ctx.fillStyle = TEXT_SECONDARY;
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('⏱', timerPanelX + 10, timerPanelY + 28);

  // Time value
  ctx.fillStyle = TEXT_PRIMARY;
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    formatTime(stats.elapsedTime),
    timerPanelX + timerPanelW / 2 + 6,
    timerPanelY + 30,
  );

  // === Top-left: Mission panel ===
  if (missionInfo && missionInfo.totalCheckpoints > 0) {
    const mpW = 220;
    const mpH = missionInfo.finished ? 50 : 90;
    const mpX = 16;
    const mpY = 16;

    roundRect(ctx, mpX, mpY, mpW, mpH, 8);
    ctx.fillStyle = PANEL_BG;
    ctx.fill();
    ctx.strokeStyle = PANEL_BORDER;
    ctx.lineWidth = 1;
    ctx.stroke();

    if (missionInfo.finished) {
      ctx.fillStyle = '#4CAF50';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Missió completada!', mpX + mpW / 2, mpY + 30);
    } else {
      // Progress: "Lliuraments: 2/5"
      ctx.fillStyle = TEXT_PRIMARY;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Lliuraments: ${missionInfo.visitedCount}/${missionInfo.totalCheckpoints}`, mpX + 12, mpY + 20);

      // Time remaining
      const timeRemSec = Math.max(0, Math.floor(missionInfo.timeRemainingMs / 1000));
      const mins = Math.floor(timeRemSec / 60);
      const secs = timeRemSec % 60;
      const timeStr = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = timeRemSec < 60 ? '#ff5252' : TEXT_SECONDARY;
      ctx.font = 'bold 13px "Courier New", monospace';
      ctx.fillText(timeStr, mpX + mpW - 12, mpY + 20);

      // Nearest checkpoint name + distance
      if (missionInfo.nearestName) {
        ctx.textAlign = 'left';
        ctx.fillStyle = TEXT_ACCENT;
        ctx.font = '12px system-ui, sans-serif';
        const distStr = missionInfo.nearestDist >= 1000
          ? `${(missionInfo.nearestDist / 1000).toFixed(1)}km`
          : `${Math.round(missionInfo.nearestDist)}m`;
        ctx.fillText(`→ ${missionInfo.nearestName}`, mpX + 12, mpY + 42);
        ctx.fillStyle = TEXT_SECONDARY;
        ctx.fillText(distStr, mpX + 12, mpY + 58);

        // Direction arrow (configurable by admin)
        if (missionInfo.showDirectionArrow) {
        const arrowX = mpX + mpW - 30;
        const arrowY = mpY + 52;
        const arrowSize = 12;
        ctx.save();
        ctx.translate(arrowX, arrowY);
        ctx.rotate(missionInfo.nearestAngle);
        ctx.beginPath();
        ctx.moveTo(0, -arrowSize);
        ctx.lineTo(-arrowSize * 0.5, arrowSize * 0.3);
        ctx.lineTo(arrowSize * 0.5, arrowSize * 0.3);
        ctx.closePath();
        ctx.fillStyle = TEXT_ACCENT;
        ctx.fill();
        ctx.restore();
        } // end showDirectionArrow
      }

      // Progress bar
      const barX = mpX + 12;
      const barY = mpY + 72;
      const barW = mpW - 24;
      const barH = 5;
      const progress = missionInfo.visitedCount / missionInfo.totalCheckpoints;
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      roundRect(ctx, barX, barY, barW, barH, 2);
      ctx.fill();
      ctx.fillStyle = '#4CAF50';
      roundRect(ctx, barX, barY, barW * progress, barH, 2);
      ctx.fill();
    }
  } else {
    // No mission — show controls hint
    ctx.fillStyle = 'rgba(10, 10, 20, 0.5)';
    roundRect(ctx, 16, 16, 175, 26, 6);
    ctx.fill();
    ctx.fillStyle = TEXT_SECONDARY;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD / fletxes per moure\'t', 28, 33);
  }

  ctx.restore();
}
