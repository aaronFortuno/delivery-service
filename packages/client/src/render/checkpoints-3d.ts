import * as THREE from 'three';
import type { Checkpoint } from '@delivery/shared';

const PENDING_COLOR = 0xffa500;   // orange
const VISITED_COLOR = 0x666666;   // grey
const BEACON_HEIGHT = 20;
const BEACON_RADIUS = 3;

export interface CheckpointMesh {
  group: THREE.Group;
  index: number;
}

/**
 * Create 3D checkpoint markers (beacons) and add them to the scene.
 */
export function createCheckpointMarkers(
  scene: THREE.Scene,
  checkpoints: Checkpoint[],
  minimapOnly: boolean = false,
): CheckpointMesh[] {
  const meshes: CheckpointMesh[] = [];

  for (const cp of checkpoints) {
    const group = new THREE.Group();
    group.position.set(cp.position.x, cp.position.y, 0);
    group.userData.checkpointIndex = cp.index;
    group.userData.mapObject = true;

    // Beacon pillar — tall cylinder
    const pillarGeo = new THREE.CylinderGeometry(0.5, 0.5, BEACON_HEIGHT, 8);
    const pillarMat = new THREE.MeshLambertMaterial({
      color: PENDING_COLOR,
      emissive: PENDING_COLOR,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.6,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    // Cylinder is Y-aligned by default, rotate to Z-aligned
    pillar.rotation.x = Math.PI / 2;
    pillar.position.z = BEACON_HEIGHT / 2;
    group.add(pillar);

    // Base circle on ground
    const baseGeo = new THREE.RingGeometry(BEACON_RADIUS - 0.5, BEACON_RADIUS, 24);
    const baseMat = new THREE.MeshBasicMaterial({
      color: PENDING_COLOR,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.z = 0.3;
    group.add(base);

    // Number label (floating above beacon)
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 64;
    labelCanvas.height = 64;
    const ctx = labelCanvas.getContext('2d')!;
    ctx.fillStyle = '#FFA500';
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 36px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${cp.index + 1}`, 32, 32);

    const labelTex = new THREE.CanvasTexture(labelCanvas);
    const labelMat = new THREE.SpriteMaterial({ map: labelTex, depthTest: false });
    const label = new THREE.Sprite(labelMat);
    label.scale.set(6, 6, 1);
    label.position.z = BEACON_HEIGHT + 5;
    group.add(label);

    // If minimap-only, put everything on layer 1 so main camera doesn't see it
    if (minimapOnly) {
      group.traverse((child) => { child.layers.set(1); });
    }

    scene.add(group);
    meshes.push({ group, index: cp.index });
  }

  return meshes;
}

/**
 * Update checkpoint markers based on which ones have been visited.
 */
export function updateCheckpointMarkers(
  meshes: CheckpointMesh[],
  visitedIndices: number[],
): void {
  const visited = new Set(visitedIndices);

  for (const { group, index } of meshes) {
    const isVisited = visited.has(index);

    // Update colors of pillar and base
    group.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material) {
        const mat = child.material as THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;
        if ('emissive' in mat) {
          mat.color.setHex(isVisited ? VISITED_COLOR : PENDING_COLOR);
          mat.emissive.setHex(isVisited ? 0x333333 : PENDING_COLOR);
          mat.opacity = isVisited ? 0.2 : 0.6;
        } else {
          mat.color.setHex(isVisited ? VISITED_COLOR : PENDING_COLOR);
          mat.opacity = isVisited ? 0.2 : 0.5;
        }
      }
    });
  }
}
