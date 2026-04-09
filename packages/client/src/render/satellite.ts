import * as THREE from 'three';
import { latLonToMeters } from '@delivery/shared';

/**
 * Download satellite/orthophoto tiles and composite them into a Three.js texture.
 *
 * Sources (in priority order):
 * 1. PNOA (Spain) — 25cm resolution, covers all of Spain
 * 2. ESRI World Imagery — global fallback
 */

/** PNOA uses TMS (Y-flipped), ESRI uses ZYX */
const PROVIDERS = {
  pnoa: {
    name: 'PNOA',
    /** TMS format: z/x/y_tms */
    getUrl: (z: number, x: number, yXYZ: number) => {
      const yTMS = (2 ** z) - 1 - yXYZ;
      return `https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/${z}/${x}/${yTMS}.jpeg`;
    },
    maxZoom: 19,
  },
  esri: {
    name: 'ESRI',
    getUrl: (z: number, x: number, yXYZ: number) =>
      `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${yXYZ}/${x}`,
    maxZoom: 18,
  },
};

const TILE_SIZE = 256;

function latLonToTile(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const n = 2 ** zoom;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n);
  return { x, y };
}

function tileBoundsLatLon(tx: number, ty: number, zoom: number): { north: number; south: number; west: number; east: number } {
  const n = 2 ** zoom;
  const west = (tx / n) * 360 - 180;
  const east = ((tx + 1) / n) * 360 - 180;
  const north = (Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n))) * 180) / Math.PI;
  const south = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + 1)) / n))) * 180) / Math.PI;
  return { north, south, west, east };
}

export async function loadSatelliteTexture(
  centerLat: number,
  centerLon: number,
  radiusMeters: number,
): Promise<{
  texture: THREE.CanvasTexture;
  /** Exact game-world bounds (meters from center) of the tile composite */
  westM: number; eastM: number; northM: number; southM: number;
} | null> {
  try {
    // Select provider: PNOA for Spain (lat 35-44, lon -10 to 5), ESRI for rest
    const isSpain = centerLat >= 35 && centerLat <= 44 && centerLon >= -10 && centerLon <= 5;
    const provider = isSpain ? PROVIDERS.pnoa : PROVIDERS.esri;

    // Higher zoom for PNOA (better resolution)
    let zoom: number;
    if (radiusMeters < 300) zoom = 18;
    else if (radiusMeters < 600) zoom = 17;
    else if (radiusMeters < 1200) zoom = 16;
    else if (radiusMeters < 2500) zoom = 15;
    else zoom = 14;
    zoom = Math.min(zoom, provider.maxZoom);

    console.log(`Satellite: using ${provider.name} at zoom ${zoom}`);

    // Find tile range
    const cosLat = Math.cos((centerLat * Math.PI) / 180);
    const dLat = radiusMeters / 111320;
    const dLon = radiusMeters / (cosLat * 111320);

    const topLeft = latLonToTile(centerLat + dLat, centerLon - dLon, zoom);
    const bottomRight = latLonToTile(centerLat - dLat, centerLon + dLon, zoom);

    const tilesX = bottomRight.x - topLeft.x + 1;
    const tilesY = bottomRight.y - topLeft.y + 1;

    if (tilesX * tilesY > 64) {
      console.warn(`Too many satellite tiles (${tilesX}x${tilesY}), skipping`);
      return null;
    }

    console.log(`Loading ${tilesX}x${tilesY} ${provider.name} tiles at zoom ${zoom}`);

    const canvas = document.createElement('canvas');
    canvas.width = tilesX * TILE_SIZE;
    canvas.height = tilesY * TILE_SIZE;
    const ctx = canvas.getContext('2d')!;

    const promises: Promise<void>[] = [];
    for (let dy = 0; dy < tilesY; dy++) {
      for (let dx = 0; dx < tilesX; dx++) {
        const tx = topLeft.x + dx;
        const tyXYZ = topLeft.y + dy;
        const url = provider.getUrl(zoom, tx, tyXYZ);
        promises.push(
          new Promise<void>((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => { ctx.drawImage(img, dx * TILE_SIZE, dy * TILE_SIZE); resolve(); };
            img.onerror = () => resolve();
            img.src = url;
          }),
        );
      }
    }

    await Promise.all(promises);

    // Calculate EXACT world-space bounds using the same latLonToMeters as OSM parser
    // This ensures perfect alignment with the street/building data
    // NW corner = north/west edges of the top-left tile
    const tlBounds = tileBoundsLatLon(topLeft.x, topLeft.y, zoom);
    // SE corner = south/east edges of the bottom-right tile (NOT +1!)
    const brBounds = tileBoundsLatLon(bottomRight.x, bottomRight.y, zoom);

    // Convert to game-world meters using EXACTLY the same function as OSM parser
    const nw = latLonToMeters(tlBounds.north, tlBounds.west, centerLat, centerLon);
    const se = latLonToMeters(brBounds.south, brBounds.east, centerLat, centerLon);

    console.log(`Satellite bounds: NW=(${nw.x.toFixed(0)}, ${nw.y.toFixed(0)}) SE=(${se.x.toFixed(0)}, ${se.y.toFixed(0)})`);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;

    return {
      texture,
      westM: nw.x,
      eastM: se.x,
      southM: se.y,
      northM: nw.y,
    };
  } catch (err) {
    console.warn('Satellite texture load failed:', err);
    return null;
  }
}
