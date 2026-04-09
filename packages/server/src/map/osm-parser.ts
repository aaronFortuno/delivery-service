import {
  latLonToMeters,
  offsetSegment,
  type Point,
  type Street,
  type Building,
  type POI,
} from '@delivery/shared';
import type { OsmElement, OsmResponse } from './osm-fetcher.js';

/** Map OSM highway type to road width in meters */
const HIGHWAY_WIDTHS: Record<string, number> = {
  primary: 12,
  secondary: 10,
  tertiary: 8,
  residential: 7,
  living_street: 6,
  unclassified: 7,
  service: 5,
  pedestrian: 6,
  footway: 2.5,
  cycleway: 2,
  path: 1.5,
};

/** Estimate building height from OSM tags */
function estimateBuildingHeight(tags: Record<string, string>): number {
  // Explicit height tag (meters)
  if (tags.height) {
    const h = parseFloat(tags.height);
    if (!isNaN(h)) return h;
  }
  // Levels → assume 3m per level
  if (tags['building:levels']) {
    const levels = parseInt(tags['building:levels'], 10);
    if (!isNaN(levels)) return levels * 3;
  }
  // Estimate by building type
  const typeHeights: Record<string, number> = {
    apartments: 15,
    residential: 9,
    house: 7,
    commercial: 12,
    retail: 5,
    industrial: 8,
    church: 18,
    cathedral: 30,
    hospital: 15,
    school: 10,
    university: 12,
    garage: 3,
    garages: 3,
    shed: 3,
    roof: 4,
    yes: 9,
  };
  return typeHeights[tags.building] ?? 8;
}

/**
 * Convert a centerline (array of points) into a polygon with width.
 * Buffers each segment and merges them into one outline.
 */
function centerlineToPolygon(centerline: Point[], width: number): Point[] {
  if (centerline.length < 2) return [];

  const halfWidth = width / 2;
  const leftSide: Point[] = [];
  const rightSide: Point[] = [];

  for (let i = 0; i < centerline.length - 1; i++) {
    const [tl, tr, br, bl] = offsetSegment(
      centerline[i],
      centerline[i + 1],
      halfWidth,
    );
    // Left side goes forward, right side goes backward
    leftSide.push(tl, tr);
    rightSide.push(bl, br);
  }

  // Combine: left side forward, then right side reversed
  rightSide.reverse();
  return [...leftSide, ...rightSide];
}

/**
 * Parse raw OSM response into typed game objects.
 */
export function parseOsmData(
  data: OsmResponse,
  centerLat: number,
  centerLon: number,
): { streets: Street[]; buildings: Building[]; pois: POI[] } {
  const streets: Street[] = [];
  const buildings: Building[] = [];
  const pois: POI[] = [];

  for (const el of data.elements) {
    if (el.type === 'way' && el.tags?.highway && el.geometry) {
      // Street
      const highway = el.tags.highway;
      const width = HIGHWAY_WIDTHS[highway] ?? 5;
      const centerline = el.geometry.map((g) =>
        latLonToMeters(g.lat, g.lon, centerLat, centerLon),
      );
      const polygon = centerlineToPolygon(centerline, width);

      if (polygon.length >= 3) {
        streets.push({
          id: el.id,
          name: el.tags.name ?? '',
          type: highway,
          polygon,
          centerline,
          width,
        });
      }
    } else if (el.type === 'way' && el.tags?.building && el.geometry) {
      // Building
      const polygon = el.geometry.map((g) =>
        latLonToMeters(g.lat, g.lon, centerLat, centerLon),
      );

      if (polygon.length >= 3) {
        buildings.push({
          id: el.id,
          name: el.tags.name ?? '',
          type: el.tags.building,
          polygon,
          height: estimateBuildingHeight(el.tags),
        });
      }
    } else if (el.type === 'node' && el.tags?.name && el.lat != null && el.lon != null) {
      // POI
      const category = el.tags.amenity
        ? 'amenity'
        : el.tags.shop
          ? 'shop'
          : el.tags.tourism
            ? 'tourism'
            : el.tags.leisure
              ? 'leisure'
              : 'other';
      const type = el.tags.amenity ?? el.tags.shop ?? el.tags.tourism ?? el.tags.leisure ?? '';

      pois.push({
        id: el.id,
        name: el.tags.name,
        category,
        type,
        position: latLonToMeters(el.lat, el.lon, centerLat, centerLon),
      });
    }
  }

  return { streets, buildings, pois };
}
