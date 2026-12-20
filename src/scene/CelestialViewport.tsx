import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AstronomyState,
  AzimuthOrigin,
  CoordinateSystemId,
  DEG2RAD,
  GALACTIC_INCLINATION_DEG,
  OBLIQUITY_DEG,
  SolarEphemeris,
  formatDeg,
} from '../astronomy/math';
import { CameraPresetId, LayerFlags } from '../astronomy/lessons';
import { createEarthTexture, createHorizonCompassTexture } from './textures';
import {
  buildArcTubeGeometry,
  buildGreatCircleArcPoints,
  buildPlaneCirclePoints,
  createObserverTelescopeRig,
  createStarfieldInstanced,
  updateSectorGeometry,
} from './geometryHelpers';

export interface CelestialViewportProps {
  astro: AstronomyState;
  solar: SolarEphemeris;
  trackingSun: boolean;
  azimuthOrigin: AzimuthOrigin;
  activeSystem: CoordinateSystemId;
  levelSystemPlane: boolean;
  frameBlend: number; // 0 = Dünya ekseni dik, 1 = Ufuk yatay
  layers: LayerFlags;
  isPlaying: boolean;
  playSpeedHoursPerSec: number;
  onAdvanceLst: (deltaHours: number) => void;
  cameraPreset: CameraPresetId;
  cameraRequestNonce: number;
  highlightTermId: string | null;
}

interface LabelDef {
  id: string;
  colorClass: string;
  defaultText: string;
}

const SPHERE_RADIUS = 4.6;

const LABEL_DEFS: LabelDef[] = [
  { id: 'zenith', colorClass: 'text-slate-100 border-slate-500/70', defaultText: 'Z (Zenit)' },
  { id: 'nadir', colorClass: 'text-slate-400 border-slate-700/70', defaultText: "Z' (Nadir)" },
  { id: 'ncp', colorClass: 'text-amber-300 border-amber-400/70', defaultText: 'NCP (Kuzey Gök Kutbu)' },
  { id: 'scp', colorClass: 'text-amber-500/90 border-amber-600/60', defaultText: 'SCP (Güney Gök Kutbu)' },
  { id: 'north', colorClass: 'text-cyan-300 border-cyan-500/70', defaultText: 'K (N)' },
  { id: 'south', colorClass: 'text-slate-200 border-slate-600/70', defaultText: 'G (S)' },
  { id: 'east', colorClass: 'text-slate-200 border-slate-600/70', defaultText: 'D (E)' },
  { id: 'west', colorClass: 'text-slate-200 border-slate-600/70', defaultText: 'B (W)' },
  { id: 'star', colorClass: 'text-white border-sky-300/90 font-semibold', defaultText: 'Yıldız (X)' },
  { id: 'equator', colorClass: 'text-amber-300 border-amber-500/60', defaultText: 'Gök Ekvatoru' },
  { id: 'vernal', colorClass: 'text-violet-300 border-violet-400/70', defaultText: 'Υ (İlkbahar)' },
  { id: 'azimuth', colorClass: 'text-cyan-300 border-cyan-500/70', defaultText: 'A' },
  { id: 'altitude', colorClass: 'text-cyan-200 border-cyan-400/70', defaultText: 'h' },
  { id: 'declination', colorClass: 'text-amber-200 border-amber-400/70', defaultText: 'δ' },
  { id: 'hourAngle', colorClass: 'text-amber-300 border-amber-500/70', defaultText: 'H' },
  { id: 'rightAscension', colorClass: 'text-violet-300 border-violet-400/70', defaultText: 'α' },
  { id: 'phiPole', colorClass: 'text-emerald-300 border-emerald-500/70', defaultText: 'φ' },
  { id: 'phiEq', colorClass: 'text-amber-300 border-amber-500/70', defaultText: '90°−φ' },
  { id: 'phiZenith', colorClass: 'text-emerald-200 border-emerald-500/60', defaultText: 'φ' },
  { id: 'earthPhi', colorClass: 'text-emerald-200 border-emerald-400/80 font-semibold', defaultText: 'Enlem φ' },
  { id: 'pzxPZ', colorClass: 'text-rose-200 border-rose-400/75', defaultText: '90°−φ' },
  { id: 'pzxPX', colorClass: 'text-rose-200 border-rose-400/75', defaultText: '90°−δ' },
  { id: 'pzxZX', colorClass: 'text-rose-200 border-rose-400/75', defaultText: 'z=90°−h' },
  { id: 'solsticeSummer', colorClass: 'text-yellow-200 border-yellow-400/70', defaultText: '21 Haz (λ=90°)' },
  { id: 'solsticeWinter', colorClass: 'text-sky-200 border-sky-400/70', defaultText: '21 Ara (λ=270°)' },
  { id: 'equinoxAutumn', colorClass: 'text-violet-200 border-violet-400/60', defaultText: '23 Eyl (λ=180°)' },
  { id: 'eclipticSun', colorClass: 'text-yellow-200 border-amber-400/90 font-semibold', defaultText: '☉ Güneş' },
  { id: 'nep', colorClass: 'text-violet-200 border-violet-400/80 font-semibold', defaultText: 'NEP (Kuzey Ekliptik)' },
  { id: 'sep', colorClass: 'text-violet-400 border-violet-600/60', defaultText: 'SEP' },
  { id: 'eclLon', colorClass: 'text-violet-300 border-violet-400/80', defaultText: 'λ' },
  { id: 'eclLat', colorClass: 'text-violet-200 border-violet-400/80', defaultText: 'β' },
  { id: 'obliqProof', colorClass: 'text-violet-200 border-violet-400/70', defaultText: 'ε=23.4°' },
  { id: 'ngp', colorClass: 'text-pink-200 border-pink-400/80 font-semibold', defaultText: 'NGP (Kuzey Galaktik)' },
  { id: 'sgp', colorClass: 'text-pink-400 border-pink-600/60', defaultText: 'SGP' },
  { id: 'galCenter', colorClass: 'text-pink-200 border-pink-400/85 font-semibold', defaultText: 'GC · Sgr A* (l=0°)' },
  { id: 'gal90', colorClass: 'text-pink-300 border-pink-500/65', defaultText: 'l=90° (Kuğu)' },
  { id: 'galAnti', colorClass: 'text-pink-400/90 border-pink-700/60', defaultText: 'l=180° (Antimerkez)' },
  { id: 'galLon', colorClass: 'text-pink-300 border-pink-400/80', defaultText: 'l' },
  { id: 'galLat', colorClass: 'text-pink-200 border-pink-400/80', defaultText: 'b' },
  { id: 'galInclProof', colorClass: 'text-pink-200 border-pink-400/70', defaultText: 'i_G=62.9°' },
  { id: 'observer', colorClass: 'text-emerald-300 border-emerald-400/70', defaultText: 'Gözlemci' },
  { id: 'tangentHorizon', colorClass: 'text-cyan-300 border-cyan-400/70', defaultText: 'Teğet Ufuk' },
];

const CAMERA_PRESET_POSITIONS: Record<CameraPresetId, [number, number, number]> = {
  isometric: [9.4, 5.4, 7.6],
  'meridian-east': [11.8, 1.3, 0.2], // Pure side view looking from East toward Meridian (textbook cross-section!)
  'earth-side': [9.6, 2.2, 5.2], // Side-angled view emphasizing Earth & tangent plane
  'zenith-top': [0.2, 12.2, 2.6], // Looking down from Zenith to inspect Azimuth
  'pole-axis': [6.8, 7.8, -6.4], // Looking from Northern side toward NCP
};

// Reusable module-scope math objects (Zero GC inside render loop)
const _projVec = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _vU = new THREE.Vector3();
const _vV = new THREE.Vector3();
const _basisX = new THREE.Vector3();
const _basisY = new THREE.Vector3();
const _basisZ = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();
const _targetWorldQuat = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const CelestialViewport: React.FC<CelestialViewportProps> = ({
  astro,
  solar,
  trackingSun,
  azimuthOrigin,
  activeSystem,
  levelSystemPlane,
  frameBlend,
  layers,
  isPlaying,
  playSpeedHoursPerSec,
  onAdvanceLst,
  cameraPreset,
  cameraRequestNonce,
  highlightTermId,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const [contextLost, setContextLost] = useState(false);

  // Store latest props in refs so the WebGL scene never tears down on state changes
  const propsRef = useRef({
    astro,
    solar,
    trackingSun,
    azimuthOrigin,
    activeSystem,
    levelSystemPlane,
    frameBlend,
    layers,
    isPlaying,
    playSpeedHoursPerSec,
    onAdvanceLst,
    highlightTermId,
  });
  propsRef.current = {
    astro,
    solar,
    trackingSun,
    azimuthOrigin,
    activeSystem,
    levelSystemPlane,
    frameBlend,
    layers,
    isPlaying,
    playSpeedHoursPerSec,
    onAdvanceLst,
    highlightTermId,
  };

  // Internal scene controller ref for imperative updates
  const controllerRef = useRef<{
    requestRender: () => void;
    triggerCameraPreset: (preset: CameraPresetId) => void;
    rebuildHorizonTexture: (origin: AzimuthOrigin) => void;
    markDirty: () => void;
  } | null>(null);

  // Trigger camera preset smoothly when requested
  useEffect(() => {
    controllerRef.current?.triggerCameraPreset(cameraPreset);
  }, [cameraPreset, cameraRequestNonce]);

  // Rebuild horizon compass texture when Azimuth origin (N vs S) toggles
  useEffect(() => {
    controllerRef.current?.rebuildHorizonTexture(azimuthOrigin);
  }, [azimuthOrigin]);

  // Mark geometry dirty whenever astronomical parameters or layers change
  useEffect(() => {
    controllerRef.current?.markDirty();
  }, [
    astro,
    solar,
    trackingSun,
    activeSystem,
    levelSystemPlane,
    frameBlend,
    layers,
    isPlaying,
    playSpeedHoursPerSec,
    highlightTermId,
  ]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = mount.clientWidth || window.innerWidth;
    const height = mount.clientHeight || window.innerHeight;

    // Scene & Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.012);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
    camera.position.set(...CAMERA_PRESET_POSITIONS.isometric);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    // WebGL context loss listeners
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Mandatory studio environment map for metallic brass / glass PBR reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Balanced 3-point lighting rig (Warm Key + Cool Hemisphere Fill + Rim Light)
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    keyLight.position.set(10, 14, 9);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 36;
      const d = 8;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-10, -4, -10);
    scene.add(rimLight);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.enablePan = false;
    controls.minDistance = 5.4;
    controls.maxDistance = 24;
    controls.target.set(0, 0, 0);

    // Cancel camera preset animation if user manually orbits
    let activeCameraTarget: THREE.Vector3 | null = null;
    const onControlStart = () => {
      activeCameraTarget = null;
    };
    controls.addEventListener('start', onControlStart);

    // Deep-space instanced starfield (fixed in world background)
    const starfield = createStarfieldInstanced(420, 28, 52);
    scene.add(starfield);

    // =========================================================================
    // WORLD ROOT: rotates by (1 - blend) * (90° - φ) around X so the user
    // continuously transforms between "Earth Axis Vertical" and "Horizon Flat"!
    // =========================================================================
    const worldRoot = new THREE.Group();
    scene.add(worldRoot);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 1. Translucent Celestial Sphere Shell + subtle structural wireframe
    const celestialShellGeo = new THREE.SphereGeometry(SPHERE_RADIUS, 48, 32);
    const celestialShellMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.18,
      metalness: 0.05,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
      clearcoat: 0.6,
    });
    const celestialShell = new THREE.Mesh(celestialShellGeo, celestialShellMat);
    celestialShell.renderOrder = 1;
    worldRoot.add(celestialShell);

    // 2. Local Meridian Ring (N-Z-S-Z') in YZ plane
    const meridianGeo = new THREE.TorusGeometry(SPHERE_RADIUS, 0.022, 10, 128);
    meridianGeo.rotateY(Math.PI / 2);
    const meridianMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.35,
      metalness: 0.75,
    });
    const meridianRing = new THREE.Mesh(meridianGeo, meridianMat);
    worldRoot.add(meridianRing);

    // Prime Vertical (East-Zenith-West-Nadir) faint structural reference ring
    const primeVertGeo = new THREE.TorusGeometry(SPHERE_RADIUS, 0.011, 8, 96);
    const primeVertMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.5,
      metalness: 0.4,
      transparent: true,
      opacity: 0.35,
    });
    const primeVertRing = new THREE.Mesh(primeVertGeo, primeVertMat);
    worldRoot.add(primeVertRing);

    // 3. Geocentric (True) Horizon Reference Ring at y = 0 (visible during Earth view to show parallelism!)
    const trueHorizonRingGeo = new THREE.TorusGeometry(SPHERE_RADIUS, 0.022, 10, 128);
    trueHorizonRingGeo.rotateX(Math.PI / 2);
    const trueHorizonRingMat = new THREE.MeshStandardMaterial({
      color: 0x0891b2,
      roughness: 0.3,
      metalness: 0.7,
      transparent: true,
      opacity: 0.85,
    });
    const trueHorizonRing = new THREE.Mesh(trueHorizonRingGeo, trueHorizonRingMat);
    worldRoot.add(trueHorizonRing);

    // 4. Observer's Tangent / Horizon Compass Disc (slides smoothly from Earth's surface y = R_E down to y = 0!)
    let horizonTexture = createHorizonCompassTexture(maxAniso, propsRef.current.azimuthOrigin);
    const horizonDiscGeo = new THREE.CircleGeometry(1, 96);
    horizonDiscGeo.rotateX(-Math.PI / 2);
    const horizonDiscMat = new THREE.MeshBasicMaterial({
      map: horizonTexture,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const horizonDisc = new THREE.Mesh(horizonDiscGeo, horizonDiscMat);
    horizonDisc.renderOrder = 2;
    worldRoot.add(horizonDisc);

    // Outer metallic bezel for the observer's tangent horizon disc
    const tangentBezelGeo = new THREE.TorusGeometry(1, 0.012, 8, 96);
    tangentBezelGeo.rotateX(Math.PI / 2);
    const tangentBezelMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      roughness: 0.25,
      metalness: 0.8,
      emissive: 0x083344,
      emissiveIntensity: 0.5,
    });
    const tangentBezel = new THREE.Mesh(tangentBezelGeo, tangentBezelMat);
    worldRoot.add(tangentBezel);

    // 5. Zenith–Nadir Axis Line & Markers
    const zenithAxisMat = new THREE.LineDashedMaterial({
      color: 0x94a3b8,
      dashSize: 0.16,
      gapSize: 0.1,
      transparent: true,
      opacity: 0.75,
    });
    const zenithAxisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -SPHERE_RADIUS, 0),
      new THREE.Vector3(0, SPHERE_RADIUS, 0),
    ]);
    const zenithAxisLine = new THREE.Line(zenithAxisGeo, zenithAxisMat);
    zenithAxisLine.computeLineDistances();
    worldRoot.add(zenithAxisLine);

    // Radial Emerald Vector from Earth Center to Zenith (emphasizes Earth-radius -> Zenith line!)
    const zenithRayGeo = new THREE.CylinderGeometry(0.016, 0.016, SPHERE_RADIUS, 10);
    zenithRayGeo.translate(0, SPHERE_RADIUS / 2, 0);
    const zenithRayMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      roughness: 0.3,
      metalness: 0.5,
      emissive: 0x065f46,
      emissiveIntensity: 0.5,
    });
    const zenithRay = new THREE.Mesh(zenithRayGeo, zenithRayMat);
    worldRoot.add(zenithRay);

    const nodeSphereGeo = new THREE.SphereGeometry(0.11, 18, 18);
    const zenithNode = new THREE.Mesh(
      nodeSphereGeo,
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.4,
      })
    );
    zenithNode.position.set(0, SPHERE_RADIUS, 0);
    worldRoot.add(zenithNode);

    const nadirNode = new THREE.Mesh(
      nodeSphereGeo,
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.5,
        metalness: 0.3,
      })
    );
    nadirNode.position.set(0, -SPHERE_RADIUS, 0);
    worldRoot.add(nadirNode);

    // 6. Procedural 3D Earth Globe + Atmosphere Rim + Observer Rig
    const earthTexture = createEarthTexture(maxAniso);
    const earthGroup = new THREE.Group();
    worldRoot.add(earthGroup);

    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 36),
      new THREE.MeshStandardMaterial({
        map: earthTexture,
        roughness: 0.62,
        metalness: 0.12,
      })
    );
    earthMesh.receiveShadow = true;
    earthGroup.add(earthMesh);

    const earthAtmo = new THREE.Mesh(
      new THREE.SphereGeometry(1.035, 36, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    earthGroup.add(earthAtmo);

    // Earth Equator crisp amber ring hugging the Earth globe
    const earthEqRingGeo = new THREE.TorusGeometry(1.015, 0.015, 8, 96);
    earthEqRingGeo.rotateX(Math.PI / 2);
    const earthEqRing = new THREE.Mesh(
      earthEqRingGeo,
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.25,
        metalness: 0.85,
      })
    );
    earthGroup.add(earthEqRing);

    // Composite 3D Observer + Telescope Rig standing at (0, R_E, 0)
    const observerRig = createObserverTelescopeRig();
    worldRoot.add(observerRig);

    // 7. Equatorial System Static-relative Group (rotates with latitude φ around X!)
    // Local +Y = NCP, Local XZ plane = Celestial Equator!
    const equatorialGroup = new THREE.Group();
    worldRoot.add(equatorialGroup);

    // Polar Axis (NCP - SCP metallic spindle)
    const polarAxisMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, SPHERE_RADIUS * 2.12, 12),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.25,
        metalness: 0.88,
        emissive: 0x78350f,
        emissiveIntensity: 0.4,
      })
    );
    equatorialGroup.add(polarAxisMesh);

    // Arrowhead cones pointing to NCP
    const ncpCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.28, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        roughness: 0.22,
        metalness: 0.85,
        emissive: 0xb45309,
        emissiveIntensity: 0.55,
      })
    );
    ncpCone.position.set(0, SPHERE_RADIUS + 0.18, 0);
    equatorialGroup.add(ncpCone);

    const ncpNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 18, 18),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.8,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    ncpNode.position.set(0, SPHERE_RADIUS, 0);
    equatorialGroup.add(ncpNode);

    const scpNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xb45309,
        emissive: 0x78350f,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.6,
      })
    );
    scpNode.position.set(0, -SPHERE_RADIUS, 0);
    equatorialGroup.add(scpNode);

    // Celestial Equator main brass ring (XZ plane inside equatorialGroup)
    const celEqRingGeo = new THREE.TorusGeometry(SPHERE_RADIUS, 0.032, 12, 144);
    celEqRingGeo.rotateX(Math.PI / 2);
    const celEqRingMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.24,
      metalness: 0.85,
      emissive: 0x78350f,
      emissiveIntensity: 0.35,
    });
    const celEqRing = new THREE.Mesh(celEqRingGeo, celEqRingMat);
    equatorialGroup.add(celEqRing);

    // Subtle Celestial Equator translucent disc plane for immediate spatial plane comprehension
    const celEqPlaneGeo = new THREE.CircleGeometry(SPHERE_RADIUS, 96);
    celEqPlaneGeo.rotateX(-Math.PI / 2);
    const celEqPlane = new THREE.Mesh(
      celEqPlaneGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.055,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    celEqPlane.renderOrder = 1;
    equatorialGroup.add(celEqPlane);

    // Hour tick marks around the Celestial Equator (every 15° = 1h)
    const tickGeo = new THREE.BoxGeometry(0.025, 0.025, 0.16);
    const tickMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      roughness: 0.3,
      metalness: 0.7,
    });
    const eqTicks = new THREE.InstancedMesh(tickGeo, tickMat, 24);
    const tickDummy = new THREE.Object3D();
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      tickDummy.position.set(Math.sin(ang) * SPHERE_RADIUS, 0, Math.cos(ang) * SPHERE_RADIUS);
      tickDummy.rotation.set(0, ang, 0);
      tickDummy.scale.setScalar(i % 6 === 0 ? 1.5 : 1);
      tickDummy.updateMatrix();
      eqTicks.setMatrixAt(i, tickDummy.matrix);
    }
    eqTicks.instanceMatrix.needsUpdate = true;
    eqTicks.computeBoundingSphere();
    equatorialGroup.add(eqTicks);

    // Ecliptic Ring, Plane Disc, 30° Ticks & NEP–SEP Spindle (tilted 23.44° around Vernal Equinox axis)
    const eclipticGroup = new THREE.Group();
    equatorialGroup.add(eclipticGroup);
    const obliqRad = OBLIQUITY_DEG * DEG2RAD;

    // eclipticFrameGroup has XZ = Ecliptic Plane, +Y = NEP, -Y = SEP, +Z = Vernal Equinox (λ=0°), +X = Summer Solstice (λ=90°)
    const eclipticFrameGroup = new THREE.Group();
    eclipticFrameGroup.rotation.z = obliqRad;
    eclipticGroup.add(eclipticFrameGroup);

    const eclipticRingGeo = new THREE.TorusGeometry(SPHERE_RADIUS, 0.026, 12, 144);
    eclipticRingGeo.rotateX(Math.PI / 2);
    const eclipticRing = new THREE.Mesh(
      eclipticRingGeo,
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        roughness: 0.28,
        metalness: 0.65,
        emissive: 0x5b21b6,
        emissiveIntensity: 0.5,
      })
    );
    eclipticFrameGroup.add(eclipticRing);

    const eclipticDiscGeo = new THREE.CircleGeometry(SPHERE_RADIUS, 96);
    eclipticDiscGeo.rotateX(-Math.PI / 2);
    const eclipticDiscMat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const eclipticDisc = new THREE.Mesh(eclipticDiscGeo, eclipticDiscMat);
    eclipticDisc.renderOrder = 1;
    eclipticFrameGroup.add(eclipticDisc);

    // 12 Ecliptic Longitude ticks (every 30°, matching the 12 Zodiac sectors)
    const eclTicks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.025, 0.025, 0.17),
      new THREE.MeshStandardMaterial({ color: 0xddd6fe, roughness: 0.3, metalness: 0.7 }),
      12
    );
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      tickDummy.position.set(Math.sin(ang) * SPHERE_RADIUS, 0, Math.cos(ang) * SPHERE_RADIUS);
      tickDummy.rotation.set(0, ang, 0);
      tickDummy.scale.setScalar(i % 3 === 0 ? 1.5 : 1);
      tickDummy.updateMatrix();
      eclTicks.setMatrixAt(i, tickDummy.matrix);
    }
    eclTicks.instanceMatrix.needsUpdate = true;
    eclTicks.computeBoundingSphere();
    eclipticFrameGroup.add(eclTicks);

    // NEP – SEP Axis Spindle & Pole Nodes
    const eclAxisGroup = new THREE.Group();
    eclipticFrameGroup.add(eclAxisGroup);
    const eclAxisMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, SPHERE_RADIUS * 2.08, 10),
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        roughness: 0.25,
        metalness: 0.82,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.45,
      })
    );
    eclAxisGroup.add(eclAxisMesh);
    const nepCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.078, 0.25, 14),
      new THREE.MeshStandardMaterial({
        color: 0xc4b5fd,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.6,
        roughness: 0.25,
        metalness: 0.75,
      })
    );
    nepCone.position.set(0, SPHERE_RADIUS + 0.16, 0);
    eclAxisGroup.add(nepCone);
    const nepNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xc4b5fd,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.45,
      })
    );
    nepNode.position.set(0, SPHERE_RADIUS, 0);
    eclAxisGroup.add(nepNode);
    const sepNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0x6d28d9,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.5,
      })
    );
    sepNode.position.set(0, -SPHERE_RADIUS, 0);
    eclAxisGroup.add(sepNode);

    // Summer Solstice (+23.44°, λ=90°) & Winter Solstice (-23.44°, λ=270°) nodes on Ecliptic
    const summerSolsticeNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xeab308,
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.3,
      })
    );
    summerSolsticeNode.position.set(
      SPHERE_RADIUS * Math.cos(obliqRad),
      SPHERE_RADIUS * Math.sin(obliqRad),
      0
    );
    eclipticGroup.add(summerSolsticeNode);

    const winterSolsticeNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.3,
      })
    );
    winterSolsticeNode.position.set(
      -SPHERE_RADIUS * Math.cos(obliqRad),
      -SPHERE_RADIUS * Math.sin(obliqRad),
      0
    );
    eclipticGroup.add(winterSolsticeNode);

    // Autumnal Equinox node (23 Eylül, λ=180°, α=12h, δ=0°)
    const autumnEquinoxNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xc4b5fd,
        emissive: 0x6d28d9,
        emissiveIntensity: 0.7,
        roughness: 0.25,
        metalness: 0.4,
      })
    );
    autumnEquinoxNode.position.set(0, 0, -SPHERE_RADIUS);
    eclipticGroup.add(autumnEquinoxNode);

    // Live Date-Driven Sun Marker along the Ecliptic (visible when observing a star + Ecliptic on)
    const eclipticSunNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 18, 18),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.15,
        metalness: 0.15,
      })
    );
    eclipticGroup.add(eclipticSunNode);

    // 7B. GALACTIC SYSTEM GROUP (IAU 1958 / J2000 — oriented via basis [g90, NGP, GC])
    // Local XZ = Milky Way Galactic Plane, +Y = NGP, -Y = SGP, +Z = Galactic Center (Sgr A*, l=0°), +X = l=90°
    const galacticGroup = new THREE.Group();
    worldRoot.add(galacticGroup);

    const galRingGeo = new THREE.TorusGeometry(SPHERE_RADIUS, 0.028, 12, 144);
    galRingGeo.rotateX(Math.PI / 2);
    const galRing = new THREE.Mesh(
      galRingGeo,
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        roughness: 0.26,
        metalness: 0.65,
        emissive: 0x9d174d,
        emissiveIntensity: 0.55,
      })
    );
    galacticGroup.add(galRing);

    const galDiscGeo = new THREE.CircleGeometry(SPHERE_RADIUS, 96);
    galDiscGeo.rotateX(-Math.PI / 2);
    const galDiscMat = new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.065,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const galDisc = new THREE.Mesh(galDiscGeo, galDiscMat);
    galDisc.renderOrder = 1;
    galacticGroup.add(galDisc);

    // 12 Galactic Longitude ticks (every 30° from l=0° GC)
    const galTicks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.025, 0.025, 0.17),
      new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.3, metalness: 0.7 }),
      12
    );
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      tickDummy.position.set(Math.sin(ang) * SPHERE_RADIUS, 0, Math.cos(ang) * SPHERE_RADIUS);
      tickDummy.rotation.set(0, ang, 0);
      tickDummy.scale.setScalar(i % 3 === 0 ? 1.5 : 1);
      tickDummy.updateMatrix();
      galTicks.setMatrixAt(i, tickDummy.matrix);
    }
    galTicks.instanceMatrix.needsUpdate = true;
    galTicks.computeBoundingSphere();
    galacticGroup.add(galTicks);

    // NGP – SGP Axis Spindle & Nodes
    const galAxisMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, SPHERE_RADIUS * 2.08, 10),
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        roughness: 0.25,
        metalness: 0.82,
        emissive: 0x831843,
        emissiveIntensity: 0.45,
      })
    );
    galacticGroup.add(galAxisMesh);

    const ngpCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.078, 0.25, 14),
      new THREE.MeshStandardMaterial({
        color: 0xf9a8d4,
        emissive: 0xdb2777,
        emissiveIntensity: 0.65,
        roughness: 0.24,
        metalness: 0.75,
      })
    );
    ngpCone.position.set(0, SPHERE_RADIUS + 0.16, 0);
    galacticGroup.add(ngpCone);

    const ngpNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xf9a8d4,
        emissive: 0xdb2777,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.45,
      })
    );
    ngpNode.position.set(0, SPHERE_RADIUS, 0);
    galacticGroup.add(ngpNode);

    const sgpNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0x9d174d,
        emissive: 0x831843,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.5,
      })
    );
    sgpNode.position.set(0, -SPHERE_RADIUS, 0);
    galacticGroup.add(sgpNode);

    // Galactic Center (Sgr A*, l=0°, b=0°), l=90° (Cygnus), l=180° (Anticenter)
    const galCenterNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xec4899,
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.3,
      })
    );
    galCenterNode.position.set(0, 0, SPHERE_RADIUS);
    galacticGroup.add(galCenterNode);

    const gal90Node = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xf9a8d4,
        emissive: 0xbe185d,
        emissiveIntensity: 0.7,
        roughness: 0.25,
        metalness: 0.45,
      })
    );
    gal90Node.position.set(SPHERE_RADIUS, 0, 0);
    galacticGroup.add(gal90Node);

    const galAntiNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xbe185d,
        emissive: 0x831843,
        emissiveIntensity: 0.5,
        roughness: 0.3,
        metalness: 0.4,
      })
    );
    galAntiNode.position.set(0, 0, -SPHERE_RADIUS);
    galacticGroup.add(galAntiNode);

    // Vernal Equinox Node (Υ)
    const vernalNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xc4b5fd,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.5,
      })
    );
    worldRoot.add(vernalNode);

    // 8. Star Beacon (multi-part composite: core + halo ring + sightline from origin)
    const starGroup = new THREE.Group();
    const starCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xbae6fd,
      emissiveIntensity: 1.6,
      roughness: 0.1,
      metalness: 0.1,
    });
    const starCore = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 20), starCoreMat);
    starGroup.add(starCore);

    const starHaloMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.78,
    });
    const starHalo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 32), starHaloMat);
    starGroup.add(starHalo);
    worldRoot.add(starGroup);

    const starSightGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, SPHERE_RADIUS, 0),
    ]);
    const starSightMat = new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.65,
    });
    const starSightLine = new THREE.Line(starSightGeo, starSightMat);
    worldRoot.add(starSightLine);

    // Horizon Foot Marker (F) & Equator Foot Marker (Q)
    const horizonFootNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 0.7,
      })
    );
    worldRoot.add(horizonFootNode);

    const equatorFootNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.7,
      })
    );
    worldRoot.add(equatorFootNode);

    const eclipticFootNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.082, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.75,
      })
    );
    worldRoot.add(eclipticFootNode);

    const galacticFootNode = new THREE.Mesh(
      new THREE.SphereGeometry(0.082, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xdb2777,
        emissiveIntensity: 0.75,
      })
    );
    worldRoot.add(galacticFootNode);

    // 9. Dynamic Coordinate Groups (rebuilt cleanly when params change)
    const dynamicGroup = new THREE.Group();
    worldRoot.add(dynamicGroup);

    // Reusable dynamic materials
    const cyanArcMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.5,
    });
    const cyanThinLineMat = new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.55,
    });
    const cyanSectorMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const amberArcMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.6,
    });
    const amberThinLineMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
    });
    const amberSectorMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const violetArcMat = new THREE.MeshStandardMaterial({
      color: 0xa78bfa,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.5,
    });
    const violetThinLineMat = new THREE.LineBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.58,
    });
    const violetSectorMat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pinkArcMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xdb2777,
      emissiveIntensity: 0.6,
      roughness: 0.25,
      metalness: 0.5,
    });
    const pinkThinLineMat = new THREE.LineBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.6,
    });
    const pinkSectorMat = new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const emeraldSectorMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const emeraldArcMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.5,
    });
    const pzxArcMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.45,
    });
    const diurnalAboveMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
    });
    const diurnalBelowMat = new THREE.LineBasicMaterial({
      color: 0x475569,
      transparent: true,
      opacity: 0.38,
    });

    // Dynamic meshes we update in place or swap geometry safely with dispose
    const azSectorGeo = new THREE.BufferGeometry();
    const azSectorMesh = new THREE.Mesh(azSectorGeo, cyanSectorMat);
    azSectorMesh.renderOrder = 3;
    dynamicGroup.add(azSectorMesh);

    const altSectorGeo = new THREE.BufferGeometry();
    const altSectorMesh = new THREE.Mesh(altSectorGeo, cyanSectorMat);
    altSectorMesh.renderOrder = 3;
    dynamicGroup.add(altSectorMesh);

    const decSectorGeo = new THREE.BufferGeometry();
    const decSectorMesh = new THREE.Mesh(decSectorGeo, amberSectorMat);
    decSectorMesh.renderOrder = 3;
    dynamicGroup.add(decSectorMesh);

    const eclLatSectorGeo = new THREE.BufferGeometry();
    const eclLatSectorMesh = new THREE.Mesh(eclLatSectorGeo, violetSectorMat);
    eclLatSectorMesh.renderOrder = 3;
    dynamicGroup.add(eclLatSectorMesh);

    const obliqSectorGeo = new THREE.BufferGeometry();
    const obliqSectorMesh = new THREE.Mesh(obliqSectorGeo, violetSectorMat);
    obliqSectorMesh.renderOrder = 3;
    dynamicGroup.add(obliqSectorMesh);

    const galLatSectorGeo = new THREE.BufferGeometry();
    const galLatSectorMesh = new THREE.Mesh(galLatSectorGeo, pinkSectorMat);
    galLatSectorMesh.renderOrder = 3;
    dynamicGroup.add(galLatSectorMesh);

    const galInclSectorGeo = new THREE.BufferGeometry();
    const galInclSectorMesh = new THREE.Mesh(galInclSectorGeo, pinkSectorMat);
    galInclSectorMesh.renderOrder = 3;
    dynamicGroup.add(galInclSectorMesh);

    const phiPoleSectorGeo = new THREE.BufferGeometry();
    const phiPoleSectorMesh = new THREE.Mesh(phiPoleSectorGeo, emeraldSectorMat);
    phiPoleSectorMesh.renderOrder = 3;
    dynamicGroup.add(phiPoleSectorMesh);

    const phiEqSectorGeo = new THREE.BufferGeometry();
    const phiEqSectorMesh = new THREE.Mesh(phiEqSectorGeo, amberSectorMat);
    phiEqSectorMesh.renderOrder = 3;
    dynamicGroup.add(phiEqSectorMesh);

    const phiZenithSectorGeo = new THREE.BufferGeometry();
    const phiZenithSectorMesh = new THREE.Mesh(phiZenithSectorGeo, emeraldSectorMat);
    phiZenithSectorMesh.renderOrder = 3;
    dynamicGroup.add(phiZenithSectorMesh);

    // Helper for swappable tube meshes
    const makeSwappableMesh = (mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      dynamicGroup.add(mesh);
      return mesh;
    };
    const makeSwappableLine = (mat: THREE.LineBasicMaterial) => {
      const line = new THREE.Line(new THREE.BufferGeometry(), mat);
      dynamicGroup.add(line);
      return line;
    };

    const azArcMesh = makeSwappableMesh(cyanArcMat);
    const altArcMesh = makeSwappableMesh(cyanArcMat);
    const verticalCircleLine = makeSwappableLine(cyanThinLineMat);

    const decArcMesh = makeSwappableMesh(amberArcMat);
    const haArcMesh = makeSwappableMesh(amberArcMat);
    const raArcMesh = makeSwappableMesh(violetArcMat);
    const hourCircleLine = makeSwappableLine(amberThinLineMat);

    const eclLonArcMesh = makeSwappableMesh(violetArcMat);
    const eclLatArcMesh = makeSwappableMesh(violetArcMat);
    const eclMeridianLine = makeSwappableLine(violetThinLineMat);
    const obliqArcMesh = makeSwappableMesh(violetArcMat);

    const galLonArcMesh = makeSwappableMesh(pinkArcMat);
    const galLatArcMesh = makeSwappableMesh(pinkArcMat);
    const galMeridianLine = makeSwappableLine(pinkThinLineMat);
    const galInclArcMesh = makeSwappableMesh(pinkArcMat);

    const phiPoleArcMesh = makeSwappableMesh(emeraldArcMat);
    const phiEqArcMesh = makeSwappableMesh(amberArcMat);
    const phiZenithArcMesh = makeSwappableMesh(emeraldArcMat);

    const pzxPZMesh = makeSwappableMesh(pzxArcMat);
    const pzxPXMesh = makeSwappableMesh(pzxArcMat);
    const pzxZXMesh = makeSwappableMesh(pzxArcMat);

    const diurnalAboveLine = new THREE.LineSegments(new THREE.BufferGeometry(), diurnalAboveMat);
    const diurnalBelowLine = new THREE.LineSegments(new THREE.BufferGeometry(), diurnalBelowMat);
    dynamicGroup.add(diurnalAboveLine);
    dynamicGroup.add(diurnalBelowLine);

    // Earth-Surface Geographic Latitude Proof Group (scaled dynamically by earthR in updateMorphTransform)
    const earthLatGroup = new THREE.Group();
    worldRoot.add(earthLatGroup);

    const earthLatSectorGeo = new THREE.BufferGeometry();
    const earthLatSectorMesh = new THREE.Mesh(
      earthLatSectorGeo,
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    earthLatSectorMesh.renderOrder = 4;
    earthLatGroup.add(earthLatSectorMesh);

    const earthLatArcMesh = new THREE.Mesh(new THREE.BufferGeometry(), emeraldArcMat);
    earthLatGroup.add(earthLatArcMesh);

    const earthEqRayLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)]),
      new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 })
    );
    earthLatGroup.add(earthEqRayLine);

    const swapGeometry = (obj: THREE.Mesh | THREE.Line | THREE.LineSegments, nextGeo: THREE.BufferGeometry) => {
      obj.geometry.dispose();
      obj.geometry = nextGeo;
    };

    // Anchor positions (in worldRoot local coordinates) for projected 2D DOM labels
    const labelAnchors: Record<string, { pos: THREE.Vector3; text: string; visible: boolean }> = {};
    for (const def of LABEL_DEFS) {
      labelAnchors[def.id] = {
        pos: new THREE.Vector3(),
        text: def.defaultText,
        visible: false,
      };
    }

    // Damped animation state
    let smoothBlend = propsRef.current.frameBlend;
    let geometryDirty = true;

    const rebuildDynamicGeometry = () => {
      const {
        astro: a,
        solar: sol,
        trackingSun: isSunMode,
        azimuthOrigin: azOrg,
        activeSystem: activeSys,
        levelSystemPlane: isLeveled,
        layers: lyr,
      } = propsRef.current;
      const phi = a.latitudeDeg * DEG2RAD;
      const dec = a.declinationDeg * DEG2RAD;

      const showEcl = lyr.showEcliptic || activeSys === 'ecliptic';
      const showGal = lyr.showGalactic || activeSys === 'galactic';
      const showEclArcs = activeSys === 'ecliptic';
      const showGalArcs = activeSys === 'galactic';

      // Align Earth & Equatorial group to latitude φ
      const eqRotX = (a.latitudeDeg - 90) * DEG2RAD;
      earthGroup.rotation.x = eqRotX;
      equatorialGroup.rotation.x = eqRotX;

      // Ecliptic rotates around local equatorial Y (polar axis) by LST so Vernal Equinox aligns!
      const lstRad = a.lstHours * 15 * DEG2RAD;
      eclipticGroup.rotation.y = -lstRad;
      eclipticGroup.visible = showEcl;
      eclAxisGroup.visible = showEclArcs;
      eclipticDiscMat.opacity = activeSys === 'ecliptic' ? 0.085 : 0.04;

      // Position live date-driven Sun along the Ecliptic ring at ecliptic longitude λ☉
      const sunLamRad = sol.eclipticLongitudeDeg * DEG2RAD;
      eclipticSunNode.position.set(
        SPHERE_RADIUS * Math.sin(sunLamRad) * Math.cos(obliqRad),
        SPHERE_RADIUS * Math.sin(sunLamRad) * Math.sin(obliqRad),
        SPHERE_RADIUS * Math.cos(sunLamRad)
      );
      eclipticSunNode.visible = showEcl && !isSunMode;

      // Align Galactic group via exact right-handed basis [g90 (l=90°), NGP (b=+90°), GC (l=0°)]
      galacticGroup.visible = showGal;
      if (showGal) {
        _basisX.set(a.galactic90Unit.x, a.galactic90Unit.y, a.galactic90Unit.z).normalize();
        _basisY.set(a.ngpUnit.x, a.ngpUnit.y, a.ngpUnit.z).normalize();
        _basisZ.set(a.galacticCenterUnit.x, a.galacticCenterUnit.y, a.galacticCenterUnit.z).normalize();
        _basisMat.makeBasis(_basisX, _basisY, _basisZ);
        galacticGroup.quaternion.setFromRotationMatrix(_basisMat);
        galDiscMat.opacity = activeSys === 'galactic' ? 0.085 : 0.045;
      }

      // Update key points in worldRoot local coords
      const starPos = new THREE.Vector3(a.starUnit.x, a.starUnit.y, a.starUnit.z).multiplyScalar(SPHERE_RADIUS);
      const footHPos = new THREE.Vector3(a.horizonFootUnit.x, 0, a.horizonFootUnit.z).multiplyScalar(SPHERE_RADIUS);
      const footEqPos = new THREE.Vector3(a.equatorFootUnit.x, a.equatorFootUnit.y, a.equatorFootUnit.z).multiplyScalar(SPHERE_RADIUS);
      const footEclPos = new THREE.Vector3(a.eclipticFootUnit.x, a.eclipticFootUnit.y, a.eclipticFootUnit.z).multiplyScalar(SPHERE_RADIUS);
      const footGalPos = new THREE.Vector3(a.galacticFootUnit.x, a.galacticFootUnit.y, a.galacticFootUnit.z).multiplyScalar(SPHERE_RADIUS);
      const vernalPos = new THREE.Vector3(a.vernalEquinoxUnit.x, a.vernalEquinoxUnit.y, a.vernalEquinoxUnit.z).multiplyScalar(SPHERE_RADIUS);
      const ncpPos = new THREE.Vector3(a.ncpUnit.x, a.ncpUnit.y, a.ncpUnit.z).multiplyScalar(SPHERE_RADIUS);
      const scpPos = new THREE.Vector3(a.scpUnit.x, a.scpUnit.y, a.scpUnit.z).multiplyScalar(SPHERE_RADIUS);
      const nepPos = new THREE.Vector3(a.nepUnit.x, a.nepUnit.y, a.nepUnit.z).multiplyScalar(SPHERE_RADIUS);
      const sepPos = new THREE.Vector3(a.sepUnit.x, a.sepUnit.y, a.sepUnit.z).multiplyScalar(SPHERE_RADIUS);
      const ngpPos = new THREE.Vector3(a.ngpUnit.x, a.ngpUnit.y, a.ngpUnit.z).multiplyScalar(SPHERE_RADIUS);
      const sgpPos = new THREE.Vector3(a.sgpUnit.x, a.sgpUnit.y, a.sgpUnit.z).multiplyScalar(SPHERE_RADIUS);
      const gcPos = new THREE.Vector3(a.galacticCenterUnit.x, a.galacticCenterUnit.y, a.galacticCenterUnit.z).multiplyScalar(SPHERE_RADIUS);
      const g90Pos = new THREE.Vector3(a.galactic90Unit.x, a.galactic90Unit.y, a.galactic90Unit.z).multiplyScalar(SPHERE_RADIUS);

      starGroup.position.copy(starPos);
      // Orient star halo toward origin
      starHalo.lookAt(0, 0, 0);

      // Visually differentiate above-horizon vs below-horizon & Sun vs Star states
      // In leveled deep-sky Ecliptic/Galactic mode, keep the object luminous regardless of local horizon
      const starBright = a.isAboveHorizon || (isLeveled && (activeSys === 'ecliptic' || activeSys === 'galactic'));
      if (starBright) {
        if (isSunMode) {
          starCoreMat.color.setHex(0xfef08a);
          starCoreMat.emissive.setHex(0xf59e0b);
          starCoreMat.emissiveIntensity = 1.85;
          starHaloMat.color.setHex(0xfde047);
          starHaloMat.opacity = 0.85;
          starSightMat.color.setHex(0xfef08a);
          starSightMat.opacity = 0.72;
        } else {
          starCoreMat.color.setHex(0xffffff);
          starCoreMat.emissive.setHex(0xbae6fd);
          starCoreMat.emissiveIntensity = 1.6;
          starHaloMat.color.setHex(0x7dd3fc);
          starHaloMat.opacity = 0.78;
          starSightMat.color.setHex(0xe0f2fe);
          starSightMat.opacity = 0.65;
        }
      } else {
        starCoreMat.color.setHex(isSunMode ? 0xb45309 : 0x94a3b8);
        starCoreMat.emissive.setHex(isSunMode ? 0xd97706 : 0x38bdf8);
        starCoreMat.emissiveIntensity = 0.35;
        starHaloMat.color.setHex(isSunMode ? 0xf59e0b : 0x7dd3fc);
        starHaloMat.opacity = 0.24;
        starSightMat.opacity = 0.2;
      }

      const sightAttr = starSightLine.geometry.attributes.position as THREE.BufferAttribute;
      sightAttr.setXYZ(0, 0, 0, 0);
      sightAttr.setXYZ(1, starPos.x, starPos.y, starPos.z);
      sightAttr.needsUpdate = true;

      horizonFootNode.position.copy(footHPos);
      horizonFootNode.visible = lyr.showHorizontal;

      equatorFootNode.position.copy(footEqPos);
      equatorFootNode.visible = lyr.showEquatorial;

      eclipticFootNode.position.copy(footEclPos);
      eclipticFootNode.visible = showEclArcs;

      galacticFootNode.position.copy(footGalPos);
      galacticFootNode.visible = showGalArcs;

      vernalNode.position.copy(vernalPos);
      vernalNode.visible = lyr.showEquatorial || showEcl;

      // -----------------------------------------------------------------------
      // 1. HORIZONTAL COORDINATES (Azimuth A, Altitude h, Vertical Circle)
      // -----------------------------------------------------------------------
      azArcMesh.visible = lyr.showHorizontal;
      azSectorMesh.visible = lyr.showHorizontal;
      altArcMesh.visible = lyr.showHorizontal;
      altSectorMesh.visible = lyr.showHorizontal;
      verticalCircleLine.visible = lyr.showHorizontal;

      if (lyr.showHorizontal) {
        // Vertical circle passing through Zenith (0,1,0) and Horizon Foot
        _vU.set(a.horizonFootUnit.x, 0, a.horizonFootUnit.z).normalize();
        _vV.set(0, 1, 0);
        const vertPts = buildPlaneCirclePoints(_vU, _vV, SPHERE_RADIUS, 96);
        swapGeometry(verticalCircleLine, new THREE.BufferGeometry().setFromPoints(vertPts));

        // Azimuth arc along Horizon plane (from N or S clockwise)
        // North = (0, 0, -1), East = (1, 0, 0)
        // With u = (0, 0, -1) and v = (1, 0, 0), angle θ moves N -> E -> S -> W!
        const startAzRad = azOrg === 'N' ? 0 : Math.PI;
        const sweepRad = a.activeAzimuthDeg * DEG2RAD;
        const uN = new THREE.Vector3(0, 0, -1);
        const vE = new THREE.Vector3(1, 0, 0);

        if (sweepRad > 0.015) {
          const azPts = buildPlaneCirclePoints(
            uN,
            vE,
            SPHERE_RADIUS * 0.995,
            Math.max(16, Math.round((sweepRad / (Math.PI * 2)) * 96)),
            startAzRad,
            sweepRad
          );
          swapGeometry(azArcMesh, buildArcTubeGeometry(azPts, 0.036, 8));
          updateSectorGeometry(azSectorGeo, uN, vE, SPHERE_RADIUS * 0.99, startAzRad, sweepRad, 48, new THREE.Vector3(0, 0.014, 0));
          azArcMesh.visible = true;
          azSectorMesh.visible = true;
        } else {
          azArcMesh.visible = false;
          azSectorMesh.visible = false;
        }

        // Altitude arc from Horizon Foot to Star
        const altRad = a.altitudeDeg * DEG2RAD;
        if (Math.abs(altRad) > 0.015) {
          const altPts = buildPlaneCirclePoints(_vU, _vV, SPHERE_RADIUS * 1.004, 32, 0, altRad);
          swapGeometry(altArcMesh, buildArcTubeGeometry(altPts, 0.038, 8));
          updateSectorGeometry(altSectorGeo, _vU, _vV, SPHERE_RADIUS * 0.995, 0, altRad, 28);
          altArcMesh.visible = true;
          altSectorMesh.visible = true;
        } else {
          altArcMesh.visible = false;
          altSectorMesh.visible = false;
        }
      }

      // -----------------------------------------------------------------------
      // 2. EQUATORIAL COORDINATES (Declination δ, Hour Angle H, RA α, Hour Circle)
      // -----------------------------------------------------------------------
      decArcMesh.visible = lyr.showEquatorial;
      decSectorMesh.visible = lyr.showEquatorial;
      haArcMesh.visible = lyr.showEquatorial;
      raArcMesh.visible = lyr.showEquatorial;
      hourCircleLine.visible = lyr.showEquatorial;

      if (lyr.showEquatorial) {
        const eP = new THREE.Vector3(a.ncpUnit.x, a.ncpUnit.y, a.ncpUnit.z).normalize();
        const eS = new THREE.Vector3(a.upperMeridianEqUnit.x, a.upperMeridianEqUnit.y, a.upperMeridianEqUnit.z).normalize();
        const eW = new THREE.Vector3(-1, 0, 0);
        const eFoot = new THREE.Vector3(a.equatorFootUnit.x, a.equatorFootUnit.y, a.equatorFootUnit.z).normalize();

        // Full Hour Circle (through NCP, Star, SCP)
        const hcPts = buildPlaneCirclePoints(eFoot, eP, SPHERE_RADIUS, 96);
        swapGeometry(hourCircleLine, new THREE.BufferGeometry().setFromPoints(hcPts));

        // Declination arc (from Celestial Equator foot Q toward Star along Hour Circle)
        if (Math.abs(dec) > 0.015) {
          const decPts = buildPlaneCirclePoints(eFoot, eP, SPHERE_RADIUS * 1.006, 32, 0, dec);
          swapGeometry(decArcMesh, buildArcTubeGeometry(decPts, 0.036, 8));
          updateSectorGeometry(decSectorGeo, eFoot, eP, SPHERE_RADIUS * 0.995, 0, dec, 28);
          decArcMesh.visible = true;
          decSectorMesh.visible = true;
        } else {
          decArcMesh.visible = false;
          decSectorMesh.visible = false;
        }

        // Hour Angle arc H (from Upper Meridian intersection eS westward toward eW)
        const haRad = a.hourAngleDeg * DEG2RAD;
        if (haRad > 0.02 && haRad < Math.PI * 2 - 0.02) {
          const haPts = buildPlaneCirclePoints(
            eS,
            eW,
            SPHERE_RADIUS * 1.01,
            Math.max(16, Math.round((haRad / (Math.PI * 2)) * 96)),
            0,
            haRad
          );
          swapGeometry(haArcMesh, buildArcTubeGeometry(haPts, 0.034, 8));
          haArcMesh.visible = true;
        } else {
          haArcMesh.visible = false;
        }

        // Right Ascension arc α (from Vernal Equinox Υ eastward = opposite to westward H)
        const raRad = a.rightAscensionDeg * DEG2RAD;
        if (raRad > 0.02 && raRad < Math.PI * 2 - 0.02) {
          const raStart = lstRad; // Vernal equinox angle in (eS, eW) frame
          const raPts = buildPlaneCirclePoints(
            eS,
            eW,
            SPHERE_RADIUS * 0.975,
            Math.max(16, Math.round((raRad / (Math.PI * 2)) * 84)),
            raStart,
            -raRad
          );
          swapGeometry(raArcMesh, buildArcTubeGeometry(raPts, 0.026, 8));
          raArcMesh.visible = true;
        } else {
          raArcMesh.visible = false;
        }
      }

      // -----------------------------------------------------------------------
      // 2B. ECLIPTIC COORDINATES (λ, β, Ecliptic Meridian, ε=23.44° Obliquity Proof)
      // -----------------------------------------------------------------------
      eclLonArcMesh.visible = false;
      eclLatArcMesh.visible = false;
      eclLatSectorMesh.visible = false;
      eclMeridianLine.visible = false;
      obliqArcMesh.visible = false;
      obliqSectorMesh.visible = false;

      if (showEclArcs) {
        const e0 = new THREE.Vector3(a.vernalEquinoxUnit.x, a.vernalEquinoxUnit.y, a.vernalEquinoxUnit.z).normalize();
        const e90 = new THREE.Vector3(a.ecliptic90Unit.x, a.ecliptic90Unit.y, a.ecliptic90Unit.z).normalize();
        const eNep = new THREE.Vector3(a.nepUnit.x, a.nepUnit.y, a.nepUnit.z).normalize();
        const eFootEcl = new THREE.Vector3(a.eclipticFootUnit.x, a.eclipticFootUnit.y, a.eclipticFootUnit.z).normalize();

        // Full Ecliptic Meridian passing through NEP, Star, SEP
        const eclMerPts = buildPlaneCirclePoints(eFootEcl, eNep, SPHERE_RADIUS, 96);
        swapGeometry(eclMeridianLine, new THREE.BufferGeometry().setFromPoints(eclMerPts));
        eclMeridianLine.visible = true;

        // Ecliptic Longitude λ arc (from Υ eastward toward Summer Solstice λ=90°)
        const lamRad = a.eclipticLonDeg * DEG2RAD;
        if (lamRad > 0.02 && lamRad < Math.PI * 2 - 0.02) {
          const lamPts = buildPlaneCirclePoints(
            e0,
            e90,
            SPHERE_RADIUS * 1.008,
            Math.max(16, Math.round((lamRad / (Math.PI * 2)) * 96)),
            0,
            lamRad
          );
          swapGeometry(eclLonArcMesh, buildArcTubeGeometry(lamPts, 0.036, 8));
          eclLonArcMesh.visible = true;
        }

        // Ecliptic Latitude β arc & sector (from eclipticFoot toward NEP)
        const betaRad = a.eclipticLatDeg * DEG2RAD;
        if (Math.abs(betaRad) > 0.015) {
          const betaPts = buildPlaneCirclePoints(eFootEcl, eNep, SPHERE_RADIUS * 1.01, 32, 0, betaRad);
          swapGeometry(eclLatArcMesh, buildArcTubeGeometry(betaPts, 0.038, 8));
          updateSectorGeometry(eclLatSectorGeo, eFootEcl, eNep, SPHERE_RADIUS * 0.995, 0, betaRad, 28);
          eclLatArcMesh.visible = true;
          eclLatSectorMesh.visible = true;
        }

        // Obliquity proof wedge ε = 23.44° between NCP and NEP
        const ncpU = new THREE.Vector3(a.ncpUnit.x, a.ncpUnit.y, a.ncpUnit.z).normalize();
        const obliqPerp = eNep.clone().addScaledVector(ncpU, -ncpU.dot(eNep)).normalize();
        const obliqProofR = SPHERE_RADIUS * 0.56;
        updateSectorGeometry(obliqSectorGeo, ncpU, obliqPerp, obliqProofR, 0, obliqRad, 20);
        const obliqPts = buildPlaneCirclePoints(ncpU, obliqPerp, obliqProofR, 20, 0, obliqRad);
        swapGeometry(obliqArcMesh, buildArcTubeGeometry(obliqPts, 0.024, 8));
        obliqSectorMesh.visible = true;
        obliqArcMesh.visible = true;
      }

      // -----------------------------------------------------------------------
      // 2C. GALACTIC COORDINATES (l, b, Galactic Meridian, i_G=62.87° Tilt Proof)
      // -----------------------------------------------------------------------
      galLonArcMesh.visible = false;
      galLatArcMesh.visible = false;
      galLatSectorMesh.visible = false;
      galMeridianLine.visible = false;
      galInclArcMesh.visible = false;
      galInclSectorMesh.visible = false;

      if (showGalArcs) {
        const g0 = new THREE.Vector3(a.galacticCenterUnit.x, a.galacticCenterUnit.y, a.galacticCenterUnit.z).normalize();
        const g90 = new THREE.Vector3(a.galactic90Unit.x, a.galactic90Unit.y, a.galactic90Unit.z).normalize();
        const gNgp = new THREE.Vector3(a.ngpUnit.x, a.ngpUnit.y, a.ngpUnit.z).normalize();
        const gFoot = new THREE.Vector3(a.galacticFootUnit.x, a.galacticFootUnit.y, a.galacticFootUnit.z).normalize();

        // Full Galactic Meridian passing through NGP, Star, SGP
        const galMerPts = buildPlaneCirclePoints(gFoot, gNgp, SPHERE_RADIUS, 96);
        swapGeometry(galMeridianLine, new THREE.BufferGeometry().setFromPoints(galMerPts));
        galMeridianLine.visible = true;

        // Galactic Longitude l arc (from Galactic Center Sgr A* toward Cygnus l=90°)
        const lRad = a.galacticLonDeg * DEG2RAD;
        if (lRad > 0.02 && lRad < Math.PI * 2 - 0.02) {
          const lPts = buildPlaneCirclePoints(
            g0,
            g90,
            SPHERE_RADIUS * 1.008,
            Math.max(16, Math.round((lRad / (Math.PI * 2)) * 96)),
            0,
            lRad
          );
          swapGeometry(galLonArcMesh, buildArcTubeGeometry(lPts, 0.036, 8));
          galLonArcMesh.visible = true;
        }

        // Galactic Latitude b arc & sector (from galacticFoot toward NGP)
        const bRad = a.galacticLatDeg * DEG2RAD;
        if (Math.abs(bRad) > 0.015) {
          const bPts = buildPlaneCirclePoints(gFoot, gNgp, SPHERE_RADIUS * 1.01, 32, 0, bRad);
          swapGeometry(galLatArcMesh, buildArcTubeGeometry(bPts, 0.038, 8));
          updateSectorGeometry(galLatSectorGeo, gFoot, gNgp, SPHERE_RADIUS * 0.995, 0, bRad, 28);
          galLatArcMesh.visible = true;
          galLatSectorMesh.visible = true;
        }

        // Galactic Plane Inclination proof wedge i_G = 62.87° between NCP and NGP
        const ncpU = new THREE.Vector3(a.ncpUnit.x, a.ncpUnit.y, a.ncpUnit.z).normalize();
        const galPerp = gNgp.clone().addScaledVector(ncpU, -ncpU.dot(gNgp)).normalize();
        const galInclRad = GALACTIC_INCLINATION_DEG * DEG2RAD;
        const galProofR = SPHERE_RADIUS * 0.48;
        updateSectorGeometry(galInclSectorGeo, ncpU, galPerp, galProofR, 0, galInclRad, 24);
        const galInclPts = buildPlaneCirclePoints(ncpU, galPerp, galProofR, 24, 0, galInclRad);
        swapGeometry(galInclArcMesh, buildArcTubeGeometry(galInclPts, 0.024, 8));
        galInclSectorMesh.visible = true;
        galInclArcMesh.visible = true;
      }

      // -----------------------------------------------------------------------
      // 3. ANGLE PROOFS ON MERIDIAN PLANE (φ = h_NCP, 90°-φ, and ∠GE-Zenith = φ)
      // -----------------------------------------------------------------------
      const showProofs = lyr.showAngleProofs && Math.abs(a.latitudeDeg) > 1.5;
      phiPoleSectorMesh.visible = showProofs;
      phiPoleArcMesh.visible = showProofs;
      phiEqSectorMesh.visible = showProofs && Math.abs(a.latitudeDeg) < 88.5;
      phiEqArcMesh.visible = showProofs && Math.abs(a.latitudeDeg) < 88.5;
      phiZenithSectorMesh.visible = showProofs && Math.abs(a.latitudeDeg) < 88.5;
      phiZenithArcMesh.visible = showProofs && Math.abs(a.latitudeDeg) < 88.5;

      if (showProofs) {
        const proofR = SPHERE_RADIUS * 0.56;
        const absPhi = Math.abs(phi);
        const isNorth = a.latitudeDeg >= 0;

        // Pole altitude proof: angle between North (or South) horizon and visible Celestial Pole = |φ|
        const horizPoleDir = new THREE.Vector3(0, 0, isNorth ? -1 : 1);
        const upDir = new THREE.Vector3(0, 1, 0);
        updateSectorGeometry(phiPoleSectorGeo, horizPoleDir, upDir, proofR, 0, absPhi, 24);
        const phiPolePts = buildPlaneCirclePoints(horizPoleDir, upDir, proofR, 24, 0, absPhi);
        swapGeometry(phiPoleArcMesh, buildArcTubeGeometry(phiPolePts, 0.026, 8));

        // Celestial Equator inclination proof: angle between South (or North) horizon and Celestial Equator = 90° - |φ|
        if (Math.abs(a.latitudeDeg) < 88.5) {
          const eqTilt = Math.PI / 2 - absPhi;
          const horizEqDir = new THREE.Vector3(0, 0, isNorth ? 1 : -1);
          updateSectorGeometry(phiEqSectorGeo, horizEqDir, upDir, proofR * 0.88, 0, eqTilt, 24);
          const phiEqPts = buildPlaneCirclePoints(horizEqDir, upDir, proofR * 0.88, 24, 0, eqTilt);
          swapGeometry(phiEqArcMesh, buildArcTubeGeometry(phiEqPts, 0.024, 8));

          // Angle between Celestial Equator (upper meridian) and Zenith = |φ|
          const eqUpperDir = new THREE.Vector3(0, Math.cos(absPhi), isNorth ? Math.sin(absPhi) : -Math.sin(absPhi));
          const zenithPerp = new THREE.Vector3(0, Math.sin(absPhi), isNorth ? -Math.cos(absPhi) : Math.cos(absPhi));
          const zProofR = SPHERE_RADIUS * 0.68;
          updateSectorGeometry(phiZenithSectorGeo, eqUpperDir, zenithPerp, zProofR, 0, absPhi, 24);
          const phiZenPts = buildPlaneCirclePoints(eqUpperDir, zenithPerp, zProofR, 24, 0, absPhi);
          swapGeometry(phiZenithArcMesh, buildArcTubeGeometry(phiZenPts, 0.022, 8));
        }
      }

      // Earth-surface geographic latitude proof arc (unit radius, scaled by earthR in updateMorphTransform)
      const absPhiEarth = Math.abs(phi);
      if (absPhiEarth > 0.03) {
        const isNorthEarth = a.latitudeDeg >= 0;
        const eqDirEarth = new THREE.Vector3(
          0,
          Math.cos(absPhiEarth),
          isNorthEarth ? Math.sin(absPhiEarth) : -Math.sin(absPhiEarth)
        );
        const zPerpEarth = new THREE.Vector3(
          0,
          Math.sin(absPhiEarth),
          isNorthEarth ? -Math.cos(absPhiEarth) : Math.cos(absPhiEarth)
        );
        updateSectorGeometry(earthLatSectorGeo, eqDirEarth, zPerpEarth, 1.07, 0, absPhiEarth, 20);
        const earthArcPts = buildPlaneCirclePoints(eqDirEarth, zPerpEarth, 1.08, 20, 0, absPhiEarth);
        swapGeometry(earthLatArcMesh, buildArcTubeGeometry(earthArcPts, 0.028, 8));
        const eqRayAttr = earthEqRayLine.geometry.attributes.position as THREE.BufferAttribute;
        eqRayAttr.setXYZ(0, 0, 0, 0);
        eqRayAttr.setXYZ(1, eqDirEarth.x * 1.12, eqDirEarth.y * 1.12, eqDirEarth.z * 1.12);
        eqRayAttr.needsUpdate = true;
      }

      // -----------------------------------------------------------------------
      // 4. PZX ASTRONOMICAL SPHERICAL TRIANGLE
      // -----------------------------------------------------------------------
      pzxPZMesh.visible = lyr.showPzxTriangle;
      pzxPXMesh.visible = lyr.showPzxTriangle;
      pzxZXMesh.visible = lyr.showPzxTriangle;

      if (lyr.showPzxTriangle) {
        const poleUnit = a.latitudeDeg >= 0
          ? new THREE.Vector3(a.ncpUnit.x, a.ncpUnit.y, a.ncpUnit.z)
          : new THREE.Vector3(a.scpUnit.x, a.scpUnit.y, a.scpUnit.z);
        const zUnit = new THREE.Vector3(0, 1, 0);
        const xUnit = new THREE.Vector3(a.starUnit.x, a.starUnit.y, a.starUnit.z);
        const pzxR = SPHERE_RADIUS * 1.015;

        swapGeometry(pzxPZMesh, buildArcTubeGeometry(buildGreatCircleArcPoints(poleUnit, zUnit, pzxR, 36), 0.042, 8));
        swapGeometry(pzxPXMesh, buildArcTubeGeometry(buildGreatCircleArcPoints(poleUnit, xUnit, pzxR, 36), 0.042, 8));
        swapGeometry(pzxZXMesh, buildArcTubeGeometry(buildGreatCircleArcPoints(zUnit, xUnit, pzxR, 36), 0.042, 8));
      }

      // -----------------------------------------------------------------------
      // 5. DIURNAL MOTION PATH (split into Above-Horizon and Below-Horizon segments)
      // -----------------------------------------------------------------------
      diurnalAboveLine.visible = lyr.showDiurnalPath;
      diurnalBelowLine.visible = lyr.showDiurnalPath;

      if (lyr.showDiurnalPath) {
        const eP = new THREE.Vector3(a.ncpUnit.x, a.ncpUnit.y, a.ncpUnit.z).normalize();
        const eS = new THREE.Vector3(a.upperMeridianEqUnit.x, a.upperMeridianEqUnit.y, a.upperMeridianEqUnit.z).normalize();
        const eW = new THREE.Vector3(-1, 0, 0);

        const circleR = SPHERE_RADIUS * Math.cos(dec);
        const center = eP.clone().multiplyScalar(SPHERE_RADIUS * Math.sin(dec));
        const segs = 144;
        const aboveCoords: number[] = [];
        const belowCoords: number[] = [];

        let prev: THREE.Vector3 | null = null;
        for (let i = 0; i <= segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          const pt = new THREE.Vector3()
            .copy(center)
            .addScaledVector(eS, Math.cos(ang) * circleR)
            .addScaledVector(eW, Math.sin(ang) * circleR);
          if (prev) {
            const midY = (prev.y + pt.y) * 0.5;
            const target = midY >= 0 ? aboveCoords : belowCoords;
            target.push(prev.x, prev.y, prev.z, pt.x, pt.y, pt.z);
          }
          prev = pt;
        }

        const aboveGeo = new THREE.BufferGeometry();
        aboveGeo.setAttribute('position', new THREE.Float32BufferAttribute(aboveCoords, 3));
        swapGeometry(diurnalAboveLine, aboveGeo);

        const belowGeo = new THREE.BufferGeometry();
        belowGeo.setAttribute('position', new THREE.Float32BufferAttribute(belowCoords, 3));
        swapGeometry(diurnalBelowLine, belowGeo);
      }

      // -----------------------------------------------------------------------
      // 6. UPDATE 3D -> 2D LABEL ANCHORS
      // -----------------------------------------------------------------------
      const showLbl = lyr.showLabels;
      const hideLocalHorizonLabels =
        isLeveled && (activeSys === 'ecliptic' || activeSys === 'galactic');

      labelAnchors.zenith.pos.set(0, SPHERE_RADIUS + 0.38, 0);
      labelAnchors.zenith.visible = showLbl && !hideLocalHorizonLabels;

      labelAnchors.nadir.pos.set(0, -SPHERE_RADIUS - 0.35, 0);
      labelAnchors.nadir.visible = showLbl && !hideLocalHorizonLabels;

      labelAnchors.ncp.pos.copy(ncpPos).multiplyScalar(1.1);
      labelAnchors.ncp.text =
        !hideLocalHorizonLabels && a.latitudeDeg >= 0
          ? `NCP (h=${formatDeg(a.latitudeDeg, 0)})`
          : 'NCP';
      labelAnchors.ncp.visible = showLbl;

      labelAnchors.scp.pos.copy(scpPos).multiplyScalar(1.1);
      labelAnchors.scp.text =
        !hideLocalHorizonLabels && a.latitudeDeg < 0
          ? `SCP (h=${formatDeg(-a.latitudeDeg, 0)})`
          : 'SCP';
      labelAnchors.scp.visible = showLbl;

      labelAnchors.north.pos.set(0, 0.25, -SPHERE_RADIUS - 0.28);
      labelAnchors.north.visible = showLbl && !hideLocalHorizonLabels;
      labelAnchors.south.pos.set(0, 0.25, SPHERE_RADIUS + 0.28);
      labelAnchors.south.visible = showLbl && !hideLocalHorizonLabels;
      labelAnchors.east.pos.set(SPHERE_RADIUS + 0.28, 0.25, 0);
      labelAnchors.east.visible = showLbl && !hideLocalHorizonLabels;
      labelAnchors.west.pos.set(-SPHERE_RADIUS - 0.28, 0.25, 0);
      labelAnchors.west.visible = showLbl && !hideLocalHorizonLabels;

      labelAnchors.star.pos.copy(starPos).multiplyScalar(1.09);
      labelAnchors.star.text = isSunMode
        ? a.isAboveHorizon || hideLocalHorizonLabels
          ? `☉ Güneş (${sol.dateLabel})`
          : `☉ Güneş (${sol.dateLabel} · Gece)`
        : a.isAboveHorizon || hideLocalHorizonLabels
        ? 'Yıldız (X)'
        : 'Yıldız (X · Ufuk Altı)';
      labelAnchors.star.visible = showLbl;

      // Equator label at East-South mid-arc
      const eqLabelVec = new THREE.Vector3(a.upperMeridianEqUnit.x, a.upperMeridianEqUnit.y, a.upperMeridianEqUnit.z)
        .multiplyScalar(0.75)
        .add(new THREE.Vector3(0.66, 0, 0))
        .normalize()
        .multiplyScalar(SPHERE_RADIUS + 0.32);
      labelAnchors.equator.pos.copy(eqLabelVec);
      labelAnchors.equator.visible = showLbl && (lyr.showEquatorial || !hideLocalHorizonLabels);

      labelAnchors.vernal.pos.copy(vernalPos).multiplyScalar(1.09);
      labelAnchors.vernal.text = showEclArcs ? 'Υ (λ=0° · 21 Mart)' : 'Υ (21 Mart)';
      labelAnchors.vernal.visible = showLbl && (lyr.showEquatorial || showEcl);

      // Summer/Winter Solstices, Autumnal Equinox, Date-Driven Sun & Ecliptic (NEP/SEP/λ/β/ε) labels
      if (showEcl) {
        equatorialGroup.updateMatrix();
        eclipticGroup.updateMatrix();
        const sPos = summerSolsticeNode.position
          .clone()
          .applyMatrix4(eclipticGroup.matrix)
          .applyMatrix4(equatorialGroup.matrix)
          .multiplyScalar(1.1);
        const wPos = winterSolsticeNode.position
          .clone()
          .applyMatrix4(eclipticGroup.matrix)
          .applyMatrix4(equatorialGroup.matrix)
          .multiplyScalar(1.1);
        const aPos = autumnEquinoxNode.position
          .clone()
          .applyMatrix4(eclipticGroup.matrix)
          .applyMatrix4(equatorialGroup.matrix)
          .multiplyScalar(1.1);
        const sunPos = eclipticSunNode.position
          .clone()
          .applyMatrix4(eclipticGroup.matrix)
          .applyMatrix4(equatorialGroup.matrix)
          .multiplyScalar(1.12);

        labelAnchors.solsticeSummer.pos.copy(sPos);
        labelAnchors.solsticeSummer.visible = showLbl;
        labelAnchors.solsticeWinter.pos.copy(wPos);
        labelAnchors.solsticeWinter.visible = showLbl;
        labelAnchors.equinoxAutumn.pos.copy(aPos);
        labelAnchors.equinoxAutumn.visible = showLbl;
        labelAnchors.eclipticSun.pos.copy(sunPos);
        labelAnchors.eclipticSun.text = `☉ Güneş (${sol.dateLabel})`;
        labelAnchors.eclipticSun.visible = showLbl && !isSunMode;

        // NEP / SEP & Ecliptic coordinate arc labels
        labelAnchors.nep.pos.copy(nepPos).multiplyScalar(1.1);
        labelAnchors.nep.text = 'NEP (β=+90°)';
        labelAnchors.nep.visible = showLbl && showEclArcs;

        labelAnchors.sep.pos.copy(sepPos).multiplyScalar(1.1);
        labelAnchors.sep.text = 'SEP (β=−90°)';
        labelAnchors.sep.visible = showLbl && showEclArcs;

        const midLamRad = (a.eclipticLonDeg * DEG2RAD) / 2;
        labelAnchors.eclLon.pos
          .set(a.vernalEquinoxUnit.x, a.vernalEquinoxUnit.y, a.vernalEquinoxUnit.z)
          .multiplyScalar(Math.cos(midLamRad))
          .addScaledVector(
            new THREE.Vector3(a.ecliptic90Unit.x, a.ecliptic90Unit.y, a.ecliptic90Unit.z),
            Math.sin(midLamRad)
          )
          .multiplyScalar(SPHERE_RADIUS * 0.84);
        labelAnchors.eclLon.text = `λ = ${a.eclipticLonDeg.toFixed(0)}°`;
        labelAnchors.eclLon.visible = showLbl && showEclArcs && a.eclipticLonDeg > 10 && a.eclipticLonDeg < 350;

        const midBetaRad = (a.eclipticLatDeg * DEG2RAD) / 2;
        labelAnchors.eclLat.pos
          .set(a.eclipticFootUnit.x, a.eclipticFootUnit.y, a.eclipticFootUnit.z)
          .multiplyScalar(Math.cos(midBetaRad))
          .addScaledVector(new THREE.Vector3(a.nepUnit.x, a.nepUnit.y, a.nepUnit.z), Math.sin(midBetaRad))
          .multiplyScalar(SPHERE_RADIUS * 1.08);
        labelAnchors.eclLat.text = `β = ${formatDeg(a.eclipticLatDeg, 0, true)}`;
        labelAnchors.eclLat.visible = showLbl && showEclArcs && Math.abs(a.eclipticLatDeg) > 6;

        const midObliq = ncpPos.clone().add(nepPos).normalize().multiplyScalar(SPHERE_RADIUS * 0.56);
        labelAnchors.obliqProof.pos.copy(midObliq);
        labelAnchors.obliqProof.text = 'ε = 23.4°';
        labelAnchors.obliqProof.visible = showLbl && showEclArcs;
      } else {
        labelAnchors.solsticeSummer.visible = false;
        labelAnchors.solsticeWinter.visible = false;
        labelAnchors.equinoxAutumn.visible = false;
        labelAnchors.eclipticSun.visible = false;
        labelAnchors.nep.visible = false;
        labelAnchors.sep.visible = false;
        labelAnchors.eclLon.visible = false;
        labelAnchors.eclLat.visible = false;
        labelAnchors.obliqProof.visible = false;
      }

      // Galactic (NGP/SGP, GC Sgr A*, l=90°, l=180°, l, b, i_G=62.9°) labels
      if (showGal) {
        labelAnchors.ngp.pos.copy(ngpPos).multiplyScalar(1.1);
        labelAnchors.ngp.text = 'NGP (b=+90°)';
        labelAnchors.ngp.visible = showLbl;

        labelAnchors.sgp.pos.copy(sgpPos).multiplyScalar(1.1);
        labelAnchors.sgp.text = 'SGP (b=−90°)';
        labelAnchors.sgp.visible = showLbl && showGalArcs;

        labelAnchors.galCenter.pos.copy(gcPos).multiplyScalar(1.11);
        labelAnchors.galCenter.text = 'GC · Sgr A* (l=0°)';
        labelAnchors.galCenter.visible = showLbl;

        labelAnchors.gal90.pos.copy(g90Pos).multiplyScalar(1.1);
        labelAnchors.gal90.text = 'l=90° (Kuğu)';
        labelAnchors.gal90.visible = showLbl && showGalArcs;

        labelAnchors.galAnti.pos.copy(gcPos).multiplyScalar(-1.1);
        labelAnchors.galAnti.text = 'l=180°';
        labelAnchors.galAnti.visible = showLbl && showGalArcs;

        const midGalLRad = (a.galacticLonDeg * DEG2RAD) / 2;
        labelAnchors.galLon.pos
          .set(a.galacticCenterUnit.x, a.galacticCenterUnit.y, a.galacticCenterUnit.z)
          .multiplyScalar(Math.cos(midGalLRad))
          .addScaledVector(
            new THREE.Vector3(a.galactic90Unit.x, a.galactic90Unit.y, a.galactic90Unit.z),
            Math.sin(midGalLRad)
          )
          .multiplyScalar(SPHERE_RADIUS * 0.84);
        labelAnchors.galLon.text = `l = ${a.galacticLonDeg.toFixed(0)}°`;
        labelAnchors.galLon.visible = showLbl && showGalArcs && a.galacticLonDeg > 10 && a.galacticLonDeg < 350;

        const midGalBRad = (a.galacticLatDeg * DEG2RAD) / 2;
        labelAnchors.galLat.pos
          .set(a.galacticFootUnit.x, a.galacticFootUnit.y, a.galacticFootUnit.z)
          .multiplyScalar(Math.cos(midGalBRad))
          .addScaledVector(new THREE.Vector3(a.ngpUnit.x, a.ngpUnit.y, a.ngpUnit.z), Math.sin(midGalBRad))
          .multiplyScalar(SPHERE_RADIUS * 1.08);
        labelAnchors.galLat.text = `b = ${formatDeg(a.galacticLatDeg, 0, true)}`;
        labelAnchors.galLat.visible = showLbl && showGalArcs && Math.abs(a.galacticLatDeg) > 6;

        const midGalIncl = ncpPos.clone().add(ngpPos).normalize().multiplyScalar(SPHERE_RADIUS * 0.5);
        labelAnchors.galInclProof.pos.copy(midGalIncl);
        labelAnchors.galInclProof.text = 'i_G = 62.9°';
        labelAnchors.galInclProof.visible = showLbl && showGalArcs;
      } else {
        labelAnchors.ngp.visible = false;
        labelAnchors.sgp.visible = false;
        labelAnchors.galCenter.visible = false;
        labelAnchors.gal90.visible = false;
        labelAnchors.galAnti.visible = false;
        labelAnchors.galLon.visible = false;
        labelAnchors.galLat.visible = false;
        labelAnchors.galInclProof.visible = false;
      }

      // Azimuth midpoint label
      const startAzRad = azOrg === 'N' ? 0 : Math.PI;
      const midAzRad = startAzRad + (a.activeAzimuthDeg * DEG2RAD) / 2;
      labelAnchors.azimuth.pos.set(
        Math.sin(midAzRad) * SPHERE_RADIUS * 0.72,
        0.18,
        -Math.cos(midAzRad) * SPHERE_RADIUS * 0.72
      );
      labelAnchors.azimuth.text = `A = ${formatDeg(a.activeAzimuthDeg, 0)}`;
      labelAnchors.azimuth.visible = showLbl && lyr.showHorizontal && a.activeAzimuthDeg > 8;

      // Altitude midpoint label
      const midAltRad = (a.altitudeDeg * DEG2RAD) / 2;
      labelAnchors.altitude.pos.set(
        a.horizonFootUnit.x * Math.cos(midAltRad) * SPHERE_RADIUS * 1.07,
        Math.sin(midAltRad) * SPHERE_RADIUS * 1.07,
        a.horizonFootUnit.z * Math.cos(midAltRad) * SPHERE_RADIUS * 1.07
      );
      labelAnchors.altitude.text = `h = ${formatDeg(a.altitudeDeg, 0, true)}`;
      labelAnchors.altitude.visible = showLbl && lyr.showHorizontal && Math.abs(a.altitudeDeg) > 6;

      // Declination midpoint label
      const midDecRad = dec / 2;
      const eP = new THREE.Vector3(a.ncpUnit.x, a.ncpUnit.y, a.ncpUnit.z).normalize();
      const eF = new THREE.Vector3(a.equatorFootUnit.x, a.equatorFootUnit.y, a.equatorFootUnit.z).normalize();
      labelAnchors.declination.pos
        .copy(eF)
        .multiplyScalar(Math.cos(midDecRad))
        .addScaledVector(eP, Math.sin(midDecRad))
        .multiplyScalar(SPHERE_RADIUS * 1.08);
      labelAnchors.declination.text = `δ = ${formatDeg(a.declinationDeg, 0, true)}`;
      labelAnchors.declination.visible = showLbl && lyr.showEquatorial && Math.abs(a.declinationDeg) > 6;

      // Hour Angle midpoint label
      const midHaRad = (a.hourAngleDeg * DEG2RAD) / 2;
      const eS = new THREE.Vector3(a.upperMeridianEqUnit.x, a.upperMeridianEqUnit.y, a.upperMeridianEqUnit.z).normalize();
      labelAnchors.hourAngle.pos
        .copy(eS)
        .multiplyScalar(Math.cos(midHaRad))
        .addScaledVector(new THREE.Vector3(-1, 0, 0), Math.sin(midHaRad))
        .multiplyScalar(SPHERE_RADIUS * 0.85);
      labelAnchors.hourAngle.text = `H = ${a.hourAngleHours.toFixed(1)}s`;
      labelAnchors.hourAngle.visible = showLbl && lyr.showEquatorial && a.hourAngleDeg > 12 && a.hourAngleDeg < 348;

      // Right Ascension midpoint label (α, violet)
      const midRaAng = lstRad - (a.rightAscensionDeg * DEG2RAD) / 2;
      labelAnchors.rightAscension.pos
        .copy(eS)
        .multiplyScalar(Math.cos(midRaAng))
        .addScaledVector(new THREE.Vector3(-1, 0, 0), Math.sin(midRaAng))
        .multiplyScalar(SPHERE_RADIUS * 0.91);
      labelAnchors.rightAscension.text = `α = ${a.rightAscensionHours.toFixed(1)}s`;
      labelAnchors.rightAscension.visible =
        showLbl && lyr.showEquatorial && a.rightAscensionDeg > 16 && a.rightAscensionDeg < 344;

      // PZX Spherical Triangle side-length labels (exact in both hemispheres)
      if (lyr.showPzxTriangle) {
        const pUnit =
          a.latitudeDeg >= 0
            ? new THREE.Vector3(a.ncpUnit.x, a.ncpUnit.y, a.ncpUnit.z)
            : new THREE.Vector3(a.scpUnit.x, a.scpUnit.y, a.scpUnit.z);
        const zUnit = new THREE.Vector3(0, 1, 0);
        const xUnit = new THREE.Vector3(a.starUnit.x, a.starUnit.y, a.starUnit.z);

        const midPZ = pUnit.clone().add(zUnit);
        if (midPZ.lengthSq() > 1e-4) {
          midPZ.normalize().multiplyScalar(SPHERE_RADIUS * 1.07);
          labelAnchors.pzxPZ.pos.copy(midPZ);
          labelAnchors.pzxPZ.text = `90°−|φ| = ${(90 - Math.abs(a.latitudeDeg)).toFixed(0)}°`;
          labelAnchors.pzxPZ.visible = showLbl && Math.abs(a.latitudeDeg) < 82;
        } else {
          labelAnchors.pzxPZ.visible = false;
        }

        const midPX = pUnit.clone().add(xUnit);
        const polarDist = a.latitudeDeg >= 0 ? 90 - a.declinationDeg : 90 + a.declinationDeg;
        if (midPX.lengthSq() > 1e-4) {
          midPX.normalize().multiplyScalar(SPHERE_RADIUS * 1.07);
          labelAnchors.pzxPX.pos.copy(midPX);
          labelAnchors.pzxPX.text = `${a.latitudeDeg >= 0 ? '90°−δ' : '90°+δ'} = ${polarDist.toFixed(0)}°`;
          labelAnchors.pzxPX.visible = showLbl && polarDist > 10 && polarDist < 170;
        } else {
          labelAnchors.pzxPX.visible = false;
        }

        const midZX = zUnit.clone().add(xUnit);
        const zenithDist = 90 - a.altitudeDeg;
        if (midZX.lengthSq() > 1e-4) {
          midZX.normalize().multiplyScalar(SPHERE_RADIUS * 1.07);
          labelAnchors.pzxZX.pos.copy(midZX);
          labelAnchors.pzxZX.text = `z = ${zenithDist.toFixed(0)}°`;
          labelAnchors.pzxZX.visible = showLbl && zenithDist > 10 && zenithDist < 170;
        } else {
          labelAnchors.pzxZX.visible = false;
        }
      } else {
        labelAnchors.pzxPZ.visible = false;
        labelAnchors.pzxPX.visible = false;
        labelAnchors.pzxZX.visible = false;
      }

      // Angle proof labels (φ and 90°-φ)
      const isNorth = a.latitudeDeg >= 0;
      const absPhi = Math.abs(phi);
      labelAnchors.phiPole.pos.set(
        0,
        Math.sin(absPhi / 2) * SPHERE_RADIUS * 0.43,
        (isNorth ? -1 : 1) * Math.cos(absPhi / 2) * SPHERE_RADIUS * 0.43
      );
      labelAnchors.phiPole.text = `φ = ${Math.abs(a.latitudeDeg).toFixed(0)}°`;
      labelAnchors.phiPole.visible = showLbl && showProofs && Math.abs(a.latitudeDeg) > 8;

      const eqTilt = Math.PI / 2 - absPhi;
      labelAnchors.phiEq.pos.set(
        0,
        Math.sin(eqTilt / 2) * SPHERE_RADIUS * 0.36,
        (isNorth ? 1 : -1) * Math.cos(eqTilt / 2) * SPHERE_RADIUS * 0.36
      );
      labelAnchors.phiEq.text = `90°−φ = ${(90 - Math.abs(a.latitudeDeg)).toFixed(0)}°`;
      labelAnchors.phiEq.visible = showLbl && showProofs && Math.abs(a.latitudeDeg) < 82;

      labelAnchors.phiZenith.pos.set(
        0,
        Math.cos(absPhi / 2) * SPHERE_RADIUS * 0.54,
        (isNorth ? 1 : -1) * Math.sin(absPhi / 2) * SPHERE_RADIUS * 0.54
      );
      labelAnchors.phiZenith.text = `φ = ${Math.abs(a.latitudeDeg).toFixed(0)}°`;
      labelAnchors.phiZenith.visible = showLbl && showProofs && Math.abs(a.latitudeDeg) > 12 && Math.abs(a.latitudeDeg) < 82;
    };

    const updateMorphTransform = (dt = 0.016, snapOrientation = false): boolean => {
      const {
        astro: a,
        activeSystem: activeSys,
        levelSystemPlane: isLeveled,
        layers: lyr,
      } = propsRef.current;
      const currentLat = a.latitudeDeg;
      const isDeepSkyLeveled =
        isLeveled && (activeSys === 'ecliptic' || activeSys === 'galactic');

      // Compute exact target worldRoot orientation quaternion:
      //  - Standard local sky / Earth-morph mode: rotateX((1 - smoothBlend)*(90° - φ))
      //  - Leveled fundamental plane mode: put active system's fundamental plane horizontal & North Pole straight UP (+Y)
      if (isLeveled && activeSys === 'equatorial') {
        _targetWorldQuat.setFromAxisAngle(_xAxis, (90 - currentLat) * DEG2RAD);
      } else if (isLeveled && activeSys === 'ecliptic') {
        _basisX.set(a.ecliptic90Unit.x, a.ecliptic90Unit.y, a.ecliptic90Unit.z).normalize();
        _basisY.set(a.nepUnit.x, a.nepUnit.y, a.nepUnit.z).normalize();
        _basisZ.set(a.vernalEquinoxUnit.x, a.vernalEquinoxUnit.y, a.vernalEquinoxUnit.z).normalize();
        _basisMat.makeBasis(_basisX, _basisY, _basisZ);
        _targetWorldQuat.setFromRotationMatrix(_basisMat).invert();
      } else if (isLeveled && activeSys === 'galactic') {
        _basisX.set(a.galactic90Unit.x, a.galactic90Unit.y, a.galactic90Unit.z).normalize();
        _basisY.set(a.ngpUnit.x, a.ngpUnit.y, a.ngpUnit.z).normalize();
        _basisZ.set(a.galacticCenterUnit.x, a.galacticCenterUnit.y, a.galacticCenterUnit.z).normalize();
        _basisMat.makeBasis(_basisX, _basisY, _basisZ);
        _targetWorldQuat.setFromRotationMatrix(_basisMat).invert();
      } else {
        const tiltRad = (1 - smoothBlend) * ((90 - currentLat) * DEG2RAD);
        _targetWorldQuat.setFromAxisAngle(_xAxis, tiltRad);
      }

      let quatMoving = false;
      const angleDiff = worldRoot.quaternion.angleTo(_targetWorldQuat);
      if (snapOrientation || angleDiff < 0.002 || (!isLeveled && smoothBlend < 0.02)) {
        worldRoot.quaternion.copy(_targetWorldQuat);
      } else {
        const alpha = 1 - Math.exp(-8.5 * dt);
        worldRoot.quaternion.slerp(_targetWorldQuat, alpha);
        quatMoving = true;
      }

      // Effective morph blend (force central compact Earth when viewing leveled Ecliptic/Galactic plane)
      const effBlend = isDeepSkyLeveled ? 1 : smoothBlend;

      // Earth shrinks smoothly from large globe (1.58) to central reference Earth (0.24)
      const earthR = THREE.MathUtils.lerp(1.58, 0.24, effBlend);
      earthGroup.scale.setScalar(earthR);

      // Observer sits flush on Earth's surface (0, earthR, 0) -> smoothly lands on Horizon Disc center
      const obsY = THREE.MathUtils.lerp(earthR, 0.015, Math.pow(effBlend, 1.4));
      observerRig.position.set(0, obsY, 0);
      observerRig.scale.setScalar(THREE.MathUtils.lerp(0.82, 0.62, effBlend));
      observerRig.visible = !isDeepSkyLeveled;

      // Observer's Tangent Horizon Disc
      const discY = THREE.MathUtils.lerp(earthR + 0.01, 0.008, effBlend);
      const discR = THREE.MathUtils.lerp(2.45, SPHERE_RADIUS, effBlend);
      horizonDisc.position.y = discY;
      horizonDisc.scale.set(discR, 1, discR);
      horizonDiscMat.opacity = isDeepSkyLeveled ? 0.14 : 0.92;

      tangentBezel.position.y = discY;
      tangentBezel.scale.set(discR, 1, discR);
      tangentBezel.visible = !isDeepSkyLeveled;

      // Dim local horizon scaffolding in leveled deep-sky modes so Ecliptic/Galactic plane shines
      trueHorizonRingMat.opacity = isDeepSkyLeveled ? 0.22 : THREE.MathUtils.lerp(0.55, 0.9, effBlend);
      meridianRing.visible = !isDeepSkyLeveled;
      primeVertRing.visible = !isDeepSkyLeveled;
      zenithAxisLine.visible = !isDeepSkyLeveled;
      zenithRay.visible = !isDeepSkyLeveled;
      zenithNode.visible = !isDeepSkyLeveled;
      nadirNode.visible = !isDeepSkyLeveled;

      // Earth-surface geographic latitude proof arc (visible while Earth globe is prominent)
      const showEarthLat =
        !isDeepSkyLeveled &&
        lyr.showAngleProofs &&
        smoothBlend < 0.78 &&
        Math.abs(currentLat) > 2;
      earthLatGroup.visible = showEarthLat;
      earthLatGroup.scale.setScalar(earthR);

      // Update Observer, Tangent Horizon & Earth-Surface Latitude label anchors
      labelAnchors.observer.pos.set(0.32, obsY + 0.58, 0.25);
      labelAnchors.observer.visible = !isDeepSkyLeveled && lyr.showLabels && smoothBlend < 0.72;

      labelAnchors.tangentHorizon.pos.set(0, discY + 0.14, -discR * 0.96);
      labelAnchors.tangentHorizon.visible = !isDeepSkyLeveled && lyr.showLabels && smoothBlend < 0.48;

      const absPhiCur = Math.abs(currentLat) * DEG2RAD;
      const isNorthCur = currentLat >= 0;
      labelAnchors.earthPhi.pos.set(
        0,
        Math.cos(absPhiCur / 2) * earthR * 1.24,
        (isNorthCur ? 1 : -1) * Math.sin(absPhiCur / 2) * earthR * 1.24
      );
      labelAnchors.earthPhi.text = `Enlem φ = ${Math.abs(currentLat).toFixed(0)}°`;
      labelAnchors.earthPhi.visible =
        !isDeepSkyLeveled && lyr.showLabels && showEarthLat && smoothBlend < 0.62 && Math.abs(currentLat) > 7;

      return quatMoving;
    };

    // Pre-allocated screen-space label buffer for collision avoidance (Zero GC)
    const placedLabels: { x: number; y: number }[] = [];

    const projectLabelsToDOM = () => {
      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;
      worldRoot.updateMatrixWorld(true);
      placedLabels.length = 0;

      for (const def of LABEL_DEFS) {
        const el = labelElsRef.current[def.id];
        const anchor = labelAnchors[def.id];
        if (!el || !anchor) continue;

        if (!anchor.visible) {
          el.style.opacity = '0';
          continue;
        }

        _projVec.copy(anchor.pos).applyMatrix4(worldRoot.matrixWorld);
        _projVec.project(camera);

        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.opacity = '0';
          continue;
        }

        const sx = (_projVec.x * 0.5 + 0.5) * w;
        let sy = (-_projVec.y * 0.5 + 0.5) * h;

        if (sx < -40 || sx > w + 40 || sy < -20 || sy > h + 20) {
          el.style.opacity = '0';
          continue;
        }

        // Lightweight collision de-overlapping (prevents NCP/Z or NCP/K stacking at Poles/Equator)
        for (let iter = 0; iter < 3; iter++) {
          let nudged = false;
          for (let j = 0; j < placedLabels.length; j++) {
            const p = placedLabels[j];
            if (Math.abs(sx - p.x) < 68 && Math.abs(sy - p.y) < 21) {
              sy = sy >= p.y ? p.y + 22 : p.y - 22;
              nudged = true;
            }
          }
          if (!nudged) break;
        }
        placedLabels.push({ x: sx, y: sy });

        el.style.opacity = '1';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        if (el.textContent !== anchor.text) {
          el.textContent = anchor.text;
        }
      }
    };

    // Pre-warm shaders on hardware GPU
    rebuildDynamicGeometry();
    updateMorphTransform(0.016, true);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // =========================================================================
    // COALESCED RENDER LOOP + SOFTWARE-WEBGL PACING (afterDraw)
    // =========================================================================
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const stepFrame = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let needsMoreFrames = false;

      // 1. Advance diurnal rotation if playing
      if (propsRef.current.isPlaying) {
        propsRef.current.onAdvanceLst(dt * propsRef.current.playSpeedHoursPerSec);
        needsMoreFrames = true;
      }

      // 2. Smooth exponential damping for Earth <-> Horizon morph
      const targetBlend = propsRef.current.frameBlend;

      if (Math.abs(smoothBlend - targetBlend) > 0.0008) {
        smoothBlend = THREE.MathUtils.damp(smoothBlend, targetBlend, 7.5, dt);
        needsMoreFrames = true;
      } else {
        smoothBlend = targetBlend;
      }

      // 3. Smooth damped camera preset transitions (canceled on OrbitControls 'start')
      if (activeCameraTarget) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, activeCameraTarget.x, 6.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, activeCameraTarget.y, 6.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, activeCameraTarget.z, 6.5, dt);
        if (camera.position.distanceTo(activeCameraTarget) < 0.04) {
          camera.position.copy(activeCameraTarget);
          activeCameraTarget = null;
        } else {
          needsMoreFrames = true;
        }
      }

      if (geometryDirty) {
        rebuildDynamicGeometry();
        geometryDirty = false;
      }

      if (updateMorphTransform(dt, false)) {
        needsMoreFrames = true;
      }

      // Update OrbitControls; if damping still moving, keep requesting frames
      const prevCamX = camera.position.x;
      const prevCamY = camera.position.y;
      const prevCamZ = camera.position.z;
      controls.update();
      if (
        !isSoftwareGl &&
        (Math.abs(camera.position.x - prevCamX) > 1e-4 ||
          Math.abs(camera.position.y - prevCamY) > 1e-4 ||
          Math.abs(camera.position.z - prevCamZ) > 1e-4)
      ) {
        needsMoreFrames = true;
      }

      renderer.render(scene, camera);
      projectLabelsToDOM();

      const done = () => {
        renderBusy = false;
        if (disposed) return;
        if (renderDirty || needsMoreFrames) {
          renderDirty = false;
          requestRender();
        }
      };

      if (isSoftwareGl) {
        afterDraw(done);
      } else {
        done();
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(stepFrame);
    };

    const onControlsChange = () => {
      requestRender();
    };
    controls.addEventListener('change', onControlsChange);

    // ResizeObserver for crisp responsive viewport
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        }
      }
    });
    resizeObserver.observe(mount);

    controllerRef.current = {
      requestRender,
      triggerCameraPreset: (preset: CameraPresetId) => {
        const coords = CAMERA_PRESET_POSITIONS[preset];
        _camTargetPos.set(coords[0], coords[1], coords[2]);
        activeCameraTarget = _camTargetPos.clone();
        lastTime = performance.now();
        requestRender();
      },
      rebuildHorizonTexture: (origin: AzimuthOrigin) => {
        const nextTex = createHorizonCompassTexture(maxAniso, origin);
        horizonDiscMat.map = nextTex;
        horizonDiscMat.needsUpdate = true;
        horizonTexture.dispose();
        horizonTexture = nextTex;
        geometryDirty = true;
        requestRender();
      },
      markDirty: () => {
        geometryDirty = true;
        lastTime = performance.now();
        requestRender();
      },
    };

    // Initial render
    requestRender();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      // Dispose geometries, materials, textures
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      earthTexture.dispose();
      horizonTexture.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
      controllerRef.current = null;
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#070b14]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Projected crisp 3D -> 2D semantic HTML labels (zero React re-renders per frame) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
        {LABEL_DEFS.map((def) => (
          <div
            key={def.id}
            ref={(el) => {
              labelElsRef.current[def.id] = el;
            }}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className={`absolute top-0 left-0 px-1.5 py-0.5 text-[11px] leading-none font-mono tracking-tight bg-[#070b14]/88 border rounded whitespace-nowrap ${def.colorClass}`}
          >
            {def.defaultText}
          </div>
        ))}
      </div>

      {/* Graceful WebGL context loss fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#070b14]/95 p-6 text-center">
          <div className="max-w-sm border border-slate-700 bg-slate-900 px-6 py-5 rounded-lg">
            <h2 className="text-base font-semibold text-slate-100">3B Görünüm Duraklatıldı</h2>
            <p className="mt-2 text-sm text-slate-400">
              WebGL bağlamı geçici olarak kesildi. Sayfayı yenileyerek 3B gök küresi modelini geri yükleyebilirsiniz.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
