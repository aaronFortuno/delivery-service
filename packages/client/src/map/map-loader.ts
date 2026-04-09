import type { MapBundle } from '@delivery/shared';

const API_BASE = '/api';

/**
 * Fetch the processed map bundle from the server.
 */
export async function loadMapBundle(
  lat: number,
  lon: number,
  radius: number,
): Promise<MapBundle> {
  const url = `${API_BASE}/map?lat=${lat}&lon=${lon}&radius=${radius}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load map: ${res.statusText}`);
  return res.json();
}

/**
 * Fetch the raw collision bitmap from the server.
 */
export async function loadCollisionGrid(
  lat: number,
  lon: number,
  radius: number,
): Promise<Uint8Array> {
  const url = `${API_BASE}/map/collision?lat=${lat}&lon=${lon}&radius=${radius}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load collision map: ${res.statusText}`);
  const buffer = await res.arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Fetch the elevation grid from the server.
 */
export async function loadElevationGrid(
  lat: number,
  lon: number,
  radius: number,
): Promise<Float32Array> {
  const url = `${API_BASE}/map/elevation?lat=${lat}&lon=${lon}&radius=${radius}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load elevation map: ${res.statusText}`);
  const buffer = await res.arrayBuffer();
  return new Float32Array(buffer);
}
