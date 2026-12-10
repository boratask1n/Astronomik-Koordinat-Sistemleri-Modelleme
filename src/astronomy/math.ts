export type AzimuthOrigin = 'N' | 'S';

export type StarRegime = 'circumpolar' | 'rising-setting' | 'never-rises';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AstronomyInput {
  latitudeDeg: number; // φ in [-90, 90]
  declinationDeg: number; // δ in [-90, 90]
  rightAscensionHours: number; // α in [0, 24)
  lstHours: number; // Yerel Yıldız Zamanı (LST) in [0, 24)
  azimuthOrigin: AzimuthOrigin;
}

export interface AstronomyState {
  latitudeDeg: number;
  declinationDeg: number;
  rightAscensionHours: number;
  rightAscensionDeg: number;
  lstHours: number;
  hourAngleHours: number; // H in [0, 24)
  hourAngleDeg: number; // H in [0, 360)
  hourAngleSignedDeg: number; // H in (-180, 180]
  altitudeDeg: number; // h in [-90, 90]
  zenithDistanceDeg: number; // z = 90 - h
  azimuthNorthDeg: number; // A from North clockwise (N=0, E=90, S=180, W=270)
  azimuthSouthDeg: number; // A from South clockwise (S=0, W=90, N=180, E=270)
  activeAzimuthDeg: number;
  isAboveHorizon: boolean;
  hMaxDeg: number;
  hMinDeg: number;
  equatorMaxAltDeg: number; // 90 - |φ|
  starRegime: StarRegime;
  starRegimeLabel: string;
  // Unit vectors in Horizon Frame (+X=East, +Y=Zenith, -Z=North, +Z=South)
  ncpUnit: Vec3;
  scpUnit: Vec3;
  starUnit: Vec3;
  horizonFootUnit: Vec3;
  equatorFootUnit: Vec3;
  vernalEquinoxUnit: Vec3;
  upperMeridianEqUnit: Vec3;
}

export interface LatitudePreset {
  id: string;
  name: string;
  subtitle: string;
  latitudeDeg: number;
}

export interface StarPreset {
  id: string;
  name: string;
  constellation: string;
  declinationDeg: number;
  rightAscensionHours: number;
  defaultHourAngleHours: number;
  color: string;
}

export const OBLIQUITY_DEG = 23.44;
export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizeDeg(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

export function normalizeHours(h: number): number {
  const m = h % 24;
  return m < 0 ? m + 24 : m;
}

export function signedDeg180(deg: number): number {
  const n = normalizeDeg(deg);
  return n > 180 ? n - 360 : n;
}

export function formatDeg(deg: number, decimals = 1, showPlus = false): string {
  const sign = deg < 0 ? '−' : showPlus && deg > 0 ? '+' : '';
  return `${sign}${Math.abs(deg).toFixed(decimals)}°`;
}

export function formatHoursHM(hours: number): string {
  const norm = normalizeHours(hours);
  const h = Math.floor(norm);
  const m = Math.round((norm - h) * 60);
  if (m === 60) {
    return `${String((h + 1) % 24).padStart(2, '0')}s 00d`;
  }
  return `${String(h).padStart(2, '0')}s ${String(m).padStart(2, '0')}d`;
}

export function formatLatitude(latDeg: number): string {
  if (Math.abs(latDeg) < 0.05) return '0.0° Ekvator';
  const dir = latDeg > 0 ? 'K' : 'G';
  return `${Math.abs(latDeg).toFixed(1)}° ${dir}`;
}

/**
 * Computes unit vector on Celestial Sphere in Horizon Frame:
 *   +X = Doğu (East)
 *   -X = Batı (West)
 *   +Y = Zenit (Başucu)
 *   -Y = Nadir (Ayakucu)
 *   -Z = Kuzey (North)
 *   +Z = Güney (South)
 *
 * Right-handed check: East(+X) × North(-Z) = (1,0,0) × (0,0,-1) = (0,1,0) = Zenith(+Y).
 */
export function equatorialToHorizonUnit(
  latitudeDeg: number,
  declinationDeg: number,
  hourAngleDeg: number
): Vec3 {
  const phi = latitudeDeg * DEG2RAD;
  const dec = declinationDeg * DEG2RAD;
  const H = hourAngleDeg * DEG2RAD;

  // Orthonormal equatorial basis expressed in horizon coordinates:
  // eP (NCP) = (0, sin φ, -cos φ)
  // eS (Upper Meridian intersection of Celestial Equator) = (0, cos φ, sin φ)
  // eW (West) = (-1, 0, 0)
  const cosDec = Math.cos(dec);
  const sinDec = Math.sin(dec);
  const cosH = Math.cos(H);
  const sinH = Math.sin(H);
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const x = -cosDec * sinH; // H>0 moves westward (-X); H<0 is in East (+X)
  const y = cosDec * cosH * cosPhi + sinDec * sinPhi;
  const z = cosDec * cosH * sinPhi - sinDec * cosPhi;

  return { x, y, z };
}

export function horizontalToUnit(altitudeDeg: number, azimuthNorthDeg: number): Vec3 {
  const h = altitudeDeg * DEG2RAD;
  const A = azimuthNorthDeg * DEG2RAD;
  const cosH = Math.cos(h);
  return {
    x: cosH * Math.sin(A),
    y: Math.sin(h),
    z: -cosH * Math.cos(A),
  };
}

export function computeAstronomyState(input: AstronomyInput): AstronomyState {
  const latitudeDeg = clamp(input.latitudeDeg, -90, 90);
  const declinationDeg = clamp(input.declinationDeg, -90, 90);
  const rightAscensionHours = normalizeHours(input.rightAscensionHours);
  const lstHours = normalizeHours(input.lstHours);

  const hourAngleHours = normalizeHours(lstHours - rightAscensionHours);
  const hourAngleDeg = hourAngleHours * 15;
  const hourAngleSignedDeg = signedDeg180(hourAngleDeg);
  const rightAscensionDeg = rightAscensionHours * 15;

  const phi = latitudeDeg * DEG2RAD;
  const dec = declinationDeg * DEG2RAD;

  const ncpUnit: Vec3 = {
    x: 0,
    y: Math.sin(phi),
    z: -Math.cos(phi),
  };

  const scpUnit: Vec3 = {
    x: 0,
    y: -Math.sin(phi),
    z: Math.cos(phi),
  };

  const upperMeridianEqUnit: Vec3 = {
    x: 0,
    y: Math.cos(phi),
    z: Math.sin(phi),
  };

  const starUnit = equatorialToHorizonUnit(latitudeDeg, declinationDeg, hourAngleDeg);

  // Recover altitude h and azimuth A (North=0, clockwise E=90, S=180, W=270)
  const altitudeDeg = Math.asin(clamp(starUnit.y, -1, 1)) * RAD2DEG;
  const zenithDistanceDeg = 90 - altitudeDeg;

  const horizLen = Math.hypot(starUnit.x, starUnit.z);
  let azimuthNorthDeg = 180;
  if (horizLen > 1e-6) {
    azimuthNorthDeg = normalizeDeg(Math.atan2(starUnit.x, -starUnit.z) * RAD2DEG);
  }
  const azimuthSouthDeg = normalizeDeg(azimuthNorthDeg + 180);
  const activeAzimuthDeg = input.azimuthOrigin === 'N' ? azimuthNorthDeg : azimuthSouthDeg;

  const horizonFootUnit: Vec3 =
    horizLen > 1e-6
      ? { x: starUnit.x / horizLen, y: 0, z: starUnit.z / horizLen }
      : { x: 0, y: 0, z: 1 };

  const equatorFootUnit = equatorialToHorizonUnit(latitudeDeg, 0, hourAngleDeg);
  const vernalEquinoxUnit = equatorialToHorizonUnit(latitudeDeg, 0, lstHours * 15);

  const hMaxDeg = 90 - Math.abs(latitudeDeg - declinationDeg);
  const hMinDeg = Math.asin(clamp(-Math.cos(phi + dec), -1, 1)) * RAD2DEG;
  const equatorMaxAltDeg = 90 - Math.abs(latitudeDeg);

  let starRegime: StarRegime = 'rising-setting';
  let starRegimeLabel = 'Doğan ve Batan Yıldız';
  if (hMinDeg >= -0.05) {
    starRegime = 'circumpolar';
    starRegimeLabel = 'Batmayan (Çevrimsel) Yıldız';
  } else if (hMaxDeg <= 0.05) {
    starRegime = 'never-rises';
    starRegimeLabel = 'Hiç Doğmayan Yıldız';
  }

  return {
    latitudeDeg,
    declinationDeg,
    rightAscensionHours,
    rightAscensionDeg,
    lstHours,
    hourAngleHours,
    hourAngleDeg,
    hourAngleSignedDeg,
    altitudeDeg,
    zenithDistanceDeg,
    azimuthNorthDeg,
    azimuthSouthDeg,
    activeAzimuthDeg,
    isAboveHorizon: altitudeDeg >= 0,
    hMaxDeg,
    hMinDeg,
    equatorMaxAltDeg,
    starRegime,
    starRegimeLabel,
    ncpUnit,
    scpUnit,
    starUnit,
    horizonFootUnit,
    equatorFootUnit,
    vernalEquinoxUnit,
    upperMeridianEqUnit,
  };
}

export const LATITUDE_PRESETS: LatitudePreset[] = [
  {
    id: 'north-pole',
    name: 'Kuzey Kutbu',
    subtitle: 'Paralel Küre (+90°)',
    latitudeDeg: 90,
  },
  {
    id: 'istanbul',
    name: 'İstanbul',
    subtitle: 'Eğik Küre (+41° K)',
    latitudeDeg: 41,
  },
  {
    id: 'ankara',
    name: 'Ankara',
    subtitle: 'Eğik Küre (+39.9° K)',
    latitudeDeg: 39.9,
  },
  {
    id: 'equator',
    name: 'Ekvator',
    subtitle: 'Dik Küre (0°)',
    latitudeDeg: 0,
  },
  {
    id: 'sydney',
    name: 'Sidney',
    subtitle: 'Güney Eğik Küre (−33.9° G)',
    latitudeDeg: -33.9,
  },
  {
    id: 'south-pole',
    name: 'Güney Kutbu',
    subtitle: 'Güney Paralel (−90°)',
    latitudeDeg: -90,
  },
];

export const STAR_PRESETS: StarPreset[] = [
  {
    id: 'vega',
    name: 'Vega',
    constellation: 'Çalgı (Lyra)',
    declinationDeg: 38.8,
    rightAscensionHours: 18.62,
    defaultHourAngleHours: 21.5, // Doğu-yukarıda görünür
    color: '#bae6fd',
  },
  {
    id: 'polaris',
    name: 'Kutup Yıldızı (Polaris)',
    constellation: 'Küçük Ayı',
    declinationDeg: 89.2,
    rightAscensionHours: 2.53,
    defaultHourAngleHours: 3.0,
    color: '#fef08a',
  },
  {
    id: 'betelgeuse',
    name: 'Betelgeuse',
    constellation: 'Avcı (Orion)',
    declinationDeg: 7.4,
    rightAscensionHours: 5.92,
    defaultHourAngleHours: 2.2,
    color: '#fdba74',
  },
  {
    id: 'sirius',
    name: 'Sirius',
    constellation: 'Büyük Köpek',
    declinationDeg: -16.7,
    rightAscensionHours: 6.75,
    defaultHourAngleHours: 1.5,
    color: '#e0f2fe',
  },
  {
    id: 'acrux',
    name: 'Acrux',
    constellation: 'Güney Haçı',
    declinationDeg: -63.1,
    rightAscensionHours: 12.44,
    defaultHourAngleHours: 0.5,
    color: '#93c5fd',
  },
];
