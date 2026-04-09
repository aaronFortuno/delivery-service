import type { ElevationResult } from './elevation-fetcher.js';

/** Simple cache for elevation grids, keyed by "lat,lon,radius" */
const cache = new Map<string, ElevationResult>();

function makeKey(lat: number, lon: number, radius: number): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)},${Math.round(radius)}`;
}

export function getCachedElevation(lat: number, lon: number, radius: number): ElevationResult | undefined {
  return cache.get(makeKey(lat, lon, radius));
}

export function setCachedElevation(lat: number, lon: number, radius: number, data: ElevationResult): void {
  const key = makeKey(lat, lon, radius);
  // Limit cache size
  if (cache.size >= 10 && !cache.has(key)) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, data);
}
