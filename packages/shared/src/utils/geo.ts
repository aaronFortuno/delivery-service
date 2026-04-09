import type { Point } from '../types/map.js';

const METERS_PER_DEGREE_LAT = 111_320;

/**
 * Convert lat/lon to meters relative to a center point.
 * Uses equirectangular approximation (accurate within ~0.1% for <5km).
 */
export function latLonToMeters(
  lat: number,
  lon: number,
  centerLat: number,
  centerLon: number,
): Point {
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  return {
    x: (lon - centerLon) * cosLat * METERS_PER_DEGREE_LAT,
    y: (lat - centerLat) * METERS_PER_DEGREE_LAT,
  };
}

/**
 * Convert meters (relative to center) back to lat/lon.
 */
export function metersToLatLon(
  point: Point,
  centerLat: number,
  centerLon: number,
): { lat: number; lon: number } {
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  return {
    lat: centerLat + point.y / METERS_PER_DEGREE_LAT,
    lon: centerLon + point.x / (cosLat * METERS_PER_DEGREE_LAT),
  };
}

/**
 * Calculate a bounding box in lat/lon from a center and radius in meters.
 */
export function boundingBox(
  centerLat: number,
  centerLon: number,
  radiusMeters: number,
): { south: number; west: number; north: number; east: number } {
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  const dLat = radiusMeters / METERS_PER_DEGREE_LAT;
  const dLon = radiusMeters / (cosLat * METERS_PER_DEGREE_LAT);
  return {
    south: centerLat - dLat,
    west: centerLon - dLon,
    north: centerLat + dLat,
    east: centerLon + dLon,
  };
}
