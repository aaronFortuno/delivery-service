import * as THREE from 'three';
import { mergeGeometries as mergeBufferGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MapBundle, VehicleDefinition, Point, Checkpoint } from '@delivery/shared';
import type { GameStats } from '../game/game-stats.js';
import { renderHUD } from './layers/hud.js';
import { buildLabels } from './labels-3d.js';
import { createCyclist, type CyclistGroup } from './cyclist.js';
import { createCheckpointMarkers, updateCheckpointMarkers, type CheckpointMesh } from './checkpoints-3d.js';
import { loadSatelliteTexture } from './satellite.js';
import { Minimap, LAYER_SATELLITE } from './minimap.js';
import { Camera } from '../game/camera.js';

export interface PlayerRenderData {
  id: string;
  x: number;
  y: number;
  angle: number;
  speed: number;
  vehicle: VehicleDefinition;
  isLocal: boolean;
}

// Colors
const GROUND_COLOR = 0x3d3d50; // open ground — walkable but slow
const STREET_COLOR = 0xc8c8d4; // all streets same color — avoids z-fighting
const BUILDING_ROOF_COLOR = 0x6a6a80;
const BUILDING_WALL_COLOR = 0x505068;

/** Exaggeration factor for building heights to make them visually prominent */
const HEIGHT_EXAGGERATION = 1.5;

const DEFAULT_TILT = 45; // degrees from vertical
const MIN_TILT = 5;
const MAX_TILT = 85;

export class Renderer {
  private threeRenderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private threeCamera: THREE.PerspectiveCamera;

  private hudCanvas: HTMLCanvasElement;
  private hudCtx: CanvasRenderingContext2D;

  // Legacy camera for game logic compatibility (follow, rotation)
  camera: Camera;

  // Camera orbit state
  private tiltAngle = DEFAULT_TILT;
  private cameraDistance = 30;
  private minimap: Minimap | null = null;
  private checkpointMeshes: CheckpointMesh[] = [];

  // Scene objects for dynamic updates
  private playerCyclists = new Map<string, CyclistGroup>();
  private pedalPhase = 0;
  /** Elevation loading progress (0-100), -1 = not started, 100 = done */
  elevationPercent = -1;

  // Map built flag
  private mapBuilt = false;

  constructor(container: HTMLElement) {
    // Three.js renderer
    this.threeRenderer = new THREE.WebGLRenderer({ antialias: true });
    this.threeRenderer.setPixelRatio(window.devicePixelRatio);
    this.threeRenderer.setSize(window.innerWidth, window.innerHeight);
    this.threeRenderer.domElement.id = 'game-canvas';
    this.threeRenderer.domElement.style.cssText = 'position:absolute;top:0;left:0;';
    container.appendChild(this.threeRenderer.domElement);

    // HUD overlay canvas
    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.id = 'hud-canvas';
    this.hudCanvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:auto;';
    container.appendChild(this.hudCanvas);

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(GROUND_COLOR);

    // Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambient);
    const directional = new THREE.DirectionalLight(0xffffff, 0.8);
    directional.position.set(100, 200, 150);
    this.scene.add(directional);

    // Perspective camera
    this.threeCamera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      1,
      5000,
    );
    this.threeCamera.up.set(0, 0, 1);
    this.threeCamera.layers.enableAll(); // see all layers including satellite (layer 2)

    // HUD context
    this.hudCanvas.width = window.innerWidth;
    this.hudCanvas.height = window.innerHeight;
    this.hudCtx = this.hudCanvas.getContext('2d')!;

    // Legacy camera for game logic
    this.camera = new Camera(window.innerWidth, window.innerHeight);

    // Events
    window.addEventListener('resize', () => this.onResize());

    // Zoom
    this.hudCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.cameraDistance *= e.deltaY > 0 ? 1.1 : 0.9;
      this.cameraDistance = Math.max(10, Math.min(800, this.cameraDistance));
    }, { passive: false });

    // Right-click drag: vertical = tilt, horizontal = orbit around player
    let rightDrag = false;
    let lastX = 0, lastY = 0;
    this.hudCanvas.addEventListener('mousedown', (e) => {
      if (e.button === 2) {
        rightDrag = true;
        lastX = e.clientX;
        lastY = e.clientY;
        e.preventDefault();
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (rightDrag) {
        const dy = e.clientY - lastY;
        const dx = e.clientX - lastX;
        // Vertical = tilt
        this.tiltAngle += dy * 0.3;
        this.tiltAngle = Math.max(MIN_TILT, Math.min(MAX_TILT, this.tiltAngle));
        // Horizontal = orbit
        this.camera.addOrbitOffset(-dx * 0.005);
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) rightDrag = false;
    });
    this.hudCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.threeRenderer.setSize(w, h);
    this.threeCamera.aspect = w / h;
    this.threeCamera.updateProjectionMatrix();
    this.hudCanvas.width = w;
    this.hudCanvas.height = h;
    this.camera.resize(w, h);
  }

  /** Build the 3D scene from map data. Call once when map loads. */
  cacheBackground(map: MapBundle, config?: any) {
    this.buildScene(map, config);
  }

  createCheckpoints(checkpoints: Checkpoint[], minimapOnly: boolean = false) {
    this.checkpointMeshes = createCheckpointMarkers(this.scene, checkpoints, minimapOnly);
  }

  updateCheckpoints(visitedIndices: number[]) {
    updateCheckpointMarkers(this.checkpointMeshes, visitedIndices);
  }

  /** Visual Z is always 0 — terrain is flat. Elevation only affects physics. */
  getVisualZ(_worldX: number, _worldY: number): number {
    return 0;
  }

  private terrainMesh: THREE.Mesh | null = null;
  private currentMap: MapBundle | null = null;

  private buildScene(map: MapBundle, config?: any) {
    this.currentMap = map;

    // Clear old map geometry
    const toRemove: THREE.Object3D[] = [];
    this.scene.traverse((obj) => {
      if (obj.userData.mapObject) toRemove.push(obj);
    });
    toRemove.forEach((obj) => obj.parent?.remove(obj));
    this.terrainMesh = null;
    this.streetMergedMesh = null;
    this.buildingMergedMesh = null;

    // Ground plane — subdivided for elevation deformation
    const { bounds } = map.meta;
    const groundW = bounds.maxX - bounds.minX;
    const groundH = bounds.maxY - bounds.minY;
    // Simple flat ground plane
    const groundGeo = new THREE.PlaneGeometry(groundW, groundH);
    const groundMat = new THREE.MeshLambertMaterial({
      color: GROUND_COLOR,
      transparent: true,
      opacity: 0.4, // semi-transparent so satellite shows through from below
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, 0, -0.05);
    ground.userData.mapObject = true;
    this.terrainMesh = ground;
    this.scene.add(ground);

    // Streets
    this.buildStreets(map);

    // Buildings
    this.buildBuildings(map);

    // Labels
    buildLabels(this.scene, map);

    this.mapBuilt = true;

    // Create minimap
    this.minimap = new Minimap(this.hudCanvas.parentElement!, this.scene, map.meta.radius);

    // Load satellite texture if enabled
    if (config?.showOrtophoto === false) {
      console.log('Orthophoto disabled by admin config');
    } else {
    const { center, radius: mapRadius } = map.meta;
    loadSatelliteTexture(center.lat, center.lon, mapRadius).then((result) => {
      if (!result) return;

      // Create a plane with the exact world-space dimensions and position of the tile composite
      const satW = result.eastM - result.westM;
      const satH = result.northM - result.southM;
      const satCenterX = (result.westM + result.eastM) / 2;
      const satCenterY = (result.southM + result.northM) / 2;

      const satGeo = new THREE.PlaneGeometry(satW, satH);
      // Flip texture Y — canvas Y=0 is top (north), but PlaneGeometry UV Y=0 is bottom (south)
      result.texture.flipY = true;
      const satMat = new THREE.MeshBasicMaterial({
        map: result.texture,
        transparent: false,
      });
      const satMesh = new THREE.Mesh(satGeo, satMat);
      satMesh.position.set(satCenterX, satCenterY, -0.1);
      satMesh.userData.mapObject = true;
      satMesh.layers.set(LAYER_SATELLITE); // visible on main camera, hidden on minimap
      this.scene.add(satMesh);

      console.log(`Satellite mesh: ${satW.toFixed(0)}x${satH.toFixed(0)}m at (${satCenterX.toFixed(0)}, ${satCenterY.toFixed(0)})`);
    });
    } // end showOrtophoto
  }

  /**
   * Apply elevation data — physics only, no visual deformation.
   * The terrain stays flat for clean alignment with ortophoto.
   * Elevation affects speed/gravity via PlayerController.
   */
  applyElevation(
    _elevationGrid: Float32Array,
    _meta: { elevationWidth: number; elevationHeight: number; elevationScale: number; bounds: { minX: number; minY: number; maxX: number; maxY: number } },
  ) {
    // Elevation is handled entirely by PlayerController + ElevationMap for physics.
    // No visual deformation — keeps ortophoto and streets perfectly aligned.
    this.elevationPercent = 100;
    console.log('Elevation loaded (physics only, flat terrain)');
  }

  private streetMergedMesh: THREE.Mesh | null = null;
  /** Raw geometries for streets (kept for elevation deformation before merge) */
  private streetGeometries: THREE.BufferGeometry[] = [];

  private buildStreets(map: MapBundle) {
    const geometries: THREE.BufferGeometry[] = [];

    for (const street of map.streets) {
      if (street.polygon.length < 3) continue;
      const shape = this.polygonToShape(street.polygon);
      if (!shape) continue;
      const geo = new THREE.ShapeGeometry(shape);
      // Set initial Z slightly above ground
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.2);
      geometries.push(geo);
    }

    if (geometries.length === 0) return;

    // Merge all street geometries into a single mesh
    const merged = mergeBufferGeometries(geometries);
    if (!merged) return;

    const mat = new THREE.MeshLambertMaterial({ color: STREET_COLOR });
    this.streetMergedMesh = new THREE.Mesh(merged, mat);
    this.streetMergedMesh.userData.mapObject = true;
    this.scene.add(this.streetMergedMesh);

    // Dispose individual geometries
    geometries.forEach((g) => g.dispose());
  }


  private buildBuildings(map: MapBundle) {
    // Merge ALL buildings into a single mesh for performance
    const geometries: THREE.BufferGeometry[] = [];
    const buildingCenters: Array<{ cx: number; cy: number; startVertex: number; vertexCount: number }> = [];
    let totalVertices = 0;

    for (const building of map.buildings) {
      if (building.polygon.length < 3) continue;
      const shape = this.polygonToShape(building.polygon);
      if (!shape) continue;

      const height = building.height * HEIGHT_EXAGGERATION;
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });

      let cx = 0, cy = 0;
      for (const p of building.polygon) { cx += p.x; cy += p.y; }
      cx /= building.polygon.length;
      cy /= building.polygon.length;

      buildingCenters.push({
        cx, cy,
        startVertex: totalVertices,
        vertexCount: geo.attributes.position.count,
      });
      totalVertices += geo.attributes.position.count;

      geometries.push(geo);
    }

    if (geometries.length === 0) return;

    const merged = mergeBufferGeometries(geometries);
    if (!merged) return;

    const mat = new THREE.MeshLambertMaterial({ color: BUILDING_WALL_COLOR });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.userData.mapObject = true;
    // Store centers for elevation
    (mesh.userData as any).buildingCenters = buildingCenters;
    this.scene.add(mesh);

    // Store reference for elevation adjustment
    this.buildingMergedMesh = mesh;

    // Dispose individual geometries
    geometries.forEach((g) => g.dispose());

    console.log(`Buildings merged: ${geometries.length} → 1 mesh (${totalVertices} vertices)`);
  }
  private buildingMergedMesh: THREE.Mesh | null = null;

  private polygonToShape(polygon: Point[]): THREE.Shape | null {
    if (polygon.length < 3) return null;
    const shape = new THREE.Shape();
    shape.moveTo(polygon[0].x, polygon[0].y);
    for (let i = 1; i < polygon.length; i++) {
      shape.lineTo(polygon[i].x, polygon[i].y);
    }
    shape.closePath();
    return shape;
  }


  render(map: MapBundle, players: PlayerRenderData[], stats: GameStats, localVehicle: VehicleDefinition, slope: number = 0, elevation: number = 0, missionInfo?: any) {
    if (!this.mapBuilt) return;

    // Update legacy camera (game logic uses this)
    const localPlayer = players.find((p) => p.isLocal);
    if (localPlayer) {
      this.camera.follow(
        { x: localPlayer.x, y: localPlayer.y },
        localPlayer.angle,
        0.016,
      );
    }

    // Position camera BEHIND the player, elevated by tilt angle.
    // "Behind" = opposite of the player's facing direction.
    const tiltRad = (this.tiltAngle * Math.PI) / 180;

    // Camera angle = smoothed rotation + orbit offset
    const effectiveAngle = this.camera.followRotation
      ? this.camera.getEffectiveAngle()
      : Math.PI / 2;

    // Camera goes behind the player (opposite direction), at tilt elevation
    const behindAngle = effectiveAngle + Math.PI;
    const horizontalDist = Math.cos(tiltRad) * this.cameraDistance;
    const verticalDist = Math.sin(tiltRad) * this.cameraDistance;

    const playerZ = this.getVisualZ(this.camera.x, this.camera.y);
    this.threeCamera.position.set(
      this.camera.x + Math.cos(behindAngle) * horizontalDist,
      this.camera.y + Math.sin(behindAngle) * horizontalDist,
      playerZ + verticalDist,
    );
    this.threeCamera.lookAt(this.camera.x, this.camera.y, playerZ);

    // Update player meshes
    this.updatePlayerMeshes(players);

    // Render 3D scene
    this.threeRenderer.render(this.scene, this.threeCamera);

    // Render HUD overlay (labels + stats)
    this.hudCtx.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
    renderHUD(this.hudCtx, this.hudCanvas.width, this.hudCanvas.height, stats, localVehicle, slope, elevation, this.elevationPercent, missionInfo);

    // Minimap
    if (this.minimap) {
      const localP = players.find((p) => p.isLocal);
      if (localP) {
        const otherPlayers = players
          .filter((p) => !p.isLocal)
          .map((p) => ({
            x: p.x,
            y: p.y,
            color: parseInt(p.vehicle.color.replace('#', ''), 16),
          }));
        this.minimap.update(
          localP.x, localP.y, localP.angle,
          this.getVisualZ(localP.x, localP.y),
          otherPlayers,
        );
      }
    }
  }

  private updatePlayerMeshes(players: PlayerRenderData[]) {
    const activeIds = new Set<string>();

    // Advance pedal phase based on local player speed
    const localP = players.find((p) => p.isLocal);
    if (localP && Math.abs(localP.speed) > 0.5) {
      this.pedalPhase += Math.abs(localP.speed) * 0.15;
    }

    for (const p of players) {
      const id = p.id;
      activeIds.add(id);

      let cyclist = this.playerCyclists.get(id);

      // Recreate cyclist if color changed (e.g., server assigned a new colorIndex)
      if (cyclist && (cyclist.userData as any).color !== p.vehicle.color) {
        this.scene.remove(cyclist);
        this.playerCyclists.delete(id);
        cyclist = undefined;
      }

      if (!cyclist) {
        cyclist = createCyclist(p.vehicle.color, p.isLocal);
        (cyclist.userData as any).color = p.vehicle.color;
        this.playerCyclists.set(id, cyclist);
        this.scene.add(cyclist);
      }

      cyclist.position.set(p.x, p.y, this.getVisualZ(p.x, p.y));
      cyclist.rotation.z = p.angle;

      if (Math.abs(p.speed) > 0.5) {
        const phase = p.isLocal ? this.pedalPhase : performance.now() * 0.005 * Math.abs(p.speed);
        cyclist.setPedalPhase(phase);
      }
    }

    // Remove disconnected players
    for (const [id, cyclist] of this.playerCyclists) {
      if (!activeIds.has(id)) {
        this.scene.remove(cyclist);
        this.playerCyclists.delete(id);
      }
    }
  }
}
