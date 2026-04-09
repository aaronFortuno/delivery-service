import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface MapPickerResult {
  lat: number;
  lon: number;
}

/**
 * Interactive Leaflet map for the host to pick the game location.
 * Includes address search via Nominatim geocoding.
 */
export class MapPicker {
  private container: HTMLDivElement;
  private map: L.Map | null = null;
  private marker: L.Marker | null = null;
  private circle: L.Circle | null = null;
  private selectedLat = 41.3888;
  private selectedLon = 2.1590;
  private radius = 600;
  private onConfirm: ((result: MapPickerResult) => void) | null = null;

  constructor(parentEl: HTMLElement, onConfirm: (result: MapPickerResult) => void) {
    this.onConfirm = onConfirm;

    this.container = document.createElement('div');
    this.container.className = 'map-picker';
    this.container.innerHTML = `
      <div class="mp-search-bar">
        <input type="text" id="mp-search" placeholder="Cerca una adreça o lloc..." />
        <button id="mp-search-btn">Cercar</button>
      </div>
      <div id="mp-search-results" class="mp-results"></div>
      <div id="mp-leaflet" class="mp-map"></div>
      <div class="mp-info">
        <span id="mp-coords"></span>
        <span id="mp-hint">Fes clic al mapa per triar el centre del joc</span>
      </div>
      <button id="mp-confirm" class="mp-confirm-btn" disabled>Confirmar ubicació</button>
    `;

    parentEl.appendChild(this.container);
    this.injectStyles();
    this.initMap();
    this.setupSearch();
    this.setupConfirm();
  }

  private injectStyles() {
    if (document.getElementById('map-picker-style')) return;
    const style = document.createElement('style');
    style.id = 'map-picker-style';
    style.textContent = `
      .map-picker {
        width: 100%; display: flex; flex-direction: column; gap: 8px;
      }
      .mp-search-bar {
        display: flex; gap: 6px;
      }
      .mp-search-bar input {
        flex: 1; padding: 8px 12px; border-radius: 6px;
        border: 1px solid rgba(255,255,255,0.15);
        background: rgba(255,255,255,0.06); color: #fff;
        font-size: 14px; outline: none;
      }
      .mp-search-bar input:focus { border-color: #4CAF50; }
      .mp-search-bar button {
        padding: 8px 16px; border-radius: 6px; border: none;
        background: #4CAF50; color: #fff; font-size: 13px;
        cursor: pointer; white-space: nowrap;
      }
      .mp-search-bar button:hover { background: #43a047; }
      .mp-results {
        max-height: 150px; overflow-y: auto;
      }
      .mp-result-item {
        padding: 8px 12px; cursor: pointer; font-size: 13px;
        color: #ccc; border-radius: 4px;
      }
      .mp-result-item:hover {
        background: rgba(76,175,80,0.15); color: #fff;
      }
      .mp-map {
        width: 100%; height: 350px; border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.1);
      }
      .mp-info {
        display: flex; justify-content: space-between; align-items: center;
        font-size: 12px; color: #888;
      }
      #mp-coords {
        font-family: 'Courier New', monospace; color: #aaa;
      }
      .mp-confirm-btn {
        padding: 12px; border-radius: 8px; border: none;
        background: #4CAF50; color: #fff;
        font-size: 15px; font-weight: 600; cursor: pointer;
      }
      .mp-confirm-btn:hover { background: #43a047; }
      .mp-confirm-btn:disabled {
        background: #444; color: #888; cursor: not-allowed;
      }
      /* Fix Leaflet tiles in dark background */
      .mp-map .leaflet-tile-pane { filter: none; }
    `;
    document.head.appendChild(style);
  }

  private initMap() {
    const mapEl = this.container.querySelector<HTMLDivElement>('#mp-leaflet')!;

    this.map = L.map(mapEl, {
      center: [this.selectedLat, this.selectedLon],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(this.map);

    // Click to place marker
    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.setLocation(e.latlng.lat, e.latlng.lng);
    });

    // Fix Leaflet rendering issue when container is initially hidden
    setTimeout(() => this.map?.invalidateSize(), 100);
  }

  private setLocation(lat: number, lon: number) {
    this.selectedLat = lat;
    this.selectedLon = lon;

    // Update marker
    if (this.marker) {
      this.marker.setLatLng([lat, lon]);
    } else {
      this.marker = L.marker([lat, lon]).addTo(this.map!);
    }

    // Update radius circle
    if (this.circle) {
      this.circle.setLatLng([lat, lon]);
    } else {
      this.circle = L.circle([lat, lon], {
        radius: this.radius,
        color: '#4CAF50',
        fillColor: '#4CAF50',
        fillOpacity: 0.08,
        weight: 2,
      }).addTo(this.map!);
    }

    // Update UI
    const coordsEl = this.container.querySelector('#mp-coords')!;
    coordsEl.textContent = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;

    const hintEl = this.container.querySelector('#mp-hint')!;
    hintEl.textContent = 'Ubicació seleccionada';

    const confirmBtn = this.container.querySelector<HTMLButtonElement>('#mp-confirm')!;
    confirmBtn.disabled = false;
  }

  private setupSearch() {
    const input = this.container.querySelector<HTMLInputElement>('#mp-search')!;
    const btn = this.container.querySelector<HTMLButtonElement>('#mp-search-btn')!;
    const resultsEl = this.container.querySelector<HTMLDivElement>('#mp-search-results')!;

    const doSearch = async () => {
      const query = input.value.trim();
      if (!query) return;

      btn.textContent = '...';
      btn.disabled = true;
      resultsEl.innerHTML = '';

      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1`;
        const res = await fetch(url, {
          headers: { 'User-Agent': 'DeliveryServiceGame/1.0' },
        });
        const results = await res.json() as Array<{
          lat: string; lon: string; display_name: string;
        }>;

        if (results.length === 0) {
          resultsEl.innerHTML = '<div class="mp-result-item" style="color:#888">Cap resultat trobat</div>';
        } else {
          for (const r of results) {
            const item = document.createElement('div');
            item.className = 'mp-result-item';
            item.textContent = r.display_name;
            item.addEventListener('click', () => {
              const lat = parseFloat(r.lat);
              const lon = parseFloat(r.lon);
              this.setLocation(lat, lon);
              this.map?.setView([lat, lon], 16);
              resultsEl.innerHTML = '';
            });
            resultsEl.appendChild(item);
          }
        }
      } catch (err) {
        resultsEl.innerHTML = '<div class="mp-result-item" style="color:#ff5252">Error cercant</div>';
      }

      btn.textContent = 'Cercar';
      btn.disabled = false;
    };

    btn.addEventListener('click', doSearch);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doSearch();
    });
  }

  private setupConfirm() {
    const btn = this.container.querySelector<HTMLButtonElement>('#mp-confirm')!;
    btn.addEventListener('click', () => {
      if (this.onConfirm) {
        this.onConfirm({ lat: this.selectedLat, lon: this.selectedLon });
      }
    });
  }

  destroy() {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
    this.container.remove();
  }
}
