import * as THREE from 'three';

/**
 * Generates a high-resolution procedural Earth globe CanvasTexture with stylized
 * continents, bathymetric ocean shading, graticule lines, and a highlighted Equator.
 * Longitude is mapped so that ~30°E (Turkey / Mediterranean / East Africa) aligns
 * cleanly with Three.js SphereGeometry's +Z face (u = 0.25).
 */
export function createEarthTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Deep bathymetric ocean gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#1e3a5f');
  oceanGrad.addColorStop(0.14, '#0c2340');
  oceanGrad.addColorStop(0.5, '#0b2d52');
  oceanGrad.addColorStop(0.86, '#0c2340');
  oceanGrad.addColorStop(1, '#1e3a5f');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  // Helper: convert geographic (lonDeg in [-180, 180], latDeg in [-90, 90]) to canvas (x, y)
  // In Three.js SphereGeometry, u = 0.25 faces +Z (observer's meridian at lat φ).
  // We center lon = +30°E (Istanbul/Ankara meridian) at u = 0.25!
  const lonOffset = 30;
  const toXY = (lonDeg: number, latDeg: number): [number, number] => {
    let u = 0.25 + (lonDeg - lonOffset) / 360;
    u = ((u % 1) + 1) % 1;
    const v = (90 - latDeg) / 180;
    return [u * width, v * height];
  };

  // Draw stylized landmasses (polygons in [lon, lat])
  const drawPoly = (coords: [number, number][], fill: string, stroke: string) => {
    // Draw shifted by -width, 0, +width to handle dateline wrap seamlessly
    for (const shift of [-width, 0, width]) {
      ctx.beginPath();
      coords.forEach(([lon, lat], idx) => {
        const [x, y] = toXY(lon, lat);
        if (idx === 0) ctx.moveTo(x + shift, y);
        else ctx.lineTo(x + shift, y);
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  };

  const landFill = '#244b47';
  const landStroke = '#3f7c73';
  const iceFill = '#cbd5e1';

  // Polar ice caps
  ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
  ctx.fillRect(0, 0, width, height * 0.065);
  ctx.fillRect(0, height * 0.92, width, height * 0.08);

  // Europe + Anatolia (highlighted subtly around Turkey)
  drawPoly(
    [
      [-9, 36], [-9, 43], [-2, 48], [6, 54], [10, 58], [20, 65], [32, 69],
      [48, 67], [55, 56], [42, 44], [44, 38], [36, 36], [26, 37], [24, 40],
      [18, 40], [12, 44], [6, 43], [-1, 38],
    ],
    landFill,
    landStroke
  );

  // Anatolia accent so Istanbul/Ankara are recognizable
  drawPoly(
    [
      [26, 41.5], [32, 42], [41, 41.5], [44, 37.5], [36, 36.2], [27, 36.6],
    ],
    '#2f665e',
    '#5eead4'
  );

  // Africa
  drawPoly(
    [
      [-17, 15], [-10, 32], [10, 36], [32, 31], [43, 12], [51, 11],
      [41, -4], [35, -24], [20, -35], [13, -18], [9, 3], [-5, 5],
    ],
    '#285249',
    landStroke
  );

  // Asia
  drawPoly(
    [
      [44, 42], [58, 66], [95, 72], [140, 68], [162, 60], [142, 44],
      [126, 34], [121, 22], [106, 10], [98, 16], [86, 22], [77, 8],
      [68, 24], [55, 25], [48, 30], [38, 32], [36, 37],
    ],
    landFill,
    landStroke
  );

  // Australia
  drawPoly(
    [
      [114, -22], [130, -12], [142, -11], [153, -27], [148, -38],
      [135, -34], [116, -34],
    ],
    '#2e544c',
    landStroke
  );

  // North America
  drawPoly(
    [
      [-165, 65], [-135, 69], [-95, 68], [-62, 52], [-75, 35], [-82, 25],
      [-98, 22], [-105, 19], [-116, 32], [-125, 48], [-145, 60],
    ],
    landFill,
    landStroke
  );

  // South America
  drawPoly(
    [
      [-79, 9], [-62, 10], [-35, -6], [-40, -22], [-58, -38], [-68, -54],
      [-74, -46], [-72, -18], [-81, -4],
    ],
    '#285249',
    landStroke
  );

  // Greenland
  drawPoly(
    [[-52, 62], [-42, 82], [-18, 78], [-35, 64]],
    iceFill,
    '#94a3b8'
  );

  // Latitude & Longitude Graticule (every 15° / 30°)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  for (let lat = -75; lat <= 75; lat += 15) {
    if (lat === 0) continue;
    const y = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  for (let lon = -180; lon < 180; lon += 30) {
    const [x] = toXY(lon, 0);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Highlighted Equator (amber)
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  // Highlighted Observer Meridian (emerald dashed)
  const [obsX] = toXY(lonOffset, 0);
  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(obsX, 0);
  ctx.lineTo(obsX, height);
  ctx.stroke();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.wrapS = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a razor-sharp Horizon Compass Disc CanvasTexture with azimuth ticks,
 * degree markings, concentric rings, and N/E/S/W cardinal crosshairs.
 * Mapped onto a CircleGeometry rotated -PI/2 around X:
 *   +X = East (90°), -Z = North (0°), +Z = South (180°), -X = West (270°).
 */
export function createHorizonCompassTexture(
  maxAnisotropy: number,
  azimuthOrigin: 'N' | 'S'
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.48;

  ctx.clearRect(0, 0, size, size);

  // Subtle dark slate radial fill
  const bgGrad = ctx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius);
  bgGrad.addColorStop(0, 'rgba(15, 23, 42, 0.62)');
  bgGrad.addColorStop(0.7, 'rgba(14, 24, 41, 0.48)');
  bgGrad.addColorStop(1, 'rgba(8, 145, 178, 0.16)');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Concentric reference circles
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.5;
  for (const frac of [0.25, 0.5, 0.75, 0.92]) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer crisp horizon rim
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Cardinal crosshairs (N-S and E-W)
  // Note: On CircleGeometry rotated -PI/2 around X:
  // Canvas top (y < cy) corresponds to -Z (North)!
  // Canvas right (x > cx) corresponds to +X (East)!
  // Canvas bottom (y > cy) corresponds to +Z (South)!
  // Canvas left (x < cx) corresponds to -X (West)!
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius * 0.92);
  ctx.lineTo(cx, cy + radius * 0.92);
  ctx.moveTo(cx - radius * 0.92, cy);
  ctx.lineTo(cx + radius * 0.92, cy);
  ctx.stroke();

  // Azimuth degree ticks around perimeter
  for (let deg = 0; deg < 360; deg += 5) {
    // North = 0° is at canvas angle -PI/2, clockwise increases angle
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0;
    const innerR = radius * (isMajor ? 0.9 : isMid ? 0.935 : 0.96);

    ctx.strokeStyle = isMajor
      ? 'rgba(34, 211, 238, 0.78)'
      : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = isMajor ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
    ctx.lineTo(cx + Math.cos(rad) * radius, cy + Math.sin(rad) * radius);
    ctx.stroke();

    if (isMajor && deg % 90 !== 0) {
      const labelDeg = azimuthOrigin === 'N' ? deg : (deg + 180) % 360;
      const textR = radius * 0.835;
      const tx = cx + Math.cos(rad) * textR;
      const ty = cy + Math.sin(rad) * textR;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(rad + Math.PI / 2);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.75)';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${labelDeg}°`, 0, 0);
      ctx.restore();
    }
  }

  // Cardinal direction letters on the disc
  const cardinals: { label: string; sub: string; degNorth: number; accent: boolean }[] = [
    { label: 'K', sub: azimuthOrigin === 'N' ? '0°' : '180°', degNorth: 0, accent: true },
    { label: 'D', sub: azimuthOrigin === 'N' ? '90°' : '270°', degNorth: 90, accent: false },
    { label: 'G', sub: azimuthOrigin === 'N' ? '180°' : '0°', degNorth: 180, accent: azimuthOrigin === 'S' },
    { label: 'B', sub: azimuthOrigin === 'N' ? '270°' : '90°', degNorth: 270, accent: false },
  ];

  for (const c of cardinals) {
    const rad = ((c.degNorth - 90) * Math.PI) / 180;
    const tx = cx + Math.cos(rad) * radius * 0.81;
    const ty = cy + Math.sin(rad) * radius * 0.81;
    ctx.fillStyle = c.accent ? '#22d3ee' : '#e2e8f0';
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.label, tx, ty);

    const sx = cx + Math.cos(rad) * radius * 0.71;
    const sy = cy + Math.sin(rad) * radius * 0.71;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.font = '500 17px "IBM Plex Mono", monospace';
    ctx.fillText(c.sub, sx, sy);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}
