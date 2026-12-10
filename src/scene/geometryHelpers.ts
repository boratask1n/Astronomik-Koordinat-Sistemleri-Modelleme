import * as THREE from 'three';

/**
 * Generates points along a great-circle arc on a sphere of radius `radius`
 * from unit vector `start` to unit vector `end` via spherical linear interpolation (SLERP).
 */
export function buildGreatCircleArcPoints(
  startUnit: THREE.Vector3,
  endUnit: THREE.Vector3,
  radius: number,
  segments = 48
): THREE.Vector3[] {
  const a = startUnit.clone().normalize();
  const b = endUnit.clone().normalize();
  const dot = THREE.MathUtils.clamp(a.dot(b), -1, 1);
  const omega = Math.acos(dot);

  const pts: THREE.Vector3[] = [];
  if (omega < 1e-4) {
    pts.push(a.clone().multiplyScalar(radius));
    pts.push(b.clone().multiplyScalar(radius));
    return pts;
  }

  const sinOmega = Math.sin(omega);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3()
      .addScaledVector(a, Math.sin((1 - t) * omega) / sinOmega)
      .addScaledVector(b, Math.sin(t * omega) / sinOmega)
      .normalize()
      .multiplyScalar(radius);
    pts.push(p);
  }
  return pts;
}

/**
 * Generates points along a full circle lying in the plane defined by two orthonormal
 * vectors `u` and `v`, optionally offset along `center` (for small circles like diurnal paths).
 */
export function buildPlaneCirclePoints(
  u: THREE.Vector3,
  v: THREE.Vector3,
  radius: number,
  segments = 128,
  startAngle = 0,
  arcLength = Math.PI * 2,
  center?: THREE.Vector3
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const angle = startAngle + (i / segments) * arcLength;
    const p = new THREE.Vector3()
      .addScaledVector(u, Math.cos(angle) * radius)
      .addScaledVector(v, Math.sin(angle) * radius);
    if (center) p.add(center);
    pts.push(p);
  }
  return pts;
}

/**
 * Creates a flat fan-shaped planar angle sector mesh (e.g., for Azimuth A on Horizon,
 * Altitude h in the Vertical Plane, Latitude φ in the Meridian Plane, or Declination δ).
 */
export function updateSectorGeometry(
  geometry: THREE.BufferGeometry,
  u: THREE.Vector3,
  v: THREE.Vector3,
  radius: number,
  startAngle: number,
  sweepAngle: number,
  segments = 36,
  origin?: THREE.Vector3
): void {
  const ox = origin ? origin.x : 0;
  const oy = origin ? origin.y : 0;
  const oz = origin ? origin.z : 0;

  const positions = new Float32Array((segments + 2) * 3);
  positions[0] = ox;
  positions[1] = oy;
  positions[2] = oz;

  for (let i = 0; i <= segments; i++) {
    const angle = startAngle + (i / segments) * sweepAngle;
    const c = Math.cos(angle) * radius;
    const s = Math.sin(angle) * radius;
    positions[(i + 1) * 3] = ox + u.x * c + v.x * s;
    positions[(i + 1) * 3 + 1] = oy + u.y * c + v.y * s;
    positions[(i + 1) * 3 + 2] = oz + u.z * c + v.z * s;
  }

  const indices: number[] = [];
  for (let i = 1; i <= segments; i++) {
    indices.push(0, i, i + 1);
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

/**
 * Creates a TubeGeometry along a list of 3D points so important arcs (Azimuth, Altitude,
 * Declination, Hour Angle, PZX sides) render with crisp physical thickness in WebGL.
 */
export function buildArcTubeGeometry(
  points: THREE.Vector3[],
  tubeRadius = 0.032,
  radialSegments = 8
): THREE.BufferGeometry {
  if (points.length < 2) {
    return new THREE.BufferGeometry();
  }
  // Filter nearly duplicate consecutive points to avoid CatmullRom NaNs
  const clean: THREE.Vector3[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    if (points[i].distanceToSquared(clean[clean.length - 1]) > 1e-6) {
      clean.push(points[i]);
    }
  }
  if (clean.length < 2) {
    return new THREE.BufferGeometry();
  }
  const curve = new THREE.CatmullRomCurve3(clean);
  const tubularSegments = Math.max(12, Math.min(96, clean.length * 2));
  return new THREE.TubeGeometry(curve, tubularSegments, tubeRadius, radialSegments, false);
}

/**
 * Creates a composite 3D Observer + Refracting Telescope rig (9 distinct PBR parts)
 * pivoted strictly at bottom-center (y = 0) so it stands flush on Earth's surface
 * or on the Horizon Plane.
 */
export function createObserverTelescopeRig(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ObserverTelescopeRig';

  const platformMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.72,
    metalness: 0.25,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    roughness: 0.24,
    metalness: 0.88,
  });
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.32,
    metalness: 0.45,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.7,
  });
  const figureMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.6,
    metalness: 0.12,
  });
  const coatAccentMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
    metalness: 0.1,
  });

  // 1. Grounded observation plinth (y = 0 to 0.04)
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.04, 24),
    platformMat
  );
  plinth.position.y = 0.02;
  group.add(plinth);

  // 2. Observer figure standing beside telescope (-0.11 X, grounded at y = 0.04)
  const legs = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 0.18, 12),
    darkMetalMat
  );
  legs.position.set(-0.11, 0.13, 0.02);
  group.add(legs);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.048, 0.19, 14),
    figureMat
  );
  torso.position.set(-0.11, 0.31, 0.02);
  group.add(torso);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 16, 16),
    coatAccentMat
  );
  head.position.set(-0.11, 0.46, 0.02);
  group.add(head);

  // 3. Telescope tripod (3 splayed legs)
  const legGeo = new THREE.CylinderGeometry(0.011, 0.015, 0.32, 8);
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + 0.3;
    const leg = new THREE.Mesh(legGeo, darkMetalMat);
    leg.position.set(
      0.1 + Math.cos(angle) * 0.075,
      0.18,
      -0.02 + Math.sin(angle) * 0.075
    );
    leg.rotation.z = Math.cos(angle) * 0.35;
    leg.rotation.x = -Math.sin(angle) * 0.35;
    group.add(leg);
  }

  // 4. Brass equatorial mount head
  const mountHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.042, 0.07, 14),
    brassMat
  );
  mountHead.position.set(0.1, 0.34, -0.02);
  group.add(mountHead);

  // 5. Tilted optical tube assembly (pointing up toward northern sky)
  const otaGroup = new THREE.Group();
  otaGroup.position.set(0.1, 0.39, -0.02);
  otaGroup.rotation.x = -0.68;

  const mainTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.026, 0.36, 16),
    tubeMat
  );
  mainTube.rotation.x = Math.PI / 2;
  otaGroup.add(mainTube);

  const dewShield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.039, 0.034, 0.08, 16),
    brassMat
  );
  dewShield.rotation.x = Math.PI / 2;
  dewShield.position.z = -0.2;
  otaGroup.add(dewShield);

  const eyepiece = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.018, 0.07, 12),
    darkMetalMat
  );
  eyepiece.rotation.x = Math.PI / 2;
  eyepiece.position.z = 0.2;
  otaGroup.add(eyepiece);

  group.add(otaGroup);

  return group;
}

/**
 * Creates a background deep-space starfield using InstancedMesh with subtle
 * astrophysical B-V color temperature variations.
 */
export function createStarfieldInstanced(count = 420, minRadius = 26, maxRadius = 46): THREE.InstancedMesh {
  const geo = new THREE.SphereGeometry(0.055, 6, 6);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, count);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = [0xe2e8f0, 0xbfdbfe, 0xfef3c7, 0xfde68a, 0xc7d2fe];

  // Deterministic PRNG so starfield looks clean and reproducible
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const u = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const r = minRadius + rand() * (maxRadius - minRadius);
    const s = Math.sqrt(1 - u * u);

    dummy.position.set(r * s * Math.cos(theta), r * u, r * s * Math.sin(theta));
    const scale = 0.55 + rand() * 1.45;
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    color.setHex(palette[Math.floor(rand() * palette.length)]);
    color.multiplyScalar(0.55 + rand() * 0.45);
    mesh.setColorAt(i, color);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.frustumCulled = false;
  return mesh;
}
