import * as THREE from 'three';

/**
 * Procedural stick-figure cyclist with pedaling animation.
 * All sizes in game-world meters.
 */

const BODY_COLOR = 0xeeeeee;
const BIKE_COLOR = 0x888888;
const WHEEL_COLOR = 0x444444;
const HEAD_RADIUS = 0.6;
const WHEEL_RADIUS = 0.7;
const CRANK_LENGTH = 0.35;

export interface CyclistGroup extends THREE.Group {
  /** Call each frame with current speed to animate pedaling */
  setPedalPhase(phase: number): void;
}

export function createCyclist(color: string, isLocal: boolean): CyclistGroup {
  const group = new THREE.Group() as CyclistGroup;
  const playerColor = new THREE.Color(color);

  // Entire rider is the player color — unmistakable identity
  const riderMat = new THREE.MeshLambertMaterial({ color: playerColor, emissive: playerColor, emissiveIntensity: 0.15 });
  const bikeMat = new THREE.MeshLambertMaterial({ color: playerColor.clone().multiplyScalar(0.6) });
  const wheelMat = new THREE.MeshLambertMaterial({ color: WHEEL_COLOR });

  const scale = isLocal ? 1.0 : 0.85;

  // === BICYCLE ===

  // Back wheel
  const backWheel = createWheel(wheelMat);
  backWheel.position.set(-0.9 * scale, 0, WHEEL_RADIUS * scale);
  group.add(backWheel);

  // Front wheel
  const frontWheel = createWheel(wheelMat);
  frontWheel.position.set(0.9 * scale, 0, WHEEL_RADIUS * scale);
  group.add(frontWheel);

  // Frame — simplified as lines
  const frameGeo = new THREE.BufferGeometry();
  const s = scale;
  // Frame shape: seat post → bottom bracket → head tube → front axle, + seat stays
  const frameVerts = new Float32Array([
    // Bottom bracket to head tube
    0, 0, WHEEL_RADIUS * s,
    0.7 * s, 0, (WHEEL_RADIUS + 0.5) * s,
    // Head tube to front axle
    0.7 * s, 0, (WHEEL_RADIUS + 0.5) * s,
    0.9 * s, 0, WHEEL_RADIUS * s,
    // Bottom bracket to seat tube top
    0, 0, WHEEL_RADIUS * s,
    -0.2 * s, 0, (WHEEL_RADIUS + 0.8) * s,
    // Seat stays: seat to rear axle
    -0.2 * s, 0, (WHEEL_RADIUS + 0.8) * s,
    -0.9 * s, 0, WHEEL_RADIUS * s,
    // Chain stay: bottom bracket to rear axle
    0, 0, WHEEL_RADIUS * s,
    -0.9 * s, 0, WHEEL_RADIUS * s,
    // Top tube: seat to head
    -0.2 * s, 0, (WHEEL_RADIUS + 0.8) * s,
    0.7 * s, 0, (WHEEL_RADIUS + 0.5) * s,
  ]);
  frameGeo.setAttribute('position', new THREE.BufferAttribute(frameVerts, 3));
  const frameLine = new THREE.LineSegments(frameGeo, new THREE.LineBasicMaterial({ color: BIKE_COLOR, linewidth: 2 }));
  group.add(frameLine);

  // Handlebar
  const handleGeo = new THREE.CylinderGeometry(0.03 * s, 0.03 * s, 0.5 * s, 4);
  const handlebar = new THREE.Mesh(handleGeo, bikeMat);
  handlebar.position.set(0.7 * s, 0, (WHEEL_RADIUS + 0.6) * s);
  handlebar.rotation.x = Math.PI / 2; // horizontal across Y
  group.add(handlebar);

  // === RIDER ===

  // Head (big, stick-man style)
  const headGeo = new THREE.SphereGeometry(HEAD_RADIUS * scale, 8, 6);
  const head = new THREE.Mesh(headGeo, riderMat);
  head.position.set(-0.05 * s, 0, (WHEEL_RADIUS + 1.6) * s);
  group.add(head);

  // Torso
  const torsoGeo = new THREE.CylinderGeometry(0.12 * s, 0.1 * s, 0.6 * s, 6);
  const torso = new THREE.Mesh(torsoGeo, riderMat);
  torso.position.set(0.15 * s, 0, (WHEEL_RADIUS + 1.1) * s);
  torso.rotation.x = Math.PI / 2;
  torso.rotation.z = 0.4; // lean forward
  group.add(torso);

  // Arms (reaching to handlebar)
  const armGeo = new THREE.CylinderGeometry(0.05 * s, 0.04 * s, 0.7 * s, 4);

  const leftArm = new THREE.Mesh(armGeo, riderMat);
  leftArm.position.set(0.4 * s, 0.15 * s, (WHEEL_RADIUS + 0.9) * s);
  leftArm.rotation.z = -0.8;
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, riderMat);
  rightArm.position.set(0.4 * s, -0.15 * s, (WHEEL_RADIUS + 0.9) * s);
  rightArm.rotation.z = -0.8;
  group.add(rightArm);

  // === LEGS (animated) ===
  const legGeo = new THREE.CylinderGeometry(0.06 * s, 0.05 * s, 0.65 * s, 4);

  // Upper legs pivot from hip
  const hipZ = (WHEEL_RADIUS + 0.7) * s;
  const hipX = -0.1 * s;

  const leftUpperLeg = new THREE.Mesh(legGeo, riderMat);
  const rightUpperLeg = new THREE.Mesh(legGeo, riderMat);

  // Leg pivots — we'll group them for rotation
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(hipX, 0.12 * s, hipZ);
  leftUpperLeg.position.set(0, 0, -0.3 * s);
  leftLegPivot.add(leftUpperLeg);
  group.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(hipX, -0.12 * s, hipZ);
  rightUpperLeg.position.set(0, 0, -0.3 * s);
  rightLegPivot.add(rightUpperLeg);
  group.add(rightLegPivot);

  // Store references for animation
  const animParts = { leftLegPivot, rightLegPivot, backWheel, frontWheel };

  // Pedaling animation
  group.setPedalPhase = (phase: number) => {
    // Legs pedal (opposite phase)
    const legSwing = 0.6;
    animParts.leftLegPivot.rotation.y = Math.sin(phase) * legSwing;
    animParts.rightLegPivot.rotation.y = Math.sin(phase + Math.PI) * legSwing;

    // Wheels rotate
    const wheelRot = phase * 2;
    animParts.backWheel.rotation.y = wheelRot;
    animParts.frontWheel.rotation.y = wheelRot;
  };

  return group;
}

function createWheel(mat: THREE.MeshLambertMaterial): THREE.Group {
  const group = new THREE.Group();

  // Tire ring — torus standing vertical in XZ plane (perpendicular to forward axis X)
  const tire = new THREE.TorusGeometry(WHEEL_RADIUS * 0.85, 0.06, 6, 16);
  const tireMesh = new THREE.Mesh(tire, mat);
  // Torus is created in XY plane; rotate so it stands in XZ plane (vertical, facing forward)
  tireMesh.rotation.x = Math.PI / 2;
  group.add(tireMesh);

  // Spokes — two crossing lines
  const spokeMat = new THREE.LineBasicMaterial({ color: 0x666666 });
  const r = WHEEL_RADIUS * 0.8;
  const spokeGeo = new THREE.BufferGeometry();
  spokeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, -r, 0, 0, r, 0,   // vertical spoke
    0, 0, -r, 0, 0, r,   // horizontal spoke
  ]), 3));
  const spokes = new THREE.LineSegments(spokeGeo, spokeMat);
  spokes.rotation.x = Math.PI / 2;
  group.add(spokes);

  return group;
}
