import { boundingBox } from '@delivery/shared';
import { MAP_MIN_RADIUS, MAP_MAX_RADIUS } from '@delivery/shared';

/**
 * Estimate the optimal map radius based on road density around a point.
 * Does a lightweight Overpass count query to determine density.
 * Dense areas (cities) → smaller radius, sparse areas (rural) → larger radius.
 */
export async function estimateRadius(lat: number, lon: number): Promise<number> {
  // Sample a fixed 500m radius to measure density
  const sampleRadius = 500;
  const bbox = boundingBox(lat, lon, sampleRadius);
  const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;

  const query = `[out:json][timeout:10];way[highway](${bboxStr});out count;`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const endpoints = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
    ];

    for (const endpoint of endpoints) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (!res.ok) continue;

        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.includes('json')) continue;

        const data = await res.json() as { elements: Array<{ tags: { ways: string } }> };
        const count = parseInt(data.elements?.[0]?.tags?.ways ?? '0', 10);

        // Density = roads per km²
        const areaKm2 = Math.PI * (sampleRadius / 1000) ** 2;
        const density = count / areaKm2;

        // Map density to radius:
        // High density (>500 roads/km²) → 400m
        // Medium density (~100 roads/km²) → 800m
        // Low density (<20 roads/km²) → 2000m+
        let radius: number;
        if (density > 400) {
          radius = 400;
        } else if (density > 200) {
          radius = 500;
        } else if (density > 100) {
          radius = 700;
        } else if (density > 50) {
          radius = 1000;
        } else if (density > 20) {
          radius = 1500;
        } else {
          radius = 2500;
        }

        radius = Math.max(MAP_MIN_RADIUS, Math.min(MAP_MAX_RADIUS, radius));
        console.log(`Density analysis: ${count} roads in sample, density=${density.toFixed(0)}/km² → radius=${radius}m`);
        return radius;
      } catch {
        continue;
      }
    }
  } catch {
    // Ignore
  }

  console.log('Density analysis failed, using default radius 800m');
  return 800;
}
