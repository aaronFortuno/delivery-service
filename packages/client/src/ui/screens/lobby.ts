export interface LobbyResult {
  action: 'create' | 'join';
  playerName: string;
  roomCode?: string;
}

/**
 * Show the lobby screen — just name + create/join.
 * Location is chosen later by the host in the waiting room.
 */
export function showLobby(): Promise<LobbyResult> {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.id = 'lobby-overlay';
    overlay.innerHTML = `
      <div class="lobby-panel">
        <h1>Delivery Service</h1>
        <p class="subtitle">Multiplayer route challenge</p>

        <div class="form-group">
          <label>El teu nom</label>
          <input type="text" id="player-name" placeholder="Nom del jugador" maxlength="20" />
        </div>

        <div class="tabs">
          <button class="tab active" data-tab="create">Crear sala</button>
          <button class="tab" data-tab="join">Unir-se</button>
        </div>

        <div id="tab-create" class="tab-content active">
          <p class="tab-desc">Crea una sala i tria la ubicació del mapa al següent pas.</p>
          <button id="btn-create" class="btn-primary">Crear sala</button>
        </div>

        <div id="tab-join" class="tab-content">
          <div class="form-group">
            <label>Codi de sala</label>
            <input type="text" id="room-code" placeholder="XXXXX" maxlength="5"
              style="text-transform:uppercase;letter-spacing:4px;text-align:center;font-size:24px;" />
          </div>
          <button id="btn-join" class="btn-primary">Unir-se</button>
        </div>

        <div id="lobby-error" class="error-msg"></div>
      </div>
    `;

    const style = document.createElement('style');
    style.id = 'lobby-style';
    style.textContent = `
      #lobby-overlay {
        position: fixed; inset: 0; z-index: 200;
        background: #1a1a2e;
        display: flex; align-items: center; justify-content: center;
        font-family: system-ui, -apple-system, sans-serif;
      }
      .lobby-panel {
        background: #16213e;
        border: 1px solid rgba(255,255,255,0.1);
        border-radius: 16px;
        padding: 36px 40px;
        width: 400px; max-width: 95vw;
        color: #e0e0e0;
      }
      .lobby-panel h1 { margin: 0 0 4px; font-size: 28px; color: #fff; }
      .subtitle { margin: 0 0 24px; color: #888; font-size: 14px; }
      .tab-desc { color: #999; font-size: 13px; margin: 0 0 16px; }
      .form-group { margin-bottom: 16px; }
      .form-group label { display: block; margin-bottom: 6px; font-size: 13px; color: #aaa; }
      .form-group input {
        width: 100%; padding: 10px 12px; border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.15);
        background: rgba(255,255,255,0.06); color: #fff;
        font-size: 15px; outline: none;
      }
      .form-group input:focus { border-color: #4CAF50; }
      .tabs {
        display: flex; margin-bottom: 20px;
        border-bottom: 2px solid rgba(255,255,255,0.1);
      }
      .tab {
        flex: 1; padding: 10px; background: none; border: none;
        color: #888; font-size: 14px; cursor: pointer;
        border-bottom: 2px solid transparent; margin-bottom: -2px;
      }
      .tab.active { color: #fff; border-bottom-color: #4CAF50; }
      .tab-content { display: none; }
      .tab-content.active { display: block; }
      .btn-primary {
        width: 100%; padding: 12px; border-radius: 8px;
        border: none; background: #4CAF50; color: #fff;
        font-size: 16px; font-weight: 600; cursor: pointer;
      }
      .btn-primary:hover { background: #43a047; }
      .error-msg { color: #ff5252; font-size: 13px; margin-top: 12px; min-height: 20px; }
    `;

    document.head.appendChild(style);
    document.body.appendChild(overlay);

    // Tab switching
    overlay.querySelectorAll<HTMLButtonElement>('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        overlay.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
        overlay.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
        tab.classList.add('active');
        overlay.querySelector(`#tab-${tab.dataset.tab}`)?.classList.add('active');
      });
    });

    const nameInput = overlay.querySelector<HTMLInputElement>('#player-name')!;
    const errorEl = overlay.querySelector<HTMLDivElement>('#lobby-error')!;

    function cleanup() {
      overlay.remove();
      document.getElementById('lobby-style')?.remove();
    }

    overlay.querySelector('#btn-create')!.addEventListener('click', () => {
      const name = nameInput.value.trim();
      if (!name) { errorEl.textContent = 'Escriu el teu nom'; return; }
      cleanup();
      resolve({ action: 'create', playerName: name });
    });

    overlay.querySelector('#btn-join')!.addEventListener('click', () => {
      const name = nameInput.value.trim();
      const code = overlay.querySelector<HTMLInputElement>('#room-code')!.value.trim().toUpperCase();
      if (!name) { errorEl.textContent = 'Escriu el teu nom'; return; }
      if (!code || code.length < 5) { errorEl.textContent = 'Codi de sala invàlid'; return; }
      cleanup();
      resolve({ action: 'join', playerName: name, roomCode: code });
    });

    nameInput.focus();
  });
}
