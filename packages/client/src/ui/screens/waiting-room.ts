import type { PlayerState, GameConfig } from '@delivery/shared';
import { MapPicker, type MapPickerResult } from '../components/map-picker.js';
import { GameConfigPanel } from '../components/game-config-panel.js';

let overlay: HTMLDivElement | null = null;
let playerListEl: HTMLDivElement | null = null;
let configPanel: GameConfigPanel | null = null;
let startBtnEl: HTMLButtonElement | null = null;
let mapPicker: MapPicker | null = null;
let onStart: (() => void) | null = null;

export function showWaitingRoom(
  roomCode: string,
  isHost: boolean,
  players: PlayerState[],
  callbacks: {
    onLocationConfirmed: (result: MapPickerResult) => void;
    onStartGame: () => void;
  },
): void {
  onStart = callbacks.onStartGame;

  overlay = document.createElement('div');
  overlay.id = 'waiting-overlay';
  overlay.innerHTML = `
    <div class="waiting-panel ${isHost ? 'waiting-panel--host' : ''}">
      <div class="waiting-header">
        <div>
          <h2>Sala de joc</h2>
          <div class="room-code-display">
            <span class="code-label">CODI:</span>
            <span class="code-value">${roomCode}</span>
          </div>
          <p class="hint">Comparteix aquest codi amb els altres jugadors</p>
        </div>
        <div class="players-section">
          <h3>Jugadors <span id="player-count">(${players.length})</span></h3>
          <div id="player-list" class="player-list"></div>
        </div>
      </div>

      ${isHost ? `
        <div class="map-section">
          <h3>Tria la ubicació del joc</h3>
          <div id="map-picker-container"></div>
        </div>
        <div id="start-section" class="start-section" style="display:none">
          <div class="map-ready-msg">Mapa carregat!</div>
          <div id="config-panel-container"></div>
          <div id="elevation-status" class="elevation-status">
            <div class="elev-bar-container">
              <div id="elev-bar" class="elev-bar" style="width:0%"></div>
            </div>
            <span id="elev-text" class="elev-text">Carregant elevació...</span>
          </div>
          <button id="btn-start-game" class="btn-start">Començar partida</button>
          <button id="btn-start-flat" class="btn-start-flat">Començar sense elevació</button>
        </div>
        <div id="loading-section" class="loading-section" style="display:none">
          <div class="loading-spinner"></div>
          <span id="loading-detail">Carregant dades del mapa...</span>
          <button id="btn-cancel-load" class="btn-cancel">Cancel·lar</button>
        </div>
      ` : `
        <div class="wait-status">
          <p class="wait-msg">Esperant que el host triï la ubicació i comenci la partida...</p>
          <div id="elevation-status" class="elevation-status" style="display:none">
            <div class="elev-bar-container">
              <div id="elev-bar" class="elev-bar" style="width:0%"></div>
            </div>
            <span id="elev-text" class="elev-text"></span>
          </div>
        </div>
      `}
    </div>
  `;

  const style = document.createElement('style');
  style.id = 'waiting-style';
  style.textContent = `
    #waiting-overlay {
      position: fixed; inset: 0; z-index: 200;
      background: rgba(10,10,20,0.97);
      display: flex; align-items: flex-start; justify-content: center;
      font-family: system-ui, -apple-system, sans-serif;
      overflow-y: auto; padding: 20px 0;
    }
    .waiting-panel {
      background: #16213e;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 16px;
      padding: 28px 32px;
      width: 450px; max-width: 95vw;
      color: #e0e0e0;
    }
    .waiting-panel--host {
      width: 700px;
    }
    .waiting-header {
      display: flex; gap: 24px; margin-bottom: 20px;
    }
    .waiting-panel:not(.waiting-panel--host) .waiting-header {
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    .waiting-panel h2 { margin: 0 0 12px; font-size: 20px; color: #fff; }
    .room-code-display {
      background: rgba(76,175,80,0.12);
      border: 2px solid #4CAF50;
      border-radius: 10px;
      padding: 10px 16px;
      margin-bottom: 6px;
      text-align: center;
    }
    .code-label { font-size: 10px; color: #888; display: block; margin-bottom: 2px; }
    .code-value {
      font-size: 30px; font-weight: bold; letter-spacing: 5px;
      color: #4CAF50; font-family: 'Courier New', monospace;
    }
    .hint { color: #666; font-size: 11px; margin: 4px 0 0; }
    .players-section { flex: 1; min-width: 150px; }
    .players-section h3 { font-size: 13px; color: #aaa; margin: 0 0 8px; }
    #player-count { color: #4CAF50; }
    .player-list { max-height: 180px; overflow-y: auto; }
    .player-item {
      display: flex; align-items: center; gap: 8px;
      padding: 6px 10px; border-radius: 6px;
      background: rgba(255,255,255,0.04);
      margin-bottom: 3px; font-size: 13px;
    }
    .player-dot { width: 8px; height: 8px; border-radius: 50%; }
    .player-host {
      font-size: 9px; background: rgba(255,215,0,0.2);
      color: #ffd54f; padding: 1px 5px; border-radius: 3px;
      margin-left: auto;
    }
    .map-section { margin-bottom: 16px; }
    .map-section h3 { font-size: 14px; color: #ccc; margin: 0 0 10px; }
    .start-section { text-align: center; }
    .map-ready-msg {
      color: #4CAF50; font-size: 14px; margin-bottom: 12px;
    }
    .elevation-status { margin-bottom: 14px; }
    .elev-bar-container {
      height: 6px; background: rgba(255,255,255,0.1);
      border-radius: 3px; overflow: hidden; margin-bottom: 6px;
    }
    .elev-bar {
      height: 100%; background: #4CAF50;
      border-radius: 3px; transition: width 0.3s;
    }
    .elev-text { font-size: 12px; color: #888; }
    .elev-done { color: #4CAF50; }
    .btn-start {
      width: 100%; padding: 14px; border-radius: 8px;
      border: none; background: #4CAF50; color: #fff;
      font-size: 18px; font-weight: 600; cursor: pointer;
      display: none;
    }
    .btn-start.visible { display: block; }
    .btn-start:hover { background: #43a047; }
    .btn-start-flat {
      width: 100%; padding: 10px; border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.15); background: transparent;
      color: #aaa; font-size: 13px; cursor: pointer;
      margin-top: 8px;
    }
    .btn-start-flat:hover { background: rgba(255,255,255,0.05); color: #fff; }
    .btn-cancel {
      margin-top: 12px; padding: 8px 16px; border-radius: 6px;
      border: 1px solid rgba(255,82,82,0.3); background: transparent;
      color: #ff5252; font-size: 12px; cursor: pointer;
    }
    .btn-cancel:hover { background: rgba(255,82,82,0.1); }
    .loading-section {
      display: flex; align-items: center; justify-content: center;
      gap: 12px; padding: 20px; color: #aaa; font-size: 14px;
    }
    .loading-spinner {
      width: 20px; height: 20px; border: 3px solid rgba(255,255,255,0.1);
      border-top-color: #4CAF50; border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .wait-msg { color: #888; font-size: 14px; text-align: center; padding: 20px 0; }
  `;

  document.head.appendChild(style);
  document.body.appendChild(overlay);

  playerListEl = overlay.querySelector('#player-list');
  updatePlayerList(players);

  // Initialize map picker for host
  if (isHost) {
    const pickerContainer = overlay.querySelector<HTMLDivElement>('#map-picker-container')!;
    mapPicker = new MapPicker(pickerContainer, (result) => {
      // Location confirmed — hide picker, show loading
      const mapSection = overlay!.querySelector<HTMLDivElement>('.map-section')!;
      mapSection.style.display = 'none';
      const loadingSection = overlay!.querySelector<HTMLDivElement>('#loading-section')!;
      loadingSection.style.display = 'flex';

      callbacks.onLocationConfirmed(result);
    });
  }
}

/** Update the loading detail text */
export function updateLoadingDetail(detail: string): void {
  if (!overlay) return;
  const el = overlay.querySelector<HTMLSpanElement>('#loading-detail');
  if (el) el.textContent = detail;
}

/** Setup cancel button callback */
export function onCancelLoad(callback: () => void): void {
  if (!overlay) return;
  const btn = overlay.querySelector<HTMLButtonElement>('#btn-cancel-load');
  if (btn) btn.addEventListener('click', callback);
}

/**
 * Called when map processing fails — restore the map picker so host can retry.
 */
export function showMapError(message: string): void {
  if (!overlay) {
    // Fallback if not in waiting room
    console.warn('Map error:', message);
    return;
  }

  // Hide loading spinner
  const loadingSection = overlay.querySelector<HTMLDivElement>('#loading-section');
  if (loadingSection) loadingSection.style.display = 'none';

  // Show map section again
  const mapSection = overlay.querySelector<HTMLDivElement>('.map-section');
  if (mapSection) mapSection.style.display = 'block';

  // Show error message temporarily
  let errorEl = overlay.querySelector<HTMLDivElement>('#map-error');
  if (!errorEl) {
    errorEl = document.createElement('div');
    errorEl.id = 'map-error';
    errorEl.style.cssText =
      'color:#ff5252;font-size:13px;padding:8px 12px;margin-bottom:12px;' +
      'background:rgba(255,82,82,0.1);border-radius:6px;text-align:center;';
    mapSection?.prepend(errorEl);
  }
  errorEl.textContent = message;
  setTimeout(() => { if (errorEl) errorEl.textContent = ''; }, 6000);
}

/** Called when map data has been loaded — show start section with elevation progress */
export function showStartButton(): void {
  if (!overlay) return;
  const loadingSection = overlay.querySelector<HTMLDivElement>('#loading-section');
  if (loadingSection) loadingSection.style.display = 'none';

  const startSection = overlay.querySelector<HTMLDivElement>('#start-section');
  if (startSection) {
    startSection.style.display = 'block';

    // Create config panel for the host
    const configContainer = overlay.querySelector<HTMLDivElement>('#config-panel-container');
    if (configContainer && !configPanel) {
      configPanel = new GameConfigPanel(configContainer);
    }

    const btnFlat = overlay.querySelector<HTMLButtonElement>('#btn-start-flat');
    if (btnFlat) {
      btnFlat.addEventListener('click', () => { if (onStart) onStart(); });
    }

    startBtnEl = overlay.querySelector('#btn-start-game');
    if (startBtnEl) {
      startBtnEl.addEventListener('click', () => { if (onStart) onStart(); });
    }
  }

  // For non-host: show elevation status
  const elevStatus = overlay.querySelector<HTMLDivElement>('#elevation-status');
  if (elevStatus) elevStatus.style.display = 'block';
}

/** Update elevation loading progress bar */
export function updateElevationProgress(batch: number, totalBatches: number, percent: number): void {
  if (!overlay) return;
  const bar = overlay.querySelector<HTMLDivElement>('#elev-bar');
  const text = overlay.querySelector<HTMLSpanElement>('#elev-text');
  const elevStatus = overlay.querySelector<HTMLDivElement>('#elevation-status');

  if (elevStatus) elevStatus.style.display = 'block';
  if (bar) bar.style.width = `${percent}%`;
  if (text) text.textContent = `Carregant elevació: ${batch}/${totalBatches} (${percent}%)`;
}

/** Called when elevation is ready — show the full start button */
export function showElevationReady(): void {
  if (!overlay) return;
  const bar = overlay.querySelector<HTMLDivElement>('#elev-bar');
  const text = overlay.querySelector<HTMLSpanElement>('#elev-text');
  const btnStart = overlay.querySelector<HTMLButtonElement>('#btn-start-game');
  const btnFlat = overlay.querySelector<HTMLButtonElement>('#btn-start-flat');

  if (bar) bar.style.width = '100%';
  if (text) {
    text.textContent = 'Elevació carregada!';
    text.classList.add('elev-done');
  }
  if (btnStart) btnStart.classList.add('visible');
  if (btnFlat) btnFlat.textContent = 'Començar sense elevació';
}

/** Called when elevation fails */
export function showElevationFailed(): void {
  if (!overlay) return;
  const text = overlay.querySelector<HTMLSpanElement>('#elev-text');
  const btnFlat = overlay.querySelector<HTMLButtonElement>('#btn-start-flat');

  if (text) {
    text.textContent = 'Elevació no disponible — terreny pla';
    text.style.color = '#ff9800';
  }
  // Hide the bar
  const barContainer = overlay.querySelector<HTMLDivElement>('.elev-bar-container');
  if (barContainer) barContainer.style.display = 'none';
  // The flat button is the only option
  if (btnFlat) btnFlat.textContent = 'Començar (terreny pla)';
}

export function updatePlayerList(players: PlayerState[], hostId?: string): void {
  if (!playerListEl) return;

  const countEl = overlay?.querySelector('#player-count');
  if (countEl) countEl.textContent = `(${players.length})`;

  const colors = ['#4CAF50', '#2196F3', '#FF9800', '#E91E63', '#9C27B0', '#00BCD4'];
  playerListEl.innerHTML = players.map((p, i) => {
    const isHostPlayer = hostId ? p.id === hostId : i === 0;
    const color = colors[i % colors.length];
    return `
      <div class="player-item">
        <div class="player-dot" style="background:${color}"></div>
        <span>${escapeHtml(p.name)}</span>
        ${isHostPlayer ? '<span class="player-host">HOST</span>' : ''}
      </div>
    `;
  }).join('');
}

/** Get the current game config from the admin panel */
export function getGameConfig(): GameConfig | null {
  return configPanel?.getConfig() ?? null;
}

export function hideWaitingRoom(): void {
  mapPicker?.destroy();
  mapPicker = null;
  overlay?.remove();
  document.getElementById('waiting-style')?.remove();
  overlay = null;
  playerListEl = null;
  startBtnEl = null;
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
