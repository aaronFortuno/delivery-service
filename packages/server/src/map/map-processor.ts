import type { MapBundle, MapMeta } from '@delivery/shared';
import { fetchOsmData } from './osm-fetcher.js';
import { parseOsmData } from './osm-parser.js';
import { buildCollisionMap } from './collision-builder.js';

/** Resolution: 1 meter per pixel for collision map */
const COLLISION_SCALE = 1;
/** Default elevation grid resolution */
const ELEVATION_SCALE = 20;

export interface ProcessedMap {
  bundle: MapBundle;
  collisionGrid: Uint8Array;
}

/**
 * Process map: fetch OSM data, parse, build collision map.
 * Elevation is handled separately and loaded asynchronously by the client.
 */
export async function processMap(
  centerLat: number,
  centerLon: number,
  radiusMeters: number,
  onProgress?: (msg: string) => void,
): Promise<ProcessedMap> {
  console.log(`Processing map: center=(${centerLat}, ${centerLon}), radius=${radiusMeters}m`);

  // 1. Fetch raw OSM data
  onProgress?.('Connectant amb OpenStreetMap...');
  const osmData = await fetchOsmData(centerLat, centerLon, radiusMeters, onProgress);
  console.log(`Received ${osmData.elements.length} OSM elements`);

  // 2. Parse into game objects
  onProgress?.('Processant carrers i edificis...');
  const { streets, buildings, pois } = parseOsmData(osmData, centerLat, centerLon);
  onProgress?.(`${streets.length} carrers, ${buildings.length} edificis, ${pois.length} POIs`);
  console.log(`Parsed: ${streets.length} streets, ${buildings.length} buildings, ${pois.length} POIs`);

  // 3. Compute bounds and meta
  const diameter = radiusMeters * 2;
  const collisionWidth = Math.ceil(diameter / COLLISION_SCALE);
  const collisionHeight = Math.ceil(diameter / COLLISION_SCALE);

  const meta: MapMeta = {
    center: { lat: centerLat, lon: centerLon },
    radius: radiusMeters,
    collisionScale: COLLISION_SCALE,
    collisionWidth,
    collisionHeight,
    elevationScale: ELEVATION_SCALE,
    elevationWidth: Math.ceil(diameter / ELEVATION_SCALE),
    elevationHeight: Math.ceil(diameter / ELEVATION_SCALE),
    bounds: {
      minX: -radiusMeters,
      minY: -radiusMeters,
      maxX: radiusMeters,
      maxY: radiusMeters,
    },
  };

  // 4. Build collision bitmap
  onProgress?.('Generant mapa de col·lisions...');
  console.log(`Building collision map (${collisionWidth}x${collisionHeight})...`);
  const collisionGrid = buildCollisionMap(streets, buildings, meta);
  onProgress?.('Mapa preparat!');

  const bundle: MapBundle = { meta, streets, buildings, pois };

  console.log('Map processing complete.');
  return { bundle, collisionGrid };
}
