import type { PlayerResult, Checkpoint } from '@delivery/shared';

const PLAYER_COLORS = ['#4CAF50', '#2196F3', '#FF9800', '#E91E63', '#9C27B0', '#00BCD4', '#CDDC39', '#FF5722', '#3F51B5', '#009688'];

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

function formatDist(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
}

/**
 * Show the end-game results screen with route map and stats table.
 */
export function showResults(
  results: PlayerResult[],
  checkpoints: Checkpoint[],
): void {
  const overlay = document.createElement('div');
  overlay.id = 'results-overlay';

  // Sort by: finished first (by time), then unfinished (by checkpoints visited)
  const sorted = [...results].sort((a, b) => {
    if (a.finished && !b.finished) return -1;
    if (!a.finished && b.finished) return 1;
    if (a.finished && b.finished) return a.totalTime - b.totalTime;
    return b.checkpointTimes.length - a.checkpointTimes.length;
  });

  overlay.innerHTML = `
    <div class="results-panel">
      <h1>Resultats de la partida</h1>

      <div class="results-layout">
        <canvas id="results-map" class="results-map"></canvas>

        <div class="results-table-wrapper">
          <table class="results-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Jugador</th>
                <th>Checkpoints</th>
                <th>Temps</th>
                <th>Distància</th>
              </tr>
            </thead>
            <tbody>
              ${sorted.map((r, i) => {
                const color = PLAYER_COLORS[i % PLAYER_COLORS.length];
                return `
                <tr class="${i === 0 && r.finished ? 'winner' : ''}">
                  <td><div class="color-dot" style="background:${color}"></div></td>
                  <td>${escapeHtml(r.playerName)}</td>
                  <td>${r.checkpointTimes.length}/${checkpoints.length}</td>
                  <td>${r.finished ? formatTime(r.totalTime) : '—'}</td>
                  <td>${formatDist(r.totalDistance)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <button id="results-close" class="results-close">Tornar al lobby</button>
    </div>
  `;

  const style = document.createElement('style');
  style.id = 'results-style';
  style.textContent = `
    #results-overlay {
      position: fixed; inset: 0; z-index: 300;
      background: rgba(10,10,20,0.95);
      display: flex; align-items: center; justify-content: center;
      font-family: system-ui, sans-serif;
      overflow-y: auto; padding: 20px;
    }
    .results-panel {
      background: #16213e;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 16px;
      padding: 32px;
      width: 800px; max-width: 95vw;
      color: #e0e0e0;
    }
    .results-panel h1 {
      margin: 0 0 20px; font-size: 24px; color: #fff; text-align: center;
    }
    .results-layout {
      display: flex; gap: 24px; margin-bottom: 20px;
    }
    @media (max-width: 700px) {
      .results-layout { flex-direction: column; }
    }
    .results-map {
      width: 350px; height: 350px;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 8px;
      background: #2a2a3e;
      flex-shrink: 0;
    }
    .results-table-wrapper { flex: 1; overflow-x: auto; }
    .results-table {
      width: 100%; border-collapse: collapse; font-size: 14px;
    }
    .results-table th {
      text-align: left; padding: 8px 10px;
      border-bottom: 1px solid rgba(255,255,255,0.1);
      color: #888; font-size: 12px;
    }
    .results-table td {
      padding: 8px 10px;
      border-bottom: 1px solid rgba(255,255,255,0.05);
    }
    .results-table .winner td {
      color: #4CAF50; font-weight: bold;
    }
    .color-dot {
      width: 12px; height: 12px; border-radius: 50%; display: inline-block;
    }
    .results-close {
      width: 100%; padding: 14px; border-radius: 8px;
      border: none; background: #4CAF50; color: #fff;
      font-size: 16px; font-weight: 600; cursor: pointer;
    }
    .results-close:hover { background: #43a047; }
  `;

  document.head.appendChild(style);
  document.body.appendChild(overlay);

  // Draw route map on canvas
  drawRouteMap(sorted, checkpoints);

  // Close button
  overlay.querySelector('#results-close')!.addEventListener('click', () => {
    overlay.remove();
    style.remove();
    window.location.reload();
  });
}

function drawRouteMap(results: PlayerResult[], checkpoints: Checkpoint[]) {
  const canvas = document.querySelector<HTMLCanvasElement>('#results-map');
  if (!canvas) return;

  // High DPI
  const dpr = window.devicePixelRatio || 1;
  const size = 350;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  // Find bounds of all routes + checkpoints
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const r of results) {
    for (const p of r.route) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  for (const cp of checkpoints) {
    if (cp.position.x < minX) minX = cp.position.x;
    if (cp.position.y < minY) minY = cp.position.y;
    if (cp.position.x > maxX) maxX = cp.position.x;
    if (cp.position.y > maxY) maxY = cp.position.y;
  }

  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;
  const padding = 20;
  const drawW = size - padding * 2;
  const drawH = size - padding * 2;
  const scale = Math.min(drawW / rangeX, drawH / rangeY);

  const toScreenX = (x: number) => padding + (x - minX) * scale;
  const toScreenY = (y: number) => size - padding - (y - minY) * scale; // flip Y

  // Draw routes
  for (let i = results.length - 1; i >= 0; i--) {
    const r = results[i];
    const color = PLAYER_COLORS[i % PLAYER_COLORS.length];
    if (r.route.length < 2) continue;

    ctx.beginPath();
    ctx.moveTo(toScreenX(r.route[0].x), toScreenY(r.route[0].y));
    for (let j = 1; j < r.route.length; j++) {
      ctx.lineTo(toScreenX(r.route[j].x), toScreenY(r.route[j].y));
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = i === 0 ? 3 : 2;
    ctx.globalAlpha = i === 0 ? 1 : 0.6;
    ctx.stroke();
  }

  ctx.globalAlpha = 1;

  // Draw checkpoints
  for (const cp of checkpoints) {
    const sx = toScreenX(cp.position.x);
    const sy = toScreenY(cp.position.y);

    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#FFA500';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${cp.index + 1}`, sx, sy);
  }
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
