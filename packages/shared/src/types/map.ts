/** 2D point in meters relative to map center */
export interface Point {
  x: number;
  y: number;
}

/** A polygon defined by an array of points */
export type Polygon = Point[];

export interface Street {
  /** OSM way ID */
  id: number;
  /** Street name (may be empty) */
  name: string;
  /** OSM highway type (residential, primary, footway, etc.) */
  type: string;
  /** Polygon representing the street surface with real width */
  polygon: Polygon;
  /** Centerline points for label placement */
  centerline: Point[];
  /** Width in meters */
  width: number;
}

export interface Building {
  /** OSM way ID */
  id: number;
  /** Building name (may be empty) */
  name: string;
  /** Building type (apartments, commercial, etc.) */
  type: string;
  /** Polygon footprint */
  polygon: Polygon;
  /** Height in meters (from OSM data or estimated) */
  height: number;
}

export interface POI {
  /** OSM node ID */
  id: number;
  /** Name of the place */
  name: string;
  /** Category: shop, amenity, tourism, etc. */
  category: string;
  /** Specific type within category (restaurant, supermarket, etc.) */
  type: string;
  /** Position in meters from map center */
  position: Point;
}

export interface MapMeta {
  /** Center point in lat/lon */
  center: { lat: number; lon: number };
  /** Map radius in meters */
  radius: number;
  /** Collision grid resolution: meters per pixel */
  collisionScale: number;
  /** Collision grid dimensions */
  collisionWidth: number;
  collisionHeight: number;
  /** Elevation grid resolution: meters per pixel */
  elevationScale: number;
  /** Elevation grid dimensions */
  elevationWidth: number;
  elevationHeight: number;
  /** Bounding box in meters from center */
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
}

/** Surface type encoded in the collision bitmap */
export enum SurfaceType {
  Blocked = 0,
  Road = 1,
  Sidewalk = 2,
  Cycleway = 3,
  Park = 4,
}

/**
 * The complete map data bundle sent from server to client.
 * Binary fields (collision, elevation) are sent as separate binary endpoints.
 */
export interface MapBundle {
  meta: MapMeta;
  streets: Street[];
  buildings: Building[];
  pois: POI[];
}
