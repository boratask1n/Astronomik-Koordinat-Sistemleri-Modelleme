export type AzimuthOrigin = 'N' | 'S';

export type CoordinateSystemId = 'horizontal' | 'equatorial' | 'ecliptic' | 'galactic';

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
  // Rise / Set & Diurnal Visibility metrics
  visibleDurationHours: number; // 0 to 24
  semiDiurnalDeg: number | null; // H0 at horizon crossing if rising/setting
  riseAzimuthNorthDeg: number | null; // Azimuth (N=0) when rising
  setAzimuthNorthDeg: number | null; // Azimuth (N=0) when setting
  // Ecliptic Coordinates (λ, β)
  eclipticLonDeg: number; // λ in [0, 360)
  eclipticLatDeg: number; // β in [-90, 90]
  // Galactic Coordinates (l, b) — IAU 1958 / J2000
  galacticLonDeg: number; // l in [0, 360)
  galacticLatDeg: number; // b in [-90, 90]
  // Unit vectors in Horizon Frame (+X=East, +Y=Zenith, -Z=North, +Z=South)
  ncpUnit: Vec3;
  scpUnit: Vec3;
  starUnit: Vec3;
  horizonFootUnit: Vec3;
  equatorFootUnit: Vec3;
  vernalEquinoxUnit: Vec3;
  upperMeridianEqUnit: Vec3;
  // Ecliptic 3D basis & foot in Horizon Frame
  nepUnit: Vec3;
  sepUnit: Vec3;
  ecliptic90Unit: Vec3;
  eclipticFootUnit: Vec3;
  // Galactic 3D basis & foot in Horizon Frame
  ngpUnit: Vec3;
  sgpUnit: Vec3;
  galacticCenterUnit: Vec3;
  galactic90Unit: Vec3;
  galacticFootUnit: Vec3;
}

export interface ReverseEquatorialResult {
  declinationDeg: number;
  hourAngleDeg: number;
  hourAngleHours: number;
  zenithDistanceDeg: number;
  azimuthNorthDeg: number;
  azimuthSouthDeg: number;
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
  category: 'star' | 'sun' | 'ecliptic' | 'galactic';
}

export const OBLIQUITY_DEG = 23.44;
// Official IAU 1958 / Hipparcos J2000 Galactic Coordinate System constants
export const NGP_RA_DEG = 192.85948; // 12h 51m 26.28s
export const NGP_DEC_DEG = 27.12825; // +27° 07' 41.7"
export const GAL_L_NCP_DEG = 122.93192; // Galactic longitude of NCP
export const GALACTIC_INCLINATION_DEG = 90 - NGP_DEC_DEG; // 62.87175° tilt to Celestial Equator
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
  const safe = Math.abs(deg) < 1e-9 ? 0 : deg;
  const sign = safe < 0 ? '−' : showPlus && safe > 0 ? '+' : '';
  return `${sign}${Math.abs(safe).toFixed(decimals)}°`;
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

export function formatDurationHM(hours: number): string {
  const clamped = clamp(hours, 0, 24);
  if (clamped >= 23.995) return '24s 00d';
  if (clamped <= 0.005) return '0s 00d';
  const h = Math.floor(clamped);
  const m = Math.round((clamped - h) * 60);
  if (m === 60) return `${h + 1}s 00d`;
  return `${h}s ${String(m).padStart(2, '0')}d`;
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

/**
 * Inverse spherical astronomy transformation:
 * Given (latitude φ, active azimuth A, altitude h) -> computes Equatorial (δ, H).
 */
export function horizontalToEquatorial(
  latitudeDeg: number,
  azimuthDeg: number,
  altitudeDeg: number,
  azimuthOrigin: AzimuthOrigin = 'N'
): ReverseEquatorialResult {
  const phi = clamp(latitudeDeg, -90, 90) * DEG2RAD;
  const h = clamp(altitudeDeg, -90, 90) * DEG2RAD;
  const azimuthNorthDeg =
    azimuthOrigin === 'N' ? normalizeDeg(azimuthDeg) : normalizeDeg(azimuthDeg + 180);
  const azimuthSouthDeg = normalizeDeg(azimuthNorthDeg + 180);
  const A = azimuthNorthDeg * DEG2RAD;

  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinH = Math.sin(h);
  const cosH = Math.cos(h);
  const sinA = Math.sin(A);
  const cosA = Math.cos(A);

  // Exact projection onto equatorial orthonormal basis (eP, eS, eW)
  const sinDec = clamp(sinH * sinPhi + cosH * cosPhi * cosA, -1, 1);
  const declinationDeg = Math.asin(sinDec) * RAD2DEG;

  const cosDecCosHA = sinH * cosPhi - cosH * sinPhi * cosA;
  const cosDecSinHA = -cosH * sinA;
  const hourAngleDeg = normalizeDeg(Math.atan2(cosDecSinHA, cosDecCosHA) * RAD2DEG);
  const hourAngleHours = hourAngleDeg / 15;

  return {
    declinationDeg,
    hourAngleDeg,
    hourAngleHours,
    zenithDistanceDeg: 90 - clamp(altitudeDeg, -90, 90),
    azimuthNorthDeg,
    azimuthSouthDeg,
  };
}

/**
 * Exact Equatorial (α, δ) -> Ecliptic (λ, β) spherical transformation (obliquity ε = 23.44°).
 */
export function equatorialToEcliptic(
  rightAscensionHours: number,
  declinationDeg: number
): { lonDeg: number; latDeg: number } {
  const ra = normalizeHours(rightAscensionHours) * 15 * DEG2RAD;
  const dec = clamp(declinationDeg, -90, 90) * DEG2RAD;
  const eps = OBLIQUITY_DEG * DEG2RAD;

  const sinDec = Math.sin(dec);
  const cosDec = Math.cos(dec);
  const sinRa = Math.sin(ra);
  const cosRa = Math.cos(ra);
  const sinEps = Math.sin(eps);
  const cosEps = Math.cos(eps);

  const sinBeta = clamp(sinDec * cosEps - cosDec * sinEps * sinRa, -1, 1);
  const latDeg = Math.asin(sinBeta) * RAD2DEG;

  const y = cosDec * sinRa * cosEps + sinDec * sinEps;
  const x = cosDec * cosRa;
  const lonDeg = normalizeDeg(Math.atan2(y, x) * RAD2DEG);

  return { lonDeg, latDeg };
}

/**
 * Exact Ecliptic (λ, β) -> Equatorial (α, δ) inverse spherical transformation.
 */
export function eclipticToEquatorial(
  eclipticLonDeg: number,
  eclipticLatDeg: number
): { raHours: number; raDeg: number; decDeg: number } {
  const lam = normalizeDeg(eclipticLonDeg) * DEG2RAD;
  const beta = clamp(eclipticLatDeg, -90, 90) * DEG2RAD;
  const eps = OBLIQUITY_DEG * DEG2RAD;

  const sinBeta = Math.sin(beta);
  const cosBeta = Math.cos(beta);
  const sinLam = Math.sin(lam);
  const cosLam = Math.cos(lam);
  const sinEps = Math.sin(eps);
  const cosEps = Math.cos(eps);

  const sinDec = clamp(sinBeta * cosEps + cosBeta * sinEps * sinLam, -1, 1);
  const decDeg = Math.asin(sinDec) * RAD2DEG;

  const y = cosBeta * sinLam * cosEps - sinBeta * sinEps;
  const x = cosBeta * cosLam;
  const raDeg = normalizeDeg(Math.atan2(y, x) * RAD2DEG);

  return { raHours: raDeg / 15, raDeg, decDeg };
}

/**
 * Exact Equatorial J2000 (α, δ) -> Galactic (l, b) transformation (IAU 1958 / Hipparcos J2000).
 */
export function equatorialToGalactic(
  rightAscensionHours: number,
  declinationDeg: number
): { lonDeg: number; latDeg: number } {
  const ra = normalizeHours(rightAscensionHours) * 15 * DEG2RAD;
  const dec = clamp(declinationDeg, -90, 90) * DEG2RAD;
  const raNgp = NGP_RA_DEG * DEG2RAD;
  const decNgp = NGP_DEC_DEG * DEG2RAD;

  const dRa = ra - raNgp;
  const sinDec = Math.sin(dec);
  const cosDec = Math.cos(dec);
  const sinDecNgp = Math.sin(decNgp);
  const cosDecNgp = Math.cos(decNgp);

  const sinB = clamp(sinDecNgp * sinDec + cosDecNgp * cosDec * Math.cos(dRa), -1, 1);
  const latDeg = Math.asin(sinB) * RAD2DEG;

  const y = cosDec * Math.sin(dRa);
  const x = cosDecNgp * sinDec - sinDecNgp * cosDec * Math.cos(dRa);
  const lonDeg = normalizeDeg(GAL_L_NCP_DEG - Math.atan2(y, x) * RAD2DEG);

  return { lonDeg, latDeg };
}

/**
 * Exact Galactic (l, b) -> Equatorial J2000 (α, δ) inverse transformation.
 */
export function galacticToEquatorial(
  galacticLonDeg: number,
  galacticLatDeg: number
): { raHours: number; raDeg: number; decDeg: number } {
  const l = normalizeDeg(galacticLonDeg) * DEG2RAD;
  const b = clamp(galacticLatDeg, -90, 90) * DEG2RAD;
  const decNgp = NGP_DEC_DEG * DEG2RAD;
  const dL = GAL_L_NCP_DEG * DEG2RAD - l;

  const sinB = Math.sin(b);
  const cosB = Math.cos(b);
  const sinDecNgp = Math.sin(decNgp);
  const cosDecNgp = Math.cos(decNgp);

  const sinDec = clamp(sinDecNgp * sinB + cosDecNgp * cosB * Math.cos(dL), -1, 1);
  const decDeg = Math.asin(sinDec) * RAD2DEG;

  const y = cosB * Math.sin(dL);
  const x = cosDecNgp * sinB - sinDecNgp * cosB * Math.cos(dL);
  const raDeg = normalizeDeg(NGP_RA_DEG + Math.atan2(y, x) * RAD2DEG);

  return { raHours: raDeg / 15, raDeg, decDeg };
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

  // Ecliptic (λ, β) coordinates & Horizon-frame 3D basis vectors
  const ecl = equatorialToEcliptic(rightAscensionHours, declinationDeg);
  const eclFootEq = eclipticToEquatorial(ecl.lonDeg, 0);
  const eclipticFootUnit = equatorialToHorizonUnit(
    latitudeDeg,
    eclFootEq.decDeg,
    normalizeDeg(lstHours * 15 - eclFootEq.raDeg)
  );
  // North Ecliptic Pole (α = 18h = 270°, δ = 90° - ε = +66.56°)
  const nepUnit = equatorialToHorizonUnit(
    latitudeDeg,
    90 - OBLIQUITY_DEG,
    normalizeDeg(lstHours * 15 - 270)
  );
  const sepUnit: Vec3 = { x: -nepUnit.x, y: -nepUnit.y, z: -nepUnit.z };
  // Summer Solstice direction (λ = 90°, α = 6h = 90°, δ = +ε)
  const ecliptic90Unit = equatorialToHorizonUnit(
    latitudeDeg,
    OBLIQUITY_DEG,
    normalizeDeg(lstHours * 15 - 90)
  );

  // Galactic (l, b) coordinates & Horizon-frame 3D basis vectors (IAU J2000)
  const gal = equatorialToGalactic(rightAscensionHours, declinationDeg);
  const galFootEq = galacticToEquatorial(gal.lonDeg, 0);
  const galacticFootUnit = equatorialToHorizonUnit(
    latitudeDeg,
    galFootEq.decDeg,
    normalizeDeg(lstHours * 15 - galFootEq.raDeg)
  );
  const ngpUnit = equatorialToHorizonUnit(
    latitudeDeg,
    NGP_DEC_DEG,
    normalizeDeg(lstHours * 15 - NGP_RA_DEG)
  );
  const sgpUnit: Vec3 = { x: -ngpUnit.x, y: -ngpUnit.y, z: -ngpUnit.z };
  const gcEq = galacticToEquatorial(0, 0);
  const galacticCenterUnit = equatorialToHorizonUnit(
    latitudeDeg,
    gcEq.decDeg,
    normalizeDeg(lstHours * 15 - gcEq.raDeg)
  );
  const gal90Eq = galacticToEquatorial(90, 0);
  const galactic90Unit = equatorialToHorizonUnit(
    latitudeDeg,
    gal90Eq.decDeg,
    normalizeDeg(lstHours * 15 - gal90Eq.raDeg)
  );

  const hMaxDeg = 90 - Math.abs(latitudeDeg - declinationDeg);
  const hMinDeg = Math.asin(clamp(-Math.cos(phi + dec), -1, 1)) * RAD2DEG;
  const equatorMaxAltDeg = 90 - Math.abs(latitudeDeg);

  let starRegime: StarRegime = 'rising-setting';
  let starRegimeLabel = 'Doğan ve Batan Yıldız';
  let visibleDurationHours = 12;
  let semiDiurnalDeg: number | null = null;
  let riseAzimuthNorthDeg: number | null = null;
  let setAzimuthNorthDeg: number | null = null;

  if (hMinDeg >= -0.05) {
    starRegime = 'circumpolar';
    starRegimeLabel = 'Batmayan (Çevrimsel) Yıldız';
    visibleDurationHours = 24;
  } else if (hMaxDeg <= 0.05) {
    starRegime = 'never-rises';
    starRegimeLabel = 'Hiç Doğmayan Yıldız';
    visibleDurationHours = 0;
  } else {
    // Rising & Setting star: cos(H0) = -tan(φ) * tan(δ)
    const cosPhi = Math.cos(phi);
    if (Math.abs(cosPhi) > 1e-5) {
      const cosH0 = clamp(-Math.tan(phi) * Math.tan(dec), -1, 1);
      const h0Deg = Math.acos(cosH0) * RAD2DEG;
      semiDiurnalDeg = h0Deg;
      visibleDurationHours = (2 * h0Deg) / 15;

      const cosArise = clamp(Math.sin(dec) / cosPhi, -1, 1);
      const aRise = Math.acos(cosArise) * RAD2DEG;
      riseAzimuthNorthDeg = aRise;
      setAzimuthNorthDeg = normalizeDeg(360 - aRise);
    }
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
    visibleDurationHours,
    semiDiurnalDeg,
    riseAzimuthNorthDeg,
    setAzimuthNorthDeg,
    eclipticLonDeg: ecl.lonDeg,
    eclipticLatDeg: ecl.latDeg,
    galacticLonDeg: gal.lonDeg,
    galacticLatDeg: gal.latDeg,
    ncpUnit,
    scpUnit,
    starUnit,
    horizonFootUnit,
    equatorFootUnit,
    vernalEquinoxUnit,
    upperMeridianEqUnit,
    nepUnit,
    sepUnit,
    ecliptic90Unit,
    eclipticFootUnit,
    ngpUnit,
    sgpUnit,
    galacticCenterUnit,
    galactic90Unit,
    galacticFootUnit,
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
    id: 'sun-summer',
    name: '21 Haziran Güneşi',
    constellation: 'Yaz Gündönümü',
    declinationDeg: 23.44,
    rightAscensionHours: 6.0,
    defaultHourAngleHours: 21.0,
    color: '#fde047',
    category: 'sun',
  },
  {
    id: 'sun-equinox',
    name: '21 Mart Ekinoks',
    constellation: 'Gök Ekvatoru',
    declinationDeg: 0.0,
    rightAscensionHours: 0.0,
    defaultHourAngleHours: 21.5,
    color: '#fef08a',
    category: 'sun',
  },
  {
    id: 'sun-winter',
    name: '21 Aralık Güneşi',
    constellation: 'Kış Gündönümü',
    declinationDeg: -23.44,
    rightAscensionHours: 18.0,
    defaultHourAngleHours: 22.0,
    color: '#fdba74',
    category: 'sun',
  },
  {
    id: 'vega',
    name: 'Vega',
    constellation: 'Çalgı (Lyra)',
    declinationDeg: 38.8,
    rightAscensionHours: 18.62,
    defaultHourAngleHours: 21.5,
    color: '#bae6fd',
    category: 'star',
  },
  {
    id: 'polaris',
    name: 'Kutup Yıldızı',
    constellation: 'Küçük Ayı',
    declinationDeg: 89.2,
    rightAscensionHours: 2.53,
    defaultHourAngleHours: 3.0,
    color: '#fef08a',
    category: 'star',
  },
  {
    id: 'sirius',
    name: 'Sirius',
    constellation: 'Büyük Köpek',
    declinationDeg: -16.7,
    rightAscensionHours: 6.75,
    defaultHourAngleHours: 1.5,
    color: '#e0f2fe',
    category: 'star',
  },
  {
    id: 'acrux',
    name: 'Acrux',
    constellation: 'Güney Haçı',
    declinationDeg: -63.1,
    rightAscensionHours: 12.44,
    defaultHourAngleHours: 0.5,
    color: '#93c5fd',
    category: 'star',
  },
];

export const ECLIPTIC_PRESETS: StarPreset[] = [
  {
    id: 'regulus',
    name: 'Regulus',
    constellation: 'Aslan (β≈+0.5°)',
    declinationDeg: 11.97,
    rightAscensionHours: 10.14,
    defaultHourAngleHours: 22.0,
    color: '#bae6fd',
    category: 'ecliptic',
  },
  {
    id: 'spica',
    name: 'Spica',
    constellation: 'Başak (β≈−2.1°)',
    declinationDeg: -11.16,
    rightAscensionHours: 13.42,
    defaultHourAngleHours: 22.5,
    color: '#c4b5fd',
    category: 'ecliptic',
  },
  {
    id: 'antares',
    name: 'Antares',
    constellation: 'Akrep (β≈−4.6°)',
    declinationDeg: -26.43,
    rightAscensionHours: 16.49,
    defaultHourAngleHours: 23.0,
    color: '#fca5a5',
    category: 'ecliptic',
  },
  {
    id: 'vega-ecl',
    name: 'Vega',
    constellation: 'Çalgı (β≈+61.7°)',
    declinationDeg: 38.78,
    rightAscensionHours: 18.62,
    defaultHourAngleHours: 21.5,
    color: '#e0f2fe',
    category: 'ecliptic',
  },
  {
    id: 'nep-pole',
    name: 'Kuzey Ekliptik Kutbu',
    constellation: 'Ejderha (β=+90°)',
    declinationDeg: 66.56,
    rightAscensionHours: 18.0,
    defaultHourAngleHours: 22.0,
    color: '#c084fc',
    category: 'ecliptic',
  },
];

export const GALACTIC_PRESETS: StarPreset[] = [
  {
    id: 'sgr-a',
    name: 'Galaktik Merkez (Sgr A*)',
    constellation: 'Yay (l=0°, b=0°)',
    declinationDeg: -28.94,
    rightAscensionHours: 17.76,
    defaultHourAngleHours: 23.0,
    color: '#f472b6',
    category: 'galactic',
  },
  {
    id: 'deneb-gal',
    name: 'Deneb',
    constellation: 'Kuğu (l≈84°, b≈+2°)',
    declinationDeg: 45.28,
    rightAscensionHours: 20.69,
    defaultHourAngleHours: 21.8,
    color: '#e0f2fe',
    category: 'galactic',
  },
  {
    id: 'm31-gal',
    name: 'Andromeda (M31)',
    constellation: 'Andromeda (l≈121°, b≈−22°)',
    declinationDeg: 41.27,
    rightAscensionHours: 0.71,
    defaultHourAngleHours: 21.5,
    color: '#f9a8d4',
    category: 'galactic',
  },
  {
    id: 'ngp-pole',
    name: 'Kuzey Galaktik Kutbu',
    constellation: 'Berenis’in Saçı (b=+90°)',
    declinationDeg: NGP_DEC_DEG,
    rightAscensionHours: NGP_RA_DEG / 15,
    defaultHourAngleHours: 22.5,
    color: '#f472b6',
    category: 'galactic',
  },
  {
    id: 'sirius-gal',
    name: 'Sirius',
    constellation: 'Büyük Köpek (l≈227°, b≈−9°)',
    declinationDeg: -16.72,
    rightAscensionHours: 6.75,
    defaultHourAngleHours: 1.5,
    color: '#bae6fd',
    category: 'galactic',
  },
];

// =============================================================================
// SOLAR EPHEMERIS & CALENDAR DATE ENGINE (Astronomical Almanac J2000 Equations)
// =============================================================================

export interface SolarEphemeris {
  dayOfYear: number; // 1..365
  month: number; // 1..12
  day: number; // 1..31
  dateLabel: string; // e.g. "21 Mart"
  isoDate: string; // e.g. "2023-03-21" for <input type="date">
  seasonEvent: string | null;
  eclipticLongitudeDeg: number; // λ☉ in [0, 360)
  declinationDeg: number; // δ☉ in [-23.44, +23.44]
  rightAscensionHours: number; // α☉ in [0, 24)
  rightAscensionDeg: number; // α☉ in [0, 360)
}

export interface SeasonDatePreset {
  id: string;
  label: string;
  title: string;
  dayOfYear: number;
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const MONTH_NAMES_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
] as const;

export const SEASON_DATE_PRESETS: SeasonDatePreset[] = [
  { id: 'spring-equinox', label: '21 Mart', title: 'İlkbahar Ekinoksu', dayOfYear: 80 },
  { id: 'summer-solstice', label: '21 Haz', title: 'Yaz Gündönümü', dayOfYear: 172 },
  { id: 'autumn-equinox', label: '23 Eyl', title: 'Sonbahar Ekinoksu', dayOfYear: 266 },
  { id: 'winter-solstice', label: '21 Ara', title: 'Kış Gündönümü', dayOfYear: 355 },
];

export function dayOfYearToMonthDay(dayOfYear: number): { month: number; day: number } {
  let rem = Math.round(clamp(dayOfYear, 1, 365));
  for (let m = 0; m < 12; m++) {
    if (rem <= MONTH_DAYS[m]) {
      return { month: m + 1, day: rem };
    }
    rem -= MONTH_DAYS[m];
  }
  return { month: 12, day: 31 };
}

export function monthDayToDayOfYear(month: number, day: number): number {
  const mClamped = Math.round(clamp(month, 1, 12));
  const dClamped = Math.round(clamp(day, 1, MONTH_DAYS[mClamped - 1]));
  let total = 0;
  for (let i = 0; i < mClamped - 1; i++) {
    total += MONTH_DAYS[i];
  }
  return total + dClamped;
}

/**
 * Computes low-precision Astronomical Almanac Solar Ephemeris (accurate to ~0.01°)
 * evaluated at 12:00 Turkey Time (09:00 UTC) for the reference non-leap year 2023,
 * aligning naturally with the canonical Turkish curriculum equinox/solstice dates
 * (21 Mart, 21 Haziran, 23 Eylül, 21 Aralık).
 */
export function computeSolarEphemeris(dayOfYearInput: number): SolarEphemeris {
  const dayOfYear = Math.round(clamp(dayOfYearInput, 1, 365));
  const { month, day } = dayOfYearToMonthDay(dayOfYear);

  // Days since J2000.0 (2000 Jan 1.5 TT). 2023-01-01 09:00 UTC => n = 8400.875
  const n = 8400.875 + (dayOfYear - 1);

  const meanLon = normalizeDeg(280.460 + 0.9856474 * n);
  const meanAnomRad = normalizeDeg(357.528 + 0.9856003 * n) * DEG2RAD;

  const eclipticLongitudeDeg = normalizeDeg(
    meanLon + 1.915 * Math.sin(meanAnomRad) + 0.020 * Math.sin(2 * meanAnomRad)
  );
  const lamRad = eclipticLongitudeDeg * DEG2RAD;
  const epsRad = OBLIQUITY_DEG * DEG2RAD;

  const sinDec = clamp(Math.sin(epsRad) * Math.sin(lamRad), -1, 1);
  const declinationDeg = Math.asin(sinDec) * RAD2DEG;

  const raRad = Math.atan2(Math.cos(epsRad) * Math.sin(lamRad), Math.cos(lamRad));
  const rightAscensionDeg = normalizeDeg(raRad * RAD2DEG);
  const rightAscensionHours = rightAscensionDeg / 15;

  let seasonEvent: string | null = null;
  if (Math.abs(dayOfYear - 80) <= 1) seasonEvent = 'İlkbahar Ekinoksu';
  else if (Math.abs(dayOfYear - 172) <= 1) seasonEvent = 'Yaz Gündönümü';
  else if (Math.abs(dayOfYear - 266) <= 1) seasonEvent = 'Sonbahar Ekinoksu';
  else if (Math.abs(dayOfYear - 355) <= 1) seasonEvent = 'Kış Gündönümü';

  const dateLabel = `${day} ${MONTH_NAMES_TR[month - 1]}`;
  const isoDate = `2023-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    dayOfYear,
    month,
    day,
    dateLabel,
    isoDate,
    seasonEvent,
    eclipticLongitudeDeg,
    declinationDeg,
    rightAscensionHours,
    rightAscensionDeg,
  };
}

/**
 * Exact relationship between Local Mean/Apparent Solar Time, Sun's Right Ascension, and LST:
 *   H☉ = SolarTime - 12h  and  LST = α☉ + H☉
 */
export function computeLstFromDateAndSolarTime(
  dayOfYear: number,
  localSolarHours: number
): number {
  const sun = computeSolarEphemeris(dayOfYear);
  return normalizeHours(sun.rightAscensionHours + (localSolarHours - 12));
}

export function computeSolarTimeFromLst(dayOfYear: number, lstHours: number): number {
  const sun = computeSolarEphemeris(dayOfYear);
  return normalizeHours(lstHours - sun.rightAscensionHours + 12);
}

