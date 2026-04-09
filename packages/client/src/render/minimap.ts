import * as THREE from 'three';

const SMALL_SIZE = 200;
const SMALL_RADIUS = 150;
const EXPANDED_RADIUS_DEFAULT = 500;

const PLAYER_DOT_COLOR = 0x4caf50;
const NORTH_INDICATOR_COLOR = 0xff5252;

/** Layer 2 = satellite mesh only — minimap camera disables this layer */
export const LAYER_SATELLITE = 2;

export class Minimap {
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.OrthographicCamera;
  private container: HTMLDivElement;
  private scene: THREE.Scene;

  private playerDot: THREE.Mesh;
  private directionArrow: THREE.Mesh;
  private northDot: THREE.Mesh;
  private otherDots: THREE.Mesh[] = [];

  private expanded = false;
  private expandedRadius: number;
  private mapRadius: number;

  // Drag state for expanded mode
  private panOffsetX = 0;
  private panOffsetY = 0;
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartPanX = 0;
  private dragStartPanY = 0;

  constructor(parentEl: HTMLElement, scene: THREE.Scene, mapRadius: number = 500) {
    this.scene = scene;
    this.mapRadius = mapRadius;
    this.expandedRadius = mapRadius;

    // Container
    this.container = document.createElement('div');
    this.applySmallStyle();
    parentEl.appendChild(this.container);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.container.appendChild(this.renderer.domElement);

    // Camera — enable all layers EXCEPT satellite (layer 2)
    const r = SMALL_RADIUS;
    this.camera = new THREE.OrthographicCamera(-r, r, r, -r, 1, 2000);
    this.camera.up.set(0, 1, 0);
    this.camera.layers.enableAll();
    this.camera.layers.disable(LAYER_SATELLITE); // no satellite in minimap

    // Player dot — BIGGER (radius 6 instead of 4)
    const dotGeo = new THREE.CircleGeometry(6, 16);
    const dotMat = new THREE.MeshBasicMaterial({ color: PLAYER_DOT_COLOR, depthTest: false });
    this.playerDot = new THREE.Mesh(dotGeo, dotMat);
    this.playerDot.layers.set(1);
    this.playerDot.renderOrder = 999;
    scene.add(this.playerDot);

    // Direction arrow — BIGGER
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 12);
    arrowShape.lineTo(-5, -3);
    arrowShape.lineTo(5, -3);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    const arrowMat = new THREE.MeshBasicMaterial({ color: PLAYER_DOT_COLOR, depthTest: false });
    this.directionArrow = new THREE.Mesh(arrowGeo, arrowMat);
    this.directionArrow.layers.set(1);
    this.directionArrow.renderOrder = 1000;
    scene.add(this.directionArrow);

    // North indicator
    const northGeo = new THREE.CircleGeometry(4, 8);
    const northMat = new THREE.MeshBasicMaterial({ color: NORTH_INDICATOR_COLOR, depthTest: false });
    this.northDot = new THREE.Mesh(northGeo, northMat);
    this.northDot.layers.set(1);
    this.northDot.renderOrder = 998;
    scene.add(this.northDot);

    // Click to toggle — but not if we were dragging
    this.container.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.wasDragging) { this.wasDragging = false; return; }
      this.toggleExpand();
    });

    // Scroll to zoom when expanded
    this.container.addEventListener('wheel', (e) => {
      if (!this.expanded) return;
      e.preventDefault();
      e.stopPropagation();
      this.expandedRadius *= e.deltaY > 0 ? 1.15 : 0.87;
      this.expandedRadius = Math.max(30, Math.min(this.mapRadius * 2, this.expandedRadius));
    }, { passive: false });

    // Drag to pan when expanded
    this.container.addEventListener('mousedown', (e) => {
      if (!this.expanded) return;
      this.dragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragStartPanX = this.panOffsetX;
      this.dragStartPanY = this.panOffsetY;
      e.stopPropagation();
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.dragging) return;
      const rect = this.container.getBoundingClientRect();
      const pixelPerMeter = rect.width / (this.expandedRadius * 2);
      this.panOffsetX = this.dragStartPanX - (e.clientX - this.dragStartX) / pixelPerMeter;
      this.panOffsetY = this.dragStartPanY + (e.clientY - this.dragStartY) / pixelPerMeter;
    });
    window.addEventListener('mouseup', () => {
      if (this.dragging) {
        const moved = Math.abs(this.panOffsetX - this.dragStartPanX) + Math.abs(this.panOffsetY - this.dragStartPanY);
        if (moved > 5) this.wasDragging = true;
        this.dragging = false;
      }
    });

    this.updateSize();
  }
  private wasDragging = false;

  private applySmallStyle() {
    this.container.style.cssText = `
      position: absolute;
      top: 16px; right: 16px;
      width: ${SMALL_SIZE}px; height: ${SMALL_SIZE}px;
      border: 2px solid rgba(255,255,255,0.2);
      border-radius: 8px;
      overflow: hidden;
      z-index: 50;
      cursor: pointer;
      transition: all 0.3s ease;
      background: #1a1a2e;
    `;
  }

  private applyExpandedStyle() {
    const size = Math.min(window.innerWidth * 0.65, window.innerHeight * 0.75, 650);
    this.container.style.cssText = `
      position: absolute;
      top: 50%; left: 50%;
      transform: translate(-50%, -50%);
      width: ${size}px; height: ${size}px;
      border: 2px solid rgba(255,255,255,0.3);
      border-radius: 12px;
      overflow: hidden;
      z-index: 200;
      cursor: grab;
      box-shadow: 0 0 60px rgba(0,0,0,0.9);
      transition: all 0.3s ease;
      background: #1a1a2e;
    `;
  }

  private toggleExpand() {
    this.expanded = !this.expanded;
    if (this.expanded) {
      this.applyExpandedStyle();
      this.expandedRadius = this.mapRadius;
      this.panOffsetX = 0;
      this.panOffsetY = 0;
    } else {
      this.applySmallStyle();
    }
    this.updateSize();
  }

  private updateSize() {
    const rect = this.container.getBoundingClientRect();
    const size = Math.round(Math.max(rect.width, SMALL_SIZE));
    this.renderer.setSize(size, size);
  }

  update(
    playerX: number,
    playerY: number,
    playerAngle: number,
    playerZ: number,
    otherPlayers: Array<{ x: number; y: number; color: number }>,
  ) {
    const rect = this.container.getBoundingClientRect();
    if (Math.abs(rect.width - this.renderer.domElement.width / this.renderer.getPixelRatio()) > 5) {
      this.updateSize();
    }

    const viewRadius = this.expanded ? this.expandedRadius : SMALL_RADIUS;
    const objectScale = viewRadius / SMALL_RADIUS;

    this.camera.left = -viewRadius;
    this.camera.right = viewRadius;
    this.camera.top = viewRadius;
    this.camera.bottom = -viewRadius;
    this.camera.updateProjectionMatrix();

    // Camera position: follow player (small) or centered with pan offset (expanded)
    const camX = this.expanded ? this.panOffsetX : playerX;
    const camY = this.expanded ? this.panOffsetY : playerY;

    this.camera.position.set(camX, camY, 500);
    this.camera.lookAt(camX, camY, 0);

    // Player dot
    this.playerDot.position.set(playerX, playerY, 100);
    this.playerDot.scale.setScalar(objectScale);

    // Direction arrow
    this.directionArrow.position.set(playerX, playerY, 101);
    this.directionArrow.rotation.z = playerAngle - Math.PI / 2;
    this.directionArrow.scale.setScalar(objectScale);

    // North indicator
    this.northDot.position.set(camX, camY + viewRadius * 0.92, 100);
    this.northDot.scale.setScalar(objectScale);

    // Other players
    while (this.otherDots.length > otherPlayers.length) {
      const dot = this.otherDots.pop()!;
      this.scene.remove(dot);
      dot.geometry.dispose();
    }
    for (let i = 0; i < otherPlayers.length; i++) {
      const p = otherPlayers[i];
      let dot = this.otherDots[i];
      if (!dot) {
        const geo = new THREE.CircleGeometry(5, 12);
        const mat = new THREE.MeshBasicMaterial({ color: p.color, depthTest: false });
        dot = new THREE.Mesh(geo, mat);
        dot.layers.set(1);
        dot.renderOrder = 998;
        this.otherDots.push(dot);
        this.scene.add(dot);
      }
      (dot.material as THREE.MeshBasicMaterial).color.setHex(p.color);
      dot.position.set(p.x, p.y, 100);
      dot.scale.setScalar(objectScale);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
