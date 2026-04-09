import * as THREE from 'three';
import type { MapBundle, Building, Point } from '@delivery/shared';

const STREET_LABEL_COLOR = '#d0d0dd';
const POI_LABEL_COLOR = '#ffd54f';
const POI_BG_COLOR = 'rgba(20, 20, 35, 0.80)';

function createTextTexture(
  text: string,
  fontSize: number,
  color: string,
  bgColor?: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = `${fontSize}px system-ui, sans-serif`;
  const metrics = ctx.measureText(text);
  const padding = bgColor ? 6 : 2;

  canvas.width = Math.ceil(metrics.width + padding * 2);
  canvas.height = Math.ceil(fontSize * 1.3 + padding * 2);

  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(0, 0, canvas.width, canvas.height, 4);
    ctx.fill();
  }

  ctx.font = `${fontSize}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

export function buildLabels(scene: THREE.Scene, map: MapBundle): void {
  buildStreetLabels(scene, map);
  buildPOILabels(scene, map);
}

function buildStreetLabels(scene: THREE.Scene, map: MapBundle) {
  // Deduplicate: one label per street name, pick longest segment
  const bestSegment = new Map<string, { length: number; mx: number; my: number; angle: number }>();

  for (const street of map.streets) {
    if (!street.name || street.centerline.length < 2) continue;

    const cl = street.centerline;
    const dx = cl[cl.length - 1].x - cl[0].x;
    const dy = cl[cl.length - 1].y - cl[0].y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 50) continue;

    const existing = bestSegment.get(street.name);
    if (existing && existing.length >= len) continue;

    const mid = Math.floor(cl.length / 2);
    const next = cl[Math.min(mid + 1, cl.length - 1)];
    const prev = cl[Math.max(mid - 1, 0)];
    const angle = Math.atan2(next.y - prev.y, next.x - prev.x);

    bestSegment.set(street.name, { length: len, mx: cl[mid].x, my: cl[mid].y, angle });
  }

  for (const [name, seg] of bestSegment) {
    const tex = createTextTexture(name, 32, STREET_LABEL_COLOR);
    const worldWidth = Math.min(seg.length * 0.6, 80);
    const aspect = tex.image.width / tex.image.height;
    const worldHeight = worldWidth / aspect;

    const geo = new THREE.PlaneGeometry(worldWidth, worldHeight);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(seg.mx, seg.my, 0.2);
    mesh.rotation.z = seg.angle;
    mesh.userData.mapObject = true;
    scene.add(mesh);
  }
}

function buildPOILabels(scene: THREE.Scene, map: MapBundle) {
  const GRID_SIZE = 30;
  const occupied = new Set<string>();
  const sortedPois = [...map.pois].sort((a, b) => a.name.length - b.name.length);

  for (const poi of sortedPois) {
    const cellKey = `${Math.floor(poi.position.x / GRID_SIZE)},${Math.floor(poi.position.y / GRID_SIZE)}`;
    if (occupied.has(cellKey)) continue;
    occupied.add(cellKey);

    const displayName = poi.name.length > 25 ? poi.name.slice(0, 23) + '…' : poi.name;
    const tex = createTextTexture(displayName, 28, POI_LABEL_COLOR, POI_BG_COLOR);

    const aspect = tex.image.width / tex.image.height;
    const signHeight = 3;
    const signWidth = signHeight * aspect;

    const geo = new THREE.PlaneGeometry(signWidth, signHeight);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide, // visible from both sides
    });

    const mesh = new THREE.Mesh(geo, mat);

    // Position at facade height
    const signZ = 6;
    mesh.position.set(poi.position.x, poi.position.y, signZ);

    // Orient: use lookAt to face outward from nearest building wall
    const facingAngle = findBuildingFacadeAngle(poi.position, map.buildings);
    const lookTarget = new THREE.Vector3(
      poi.position.x + Math.cos(facingAngle) * 10,
      poi.position.y + Math.sin(facingAngle) * 10,
      signZ, // same Z = keeps the sign vertical
    );
    mesh.lookAt(lookTarget);

    mesh.userData.mapObject = true;
    scene.add(mesh);
  }
}

/**
 * Find the angle a POI sign should face based on the nearest building.
 * The sign faces outward from the building facade.
 */
function findBuildingFacadeAngle(poiPos: Point, buildings: Building[]): number {
  let bestDist = Infinity;
  let bestAngle = 0;

  for (const building of buildings) {
    // Quick distance check using polygon centroid
    let cx = 0, cy = 0;
    for (const p of building.polygon) {
      cx += p.x;
      cy += p.y;
    }
    cx /= building.polygon.length;
    cy /= building.polygon.length;

    const dx = poiPos.x - cx;
    const dy = poiPos.y - cy;
    const dist = dx * dx + dy * dy;

    if (dist < bestDist && dist < 2500) { // within 50m
      bestDist = dist;

      // Find the nearest edge of this building to the POI
      let bestEdgeDist = Infinity;
      for (let i = 0; i < building.polygon.length; i++) {
        const j = (i + 1) % building.polygon.length;
        const p1 = building.polygon[i];
        const p2 = building.polygon[j];

        // Midpoint of edge
        const emx = (p1.x + p2.x) / 2;
        const emy = (p1.y + p2.y) / 2;
        const edx = poiPos.x - emx;
        const edy = poiPos.y - emy;
        const edgeDist = edx * edx + edy * edy;

        if (edgeDist < bestEdgeDist) {
          bestEdgeDist = edgeDist;
          // Sign faces perpendicular to this edge, outward
          const wallDx = p2.x - p1.x;
          const wallDy = p2.y - p1.y;
          // Outward normal (away from building center)
          const nx = -wallDy;
          const ny = wallDx;
          // Check which direction is "outward" (away from centroid)
          const toCenterX = cx - emx;
          const toCenterY = cy - emy;
          const dot = nx * toCenterX + ny * toCenterY;
          if (dot > 0) {
            bestAngle = Math.atan2(-ny, -nx);
          } else {
            bestAngle = Math.atan2(ny, nx);
          }
        }
      }
    }
  }

  return bestAngle;
}
