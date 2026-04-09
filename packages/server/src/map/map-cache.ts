import type { ProcessedMap } from './map-processor.js';

/**
 * Simple LRU-ish cache for processed maps.
 * Keyed by "lat,lon,radius" rounded to avoid near-duplicates.
 */
const cache = new Map<string, ProcessedMap>();
const MAX_CACHE_SIZE = 10;

function makeKey(lat: number, lon: number, radius: number): string {
  // Round to ~10m precision to deduplicate nearby requests
  return `${lat.toFixed(4)},${lon.toFixed(4)},${Math.round(radius)}`;
}

export function getCachedMap(lat: number, lon: number, radius: number): ProcessedMap | undefined {
  return cache.get(makeKey(lat, lon, radius));
}

export function setCachedMap(lat: number, lon: number, radius: number, map: ProcessedMap): void {
  const key = makeKey(lat, lon, radius);

  // Evict oldest if at capacity
  if (cache.size >= MAX_CACHE_SIZE && !cache.has(key)) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }

  cache.set(key, map);
}
