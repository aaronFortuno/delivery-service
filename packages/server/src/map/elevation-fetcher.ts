/**
 * Fetch elevation data from OpenTopoData API (SRTM 30m resolution).
 * Free, fast, no API key needed. Max 100 points per request.
 */

const API_URL = 'https://api.opentopodata.org/v1/srtm30m';
const BATCH_SIZE = 100;
const BATCH_TIMEOUT = 10_000;
const BATCH_DELAY = 1100;

export interface ElevationProgress {
  batch: number;
  totalBatches: number;
  percent: number;
}

export interface ElevationResult {
  grid: Float32Array;
  width: number;
  height: number;
}

export async function fetchElevationGrid(
  centerLat: number,
  centerLon: number,
  radiusMeters: number,
  resolution: number,
  onProgress?: (progress: ElevationProgress) => void,
): Promise<ElevationResult> {
  const diameter = radiusMeters * 2;
  const width = Math.ceil(diameter / resolution);
  const height = Math.ceil(diameter / resolution);

  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  const metersPerDegreeLat = 111_320;

  const locations: Array<{ lat: number; lon: number }> = [];
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const worldX = -radiusMeters + col * resolution;
      const worldY = -radiusMeters + row * resolution;
      locations.push({
        lat: centerLat + worldY / metersPerDegreeLat,
        lon: centerLon + worldX / (cosLat * metersPerDegreeLat),
      });
    }
  }

  const totalBatches = Math.ceil(locations.length / BATCH_SIZE);
  console.log(`Fetching elevation: ${width}x${height} = ${locations.length} points (${resolution}m res, ${totalBatches} batches)`);

  const allElevations: number[] = [];

  for (let i = 0; i < locations.length; i += BATCH_SIZE) {
    const batch = locations.slice(i, i + BATCH_SIZE);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;

    // Report progress
    onProgress?.({
      batch: batchNum,
      totalBatches,
      percent: Math.round((batchNum / totalBatches) * 100),
    });

    const locStr = batch.map((l) => `${l.lat.toFixed(5)},${l.lon.toFixed(5)}`).join('|');

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), BATCH_TIMEOUT);

      const res = await fetch(`${API_URL}?locations=${locStr}`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        console.warn(`Elevation batch ${batchNum}/${totalBatches} failed: HTTP ${res.status}`);
        return createFlatGrid(width, height);
      }

      const data = await res.json() as {
        results: Array<{ elevation: number | null }>;
        status: string;
      };

      if (data.status !== 'OK') {
        console.warn(`Elevation batch ${batchNum}/${totalBatches} status: ${data.status}`);
        return createFlatGrid(width, height);
      }

      for (const r of data.results) {
        allElevations.push(r.elevation ?? 0);
      }

      if (i + BATCH_SIZE < locations.length) {
        await new Promise((r) => setTimeout(r, BATCH_DELAY));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`Elevation batch ${batchNum}/${totalBatches} error: ${msg}`);
      return createFlatGrid(width, height);
    }
  }

  // Final 100%
  onProgress?.({ batch: totalBatches, totalBatches, percent: 100 });

  const grid = new Float32Array(allElevations);
  const min = Math.min(...allElevations);
  const max = Math.max(...allElevations);
  console.log(`Elevation loaded: ${width}x${height}, range: ${min.toFixed(1)}m - ${max.toFixed(1)}m, delta: ${(max - min).toFixed(1)}m`);

  return { grid, width, height };
}

function createFlatGrid(width: number, height: number): ElevationResult {
  console.log(`Using flat terrain fallback (${width}x${height})`);
  return { grid: new Float32Array(width * height), width, height };
}
