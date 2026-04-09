import { boundingBox } from '@delivery/shared';

/** Raw OSM element from Overpass API response */
export interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  tags?: Record<string, string>;
  lat?: number;
  lon?: number;
  geometry?: Array<{ lat: number; lon: number }>;
  nodes?: number[];
}

export interface OsmResponse {
  elements: OsmElement[];
}

/** Multiple Overpass endpoints for fallback */
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

/**
 * Fetch OSM data (streets, buildings, POIs) for a circular area.
 * Tries multiple Overpass API endpoints as fallback.
 */
export async function fetchOsmData(
  centerLat: number,
  centerLon: number,
  radiusMeters: number,
  onProgress?: (msg: string) => void,
): Promise<OsmResponse> {
  const bbox = boundingBox(centerLat, centerLon, radiusMeters);
  const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;

  const query = `
[out:json][timeout:60];
(
  way[highway~"^(primary|secondary|tertiary|residential|service|footway|cycleway|path|living_street|pedestrian|unclassified)$"](${bboxStr});
  way[building](${bboxStr});
  node[amenity][name](${bboxStr});
  node[shop][name](${bboxStr});
  node[tourism][name](${bboxStr});
  node[leisure][name](${bboxStr});
);
out body geom;
`;

  let lastError: Error | null = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const epName = new URL(endpoint).hostname;
      const attemptNum = OVERPASS_ENDPOINTS.indexOf(endpoint) + 1;
      onProgress?.(`Descarregant mapa (servidor ${attemptNum}/${OVERPASS_ENDPOINTS.length}: ${epName})...`);
      console.log(`Trying Overpass endpoint: ${endpoint}`);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('json')) {
        throw new Error(`Unexpected content-type: ${contentType}`);
      }

      const data = await response.json() as OsmResponse;
      console.log(`Success from ${endpoint}: ${data.elements.length} elements`);
      return data;
    } catch (err) {
      lastError = err as Error;
      console.warn(`Overpass endpoint failed (${endpoint}): ${lastError.message}`);
    }
  }

  throw new Error(`All Overpass endpoints failed. Last error: ${lastError?.message}`);
}
