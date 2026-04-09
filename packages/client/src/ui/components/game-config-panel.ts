import type { GameConfig } from '@delivery/shared';
import { DEFAULT_GAME_CONFIG } from '@delivery/shared';

/**
 * Admin panel for configuring game options before starting.
 * Returns the current config when the host starts the game.
 */
export class GameConfigPanel {
  private container: HTMLDivElement;
  private config: GameConfig = { ...DEFAULT_GAME_CONFIG };

  constructor(parentEl: HTMLElement) {
    this.container = document.createElement('div');
    this.container.className = 'config-panel';
    this.container.innerHTML = `
      <h3>Configuració de la partida</h3>
      <div class="config-grid">

        <div class="config-group">
          <label class="config-label">Checkpoints</label>
          <input type="number" id="cfg-checkpoints" value="${this.config.numCheckpoints}" min="2" max="15" />
        </div>

        <div class="config-group">
          <label class="config-label">Temps (min)</label>
          <input type="number" id="cfg-time" value="${this.config.timeLimit / 60}" min="1" max="60" step="1" />
        </div>

        <div class="config-group config-toggle">
          <label><input type="checkbox" id="cfg-ortophoto" ${this.config.showOrtophoto ? 'checked' : ''} /> Ortofoto satèl·lit</label>
        </div>

        <div class="config-group config-toggle">
          <label><input type="checkbox" id="cfg-elevation" ${this.config.showElevation ? 'checked' : ''} /> Elevació (desnivells)</label>
        </div>

        <div class="config-group config-toggle">
          <label><input type="checkbox" id="cfg-arrow" ${this.config.showDirectionArrow ? 'checked' : ''} /> Fletxa GPS de direcció</label>
        </div>

        <div class="config-group">
          <label class="config-label">Altres jugadors</label>
          <select id="cfg-players">
            <option value="map" ${this.config.showPlayers === 'map' ? 'selected' : ''}>Mapa + minimapa</option>
            <option value="minimap" ${this.config.showPlayers === 'minimap' ? 'selected' : ''}>Només minimapa</option>
            <option value="none" ${this.config.showPlayers === 'none' ? 'selected' : ''}>No visibles</option>
          </select>
        </div>

        <div class="config-group">
          <label class="config-label">Checkpoints visibles a</label>
          <select id="cfg-checkpoints-vis">
            <option value="map" ${this.config.showCheckpoints === 'map' ? 'selected' : ''}>Mapa + minimapa</option>
            <option value="minimap" ${this.config.showCheckpoints === 'minimap' ? 'selected' : ''}>Només minimapa</option>
          </select>
        </div>

      </div>
    `;

    this.injectStyles();
    parentEl.appendChild(this.container);
  }

  private injectStyles() {
    if (document.getElementById('config-panel-style')) return;
    const style = document.createElement('style');
    style.id = 'config-panel-style';
    style.textContent = `
      .config-panel {
        margin: 16px 0;
        padding: 14px 16px;
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 8px;
      }
      .config-panel h3 {
        font-size: 13px; color: #aaa; margin: 0 0 12px;
      }
      .config-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px 16px;
      }
      .config-group { display: flex; flex-direction: column; gap: 4px; }
      .config-label { font-size: 11px; color: #888; }
      .config-group input[type="number"],
      .config-group select {
        padding: 6px 8px; border-radius: 5px;
        border: 1px solid rgba(255,255,255,0.12);
        background: rgba(255,255,255,0.05); color: #ddd;
        font-size: 13px; outline: none;
      }
      .config-group input:focus, .config-group select:focus {
        border-color: #4CAF50;
      }
      .config-toggle {
        flex-direction: row; align-items: center;
      }
      .config-toggle label {
        font-size: 12px; color: #ccc; cursor: pointer;
        display: flex; align-items: center; gap: 6px;
      }
      .config-toggle input[type="checkbox"] {
        width: 16px; height: 16px; accent-color: #4CAF50;
      }
    `;
    document.head.appendChild(style);
  }

  /** Read the current config from the form inputs */
  getConfig(): GameConfig {
    const el = (id: string) => this.container.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
    return {
      numCheckpoints: parseInt(el('cfg-checkpoints').value, 10) || 5,
      timeLimit: (parseInt(el('cfg-time').value, 10) || 10) * 60,
      showOrtophoto: (el('cfg-ortophoto') as HTMLInputElement).checked,
      showElevation: (el('cfg-elevation') as HTMLInputElement).checked,
      showDirectionArrow: (el('cfg-arrow') as HTMLInputElement).checked,
      showPlayers: el('cfg-players').value as GameConfig['showPlayers'],
      showCheckpoints: (el('cfg-checkpoints-vis') as HTMLSelectElement).value as GameConfig['showCheckpoints'],
    };
  }

  destroy() {
    this.container.remove();
  }
}
