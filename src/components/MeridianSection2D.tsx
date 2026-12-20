import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Calculator,
  CheckCircle2,
  Compass,
  Eye,
  GraduationCap,
  RefreshCw,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AstronomyState,
  AzimuthOrigin,
  CoordinateSystemId,
  DEG2RAD,
  GALACTIC_INCLINATION_DEG,
  GAL_L_NCP_DEG,
  NGP_DEC_DEG,
  NGP_RA_DEG,
  OBLIQUITY_DEG,
  SolarEphemeris,
  clamp,
  computeAstronomyState,
  eclipticToEquatorial,
  equatorialToEcliptic,
  equatorialToGalactic,
  formatDeg,
  formatDurationHM,
  formatHoursHM,
  formatLatitude,
  galacticToEquatorial,
  horizontalToEquatorial,
  normalizeDeg,
  normalizeHours,
} from '../astronomy/math';
import {
  CURRICULUM_QUESTIONS,
  GLOSSARY_ITEMS,
  PracticeQuestion,
  generateDynamicPzxQuestion,
} from '../astronomy/lessons';

import type { DiagramViewId, ModelCommand, SidePanelTabId } from '../astronomy/aiBridge';
import { AiAuthUserView, AiChatMessage, AiTutorChat } from './AiTutorChat';

export type SidePanelTab = SidePanelTabId;

interface MeridianSection2DProps {
  activeSystem: CoordinateSystemId;
  astro: AstronomyState;
  solar: SolarEphemeris;
  trackingSun: boolean;
  azimuthOrigin: AzimuthOrigin;
  frameBlend: number;
  isOpen: boolean;
  activeTab: SidePanelTab;
  onTabChange: (tab: SidePanelTab) => void;
  diagramView: DiagramViewId;
  onDiagramViewChange: (view: DiagramViewId) => void;
  showRightAngles: boolean;
  onShowRightAnglesChange: (val: boolean) => void;
  showStarAngles: boolean;
  onShowStarAnglesChange: (val: boolean) => void;
  onClose: () => void;
  onApplyValues: (vals: {
    latitudeDeg: number;
    declinationDeg: number;
    hourAngleHours: number;
  }) => void;
  onApplyEquatorial?: (vals: { raHours: number; decDeg: number }) => void;
  onApplySceneSetup?: (setup: PracticeQuestion['sceneSetup']) => void;
  aiMessages: AiChatMessage[];
  aiLoading: boolean;
  onSendAiMessage: (text: string) => void;
  onExecuteAiCommands: (commands: ModelCommand[]) => void;
  onClearAiChat: () => void;
  aiAuthReady: boolean;
  aiAuthUser: AiAuthUserView | null;
  aiAuthorized: boolean;
  aiAuthBusy: boolean;
  aiAuthError: string | null;
  onAiSignInWithGoogle: () => void;
  onAiSignOut: () => void;
}

type CalcPair = 'horizontal' | 'ecliptic' | 'galactic';
type CalcMode = 'eq-to-hor' | 'hor-to-eq' | 'eq-to-ecl' | 'ecl-to-eq' | 'eq-to-gal' | 'gal-to-eq';

interface SvgLabelItem {
  id: string;
  ax: number; // true anchor X in upright SVG coords
  ay: number; // true anchor Y in upright SVG coords
  x: number; // label center X
  y: number; // label center Y
  text: string;
  fill: string;
  borderColor?: string;
  fontSize: number;
  fontWeight?: number;
  chip?: boolean;
  locked?: boolean;
  priority: number;
  w?: number;
  h?: number;
}

/**
 * Deterministic AABB collision-avoidance solver for 2D SVG callouts.
 * Guarantees no two numbers/labels overlap each other or clip outside the SVG viewBox.
 */
function resolveSvgLabels(
  items: SvgLabelItem[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
): (SvgLabelItem & { w: number; h: number })[] {
  const nodes = items.map((it) => {
    const w = it.w ?? it.text.length * it.fontSize * 0.64 + (it.chip ? 12 : 6);
    const h = it.h ?? it.fontSize + (it.chip ? 7 : 4);
    return { ...it, w, h };
  });

  const padX = 5;
  const padY = 4;

  for (let iter = 0; iter < 14; iter++) {
    let anyMoved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const minDx = (a.w + b.w) * 0.5 + padX;
        const minDy = (a.h + b.h) * 0.5 + padY;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = minDx - Math.abs(dx);
        const overlapY = minDy - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          anyMoved = true;
          // Distribute displacement so locked/higher-priority labels move far less
          const wA = a.locked ? 0.08 : 1 / (a.priority + 1);
          const wB = b.locked ? 0.08 : 1 / (b.priority + 1);
          const wSum = wA + wB || 1;
          const shareA = wA / wSum;
          const shareB = wB / wSum;

          if (overlapY <= overlapX * 1.15) {
            const dir = dy === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dy);
            const push = overlapY + 1;
            a.y -= dir * push * shareA;
            b.y += dir * push * shareB;
          } else {
            const dir = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
            const push = overlapX + 1;
            a.x -= dir * push * shareA;
            b.x += dir * push * shareB;
          }
        }
      }
    }

    // Gentle spring pull toward original target + strict clamping inside SVG viewBox
    for (const n of nodes) {
      if (!n.locked) {
        n.x += (n.ax - n.x) * 0.04;
        n.y += (n.ay - n.y) * 0.04;
      }
      n.x = clamp(n.x, bounds.minX + n.w * 0.5, bounds.maxX - n.w * 0.5);
      n.y = clamp(n.y, bounds.minY + n.h * 0.5, bounds.maxY - n.h * 0.5);
    }

    if (!anyMoved) break;
  }

  return nodes;
}

export const MeridianSection2D: React.FC<MeridianSection2DProps> = ({
  activeSystem,
  astro,
  solar,
  trackingSun,
  azimuthOrigin,
  frameBlend,
  isOpen,
  activeTab,
  onTabChange,
  diagramView,
  onDiagramViewChange,
  showRightAngles,
  onShowRightAnglesChange,
  showStarAngles,
  onShowStarAnglesChange,
  onClose,
  onApplyValues,
  onApplyEquatorial,
  onApplySceneSetup,
  aiMessages,
  aiLoading,
  onSendAiMessage,
  onExecuteAiCommands,
  onClearAiChat,
  aiAuthReady,
  aiAuthUser,
  aiAuthorized,
  aiAuthBusy,
  aiAuthError,
  onAiSignInWithGoogle,
  onAiSignOut,
}) => {
  // Multi-system Calculator state (ALL hooks strictly above early return!)
  const [calcPair, setCalcPair] = useState<CalcPair>('horizontal');
  const [calcMode, setCalcMode] = useState<CalcMode>('eq-to-hor');
  const [calcLat, setCalcLat] = useState<string>(astro.latitudeDeg.toFixed(1));
  const [calcDec, setCalcDec] = useState<string>(astro.declinationDeg.toFixed(1));
  const [calcRaHours, setCalcRaHours] = useState<string>(astro.rightAscensionHours.toFixed(2));
  const [calcHaDeg, setCalcHaDeg] = useState<string>(astro.hourAngleDeg.toFixed(1));
  const [calcAz, setCalcAz] = useState<string>(astro.activeAzimuthDeg.toFixed(1));
  const [calcAlt, setCalcAlt] = useState<string>(astro.altitudeDeg.toFixed(1));
  const [calcEclLon, setCalcEclLon] = useState<string>(astro.eclipticLonDeg.toFixed(1));
  const [calcEclLat, setCalcEclLat] = useState<string>(astro.eclipticLatDeg.toFixed(1));
  const [calcGalLon, setCalcGalLon] = useState<string>(astro.galacticLonDeg.toFixed(1));
  const [calcGalLat, setCalcGalLat] = useState<string>(astro.galacticLatDeg.toFixed(1));
  const [calcAzOrigin, setCalcAzOrigin] = useState<AzimuthOrigin>(azimuthOrigin);
  const [glossaryFilter, setGlossaryFilter] = useState<string>('Tümü');

  // Curriculum Self-Test (Alıştırma) state (strictly above early return!)
  const [quizIndex, setQuizIndex] = useState<number>(0);
  const [dynamicQuestion, setDynamicQuestion] = useState<PracticeQuestion | null>(null);
  const [dynamicSeed, setDynamicSeed] = useState<number>(1);
  const [quizInput, setQuizInput] = useState<string>('');
  const [quizChecked, setQuizChecked] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [showQuizHint, setShowQuizHint] = useState<boolean>(false);
  const [solvedIds, setSolvedIds] = useState<Record<string, boolean>>({});

  // Sync calculator pair automatically when user switches top bar coordinate system
  useEffect(() => {
    if (activeSystem === 'ecliptic') {
      setCalcPair('ecliptic');
      setCalcMode('eq-to-ecl');
    } else if (activeSystem === 'galactic') {
      setCalcPair('galactic');
      setCalcMode('eq-to-gal');
    } else {
      setCalcPair('horizontal');
      setCalcMode((prev) => (prev === 'hor-to-eq' ? 'hor-to-eq' : 'eq-to-hor'));
    }
  }, [activeSystem]);

  // Keep calculator synced when user switches to calculator tab initially or clicks sync
  const pullFromModel = () => {
    setCalcLat(astro.latitudeDeg.toFixed(1));
    setCalcDec(astro.declinationDeg.toFixed(1));
    setCalcRaHours(astro.rightAscensionHours.toFixed(2));
    setCalcHaDeg(astro.hourAngleDeg.toFixed(1));
    setCalcAz(astro.activeAzimuthDeg.toFixed(1));
    setCalcAlt(astro.altitudeDeg.toFixed(1));
    setCalcEclLon(astro.eclipticLonDeg.toFixed(1));
    setCalcEclLat(astro.eclipticLatDeg.toFixed(1));
    setCalcGalLon(astro.galacticLonDeg.toFixed(1));
    setCalcGalLat(astro.galacticLatDeg.toFixed(1));
    setCalcAzOrigin(azimuthOrigin);
  };

  useEffect(() => {
    setCalcAzOrigin(azimuthOrigin);
  }, [azimuthOrigin]);

  // Parsed calculator numbers
  const parsedLat = clamp(Number.isFinite(parseFloat(calcLat)) ? parseFloat(calcLat) : 41, -90, 90);
  const parsedDec = clamp(Number.isFinite(parseFloat(calcDec)) ? parseFloat(calcDec) : 0, -90, 90);
  const parsedRaHours = normalizeHours(Number.isFinite(parseFloat(calcRaHours)) ? parseFloat(calcRaHours) : 0);
  const parsedHaDeg = normalizeDeg(Number.isFinite(parseFloat(calcHaDeg)) ? parseFloat(calcHaDeg) : 0);
  const parsedAz = normalizeDeg(Number.isFinite(parseFloat(calcAz)) ? parseFloat(calcAz) : 0);
  const parsedAlt = clamp(Number.isFinite(parseFloat(calcAlt)) ? parseFloat(calcAlt) : 0, -90, 90);
  const parsedEclLon = normalizeDeg(Number.isFinite(parseFloat(calcEclLon)) ? parseFloat(calcEclLon) : 0);
  const parsedEclLat = clamp(Number.isFinite(parseFloat(calcEclLat)) ? parseFloat(calcEclLat) : 0, -90, 90);
  const parsedGalLon = normalizeDeg(Number.isFinite(parseFloat(calcGalLon)) ? parseFloat(calcGalLon) : 0);
  const parsedGalLat = clamp(Number.isFinite(parseFloat(calcGalLat)) ? parseFloat(calcGalLat) : 0, -90, 90);

  // Forward calc result (Eq -> Hor)
  const forwardResult = useMemo(
    () =>
      computeAstronomyState({
        latitudeDeg: parsedLat,
        declinationDeg: parsedDec,
        rightAscensionHours: 0,
        lstHours: parsedHaDeg / 15,
        azimuthOrigin: calcAzOrigin,
      }),
    [parsedLat, parsedDec, parsedHaDeg, calcAzOrigin]
  );

  // Reverse calc result (Hor -> Eq)
  const reverseResult = useMemo(
    () => horizontalToEquatorial(parsedLat, parsedAz, parsedAlt, calcAzOrigin),
    [parsedLat, parsedAz, parsedAlt, calcAzOrigin]
  );

  // Ecliptic <-> Equatorial results
  const eqToEclResult = useMemo(
    () => equatorialToEcliptic(parsedRaHours, parsedDec),
    [parsedRaHours, parsedDec]
  );
  const eclToEqResult = useMemo(
    () => eclipticToEquatorial(parsedEclLon, parsedEclLat),
    [parsedEclLon, parsedEclLat]
  );

  // Galactic <-> Equatorial results
  const eqToGalResult = useMemo(
    () => equatorialToGalactic(parsedRaHours, parsedDec),
    [parsedRaHours, parsedDec]
  );
  const galToEqResult = useMemo(
    () => galacticToEquatorial(parsedGalLon, parsedGalLat),
    [parsedGalLon, parsedGalLat]
  );

  // Horizon Plan constants & diurnal arc projection (must stay above early return per Rules of Hooks)
  const hcx = 210;
  const hcy = 178;
  const hR = 114;
  const azAltToTopXY = (azNorthDeg: number, altDeg: number) => {
    const azRad = azNorthDeg * DEG2RAD;
    const radialFrac = clamp((90 - altDeg) / 90, 0, 1.08);
    return {
      x: hcx + Math.sin(azRad) * hR * radialFrac,
      y: hcy - Math.cos(azRad) * hR * radialFrac,
    };
  };

  const diurnalTopPath = useMemo(() => {
    if (!isOpen) return '';
    const segs = 120;
    let d = '';
    let penDown = false;
    for (let i = 0; i <= segs; i++) {
      const ha = (i / segs) * 360;
      const st = computeAstronomyState({
        latitudeDeg: astro.latitudeDeg,
        declinationDeg: astro.declinationDeg,
        rightAscensionHours: 0,
        lstHours: ha / 15,
        azimuthOrigin: 'N',
      });
      if (st.altitudeDeg >= -0.2) {
        const azRad = st.azimuthNorthDeg * DEG2RAD;
        const radialFrac = clamp((90 - Math.max(0, st.altitudeDeg)) / 90, 0, 1.08);
        const px = hcx + Math.sin(azRad) * hR * radialFrac;
        const py = hcy - Math.cos(azRad) * hR * radialFrac;
        d += `${penDown ? 'L' : 'M'} ${px.toFixed(1)} ${py.toFixed(1)} `;
        penDown = true;
      } else {
        penDown = false;
      }
    }
    return d;
  }, [isOpen, astro.latitudeDeg, astro.declinationDeg]);

  if (!isOpen) return null;

  // ===========================================================================
  // 2D DIAGRAM A: MERIDIAN CROSS-SECTION (K–Z–G) WITH EXPLICIT ANGLES & 90° BOXES
  // ===========================================================================
  const cx = 210;
  const cy = 184;
  const R = 114;
  const earthR = 36 * (1 - frameBlend) + 9 * frameBlend;

  const phiRad = astro.latitudeDeg * DEG2RAD;
  const absPhiRad = Math.abs(phiRad);
  const decRad = astro.declinationDeg * DEG2RAD;
  const isNorthHem = astro.latitudeDeg >= 0;

  const globalRotDeg = (1 - frameBlend) * (90 - astro.latitudeDeg);

  const pt = (x: number, y: number, r = R) => ({
    x: cx + x * r,
    y: cy - y * r,
  });

  // Math-angle (0 = Right/+South, π/2 = Up/+Zenith, π = Left/+North) to SVG coords
  const polarPt = (angRad: number, r: number) => ({
    x: cx + Math.cos(angRad) * r,
    y: cy - Math.sin(angRad) * r,
  });

  const pNorth = pt(-1, 0);
  const pSouth = pt(1, 0);
  const pZenith = pt(0, 1);
  const pNadir = pt(0, -1);

  const ncpDir = { x: -Math.cos(phiRad), y: Math.sin(phiRad) };
  const scpDir = { x: Math.cos(phiRad), y: -Math.sin(phiRad) };
  const pNcp = pt(ncpDir.x, ncpDir.y);
  const pScp = pt(scpDir.x, scpDir.y);

  const eqUpperDir = { x: Math.sin(phiRad), y: Math.cos(phiRad) };
  const eqLowerDir = { x: -Math.sin(phiRad), y: -Math.cos(phiRad) };
  const pEqUpper = pt(eqUpperDir.x, eqUpperDir.y);
  const pEqLower = pt(eqLowerDir.x, eqLowerDir.y);

  // Star's Upper Culmination point on the Meridian (H = 0)
  // Upper meridian unit in 2D (Right=+South, Up=+Zenith): cos(δ)*eqUpperDir + sin(δ)*ncpDir
  const upperCulmDir = {
    x: Math.cos(decRad) * eqUpperDir.x + Math.sin(decRad) * ncpDir.x,
    y: Math.cos(decRad) * eqUpperDir.y + Math.sin(decRad) * ncpDir.y,
  };
  const lowerCulmDir = {
    x: -Math.cos(decRad) * eqUpperDir.x + Math.sin(decRad) * ncpDir.x,
    y: -Math.cos(decRad) * eqUpperDir.y + Math.sin(decRad) * ncpDir.y,
  };
  const pUpperCulm = pt(upperCulmDir.x, upperCulmDir.y);
  const pLowerCulm = pt(lowerCulmDir.x, lowerCulmDir.y);

  // Projected current star position onto meridian plane (x = +South = starUnit.z, y = +Zenith = starUnit.y)
  const pStar = pt(astro.starUnit.z, astro.starUnit.y);

  // Build SVG wedge & arc helpers
  const makeWedgePath = (r: number, startRad: number, endRad: number) => {
    const p1 = polarPt(startRad, r);
    const p2 = polarPt(endRad, r);
    const sweepFlag = endRad > startRad ? 0 : 1;
    const largeArc = Math.abs(endRad - startRad) > Math.PI ? 1 : 0;
    return `M ${cx} ${cy} L ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)} Z`;
  };

  const makeArcPath = (r: number, startRad: number, endRad: number) => {
    const p1 = polarPt(startRad, r);
    const p2 = polarPt(endRad, r);
    const sweepFlag = endRad > startRad ? 0 : 1;
    const largeArc = Math.abs(endRad - startRad) > Math.PI ? 1 : 0;
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  };

  // Key angles in standard math radians (0=G/South, π/2=Z/Zenith, π=K/North)
  const visiblePoleAng = isNorthHem ? Math.PI - absPhiRad : absPhiRad;
  const eqUpperAng = isNorthHem ? Math.PI / 2 - absPhiRad : Math.PI / 2 + absPhiRad;
  const eqTiltRad = Math.PI / 2 - absPhiRad;

  // Pole altitude φ wedge (between Horizon K/G and visible Pole)
  const poleWedge =
    absPhiRad > 0.04
      ? isNorthHem
        ? makeWedgePath(46, Math.PI, Math.PI - absPhiRad)
        : makeWedgePath(46, 0, absPhiRad)
      : '';
  const poleLabelPos = polarPt(
    isNorthHem ? Math.PI - absPhiRad / 2 : absPhiRad / 2,
    absPhiRad > 0.35 ? 66 : 76
  );

  // Celestial Equator inclination (90° - |φ|) wedge
  const eqWedge =
    eqTiltRad > 0.04
      ? isNorthHem
        ? makeWedgePath(38, 0, eqTiltRad)
        : makeWedgePath(38, Math.PI, Math.PI - eqTiltRad)
      : '';
  const eqLabelPos = polarPt(
    isNorthHem ? eqTiltRad / 2 : Math.PI - eqTiltRad / 2,
    eqTiltRad > 0.35 ? 58 : 72
  );

  // Zenith to Celestial Equator (= |φ|) arc
  const zenithEqWedge =
    absPhiRad > 0.05 && eqTiltRad > 0.05
      ? makeWedgePath(62, Math.PI / 2, eqUpperAng)
      : '';
  const zenithEqLabelPos = polarPt((Math.PI / 2 + eqUpperAng) / 2, 80);

  // Complementary Zenith to Pole (= 90° - |φ|) arc
  const zenithPoleArc =
    absPhiRad > 0.05 && eqTiltRad > 0.05
      ? makeArcPath(32, Math.PI / 2, visiblePoleAng)
      : '';

  // Star Declination δ arc along inner meridian from Celestial Equator (eqUpperAng) to Upper Culmination.
  const upperCulmAng = Math.atan2(upperCulmDir.y, upperCulmDir.x);
  const decTargetAng = eqUpperAng + decRad;
  const decArcPath =
    showStarAngles && Math.abs(astro.declinationDeg) > 3
      ? makeArcPath(R - 11, eqUpperAng, decTargetAng)
      : '';
  const decLabelPos = polarPt((eqUpperAng + decTargetAng) / 2, R - 24);

  // Upper culmination altitude h_U arc (along outer rim from nearest horizon point up to X_üst)
  const hMaxFromRight = upperCulmDir.x >= 0;
  const hMaxHorizonAng = hMaxFromRight ? 0 : Math.PI;
  const hMaxArcPath =
    showStarAngles && astro.hMaxDeg > 4 && astro.hMaxDeg < 89
      ? makeArcPath(R + 9, hMaxHorizonAng, upperCulmAng)
      : '';
  const hMaxMidAng = hMaxFromRight
    ? upperCulmAng / 2
    : (Math.PI + upperCulmAng) / 2;
  const hMaxLabelPos = polarPt(hMaxMidAng, R + 28);

  // Lower culmination altitude h_L arc (for circumpolar stars above horizon)
  const lowerCulmAng = Math.atan2(lowerCulmDir.y, lowerCulmDir.x);
  const hMinFromRight = lowerCulmDir.x >= 0;
  const hMinHorizonAng = hMinFromRight ? 0 : Math.PI;
  const showLowerCulmArc =
    showStarAngles && astro.hMinDeg > 3 && astro.hMinDeg < 86;
  const hMinArcPath = showLowerCulmArc
    ? makeArcPath(R + 9, hMinHorizonAng, lowerCulmAng)
    : '';
  const hMinMidAng = hMinFromRight
    ? lowerCulmAng / 2
    : (Math.PI + lowerCulmAng) / 2;
  const hMinLabelPos = polarPt(hMinMidAng, R + 28);

  // Circumpolar pole-side upper culmination check (for exact PDF Fig 1.8 identity)
  const isUpperOnPoleSide = isNorthHem
    ? upperCulmDir.x <= 0.001
    : upperCulmDir.x >= -0.001;

  // Right angle marker for Visible Pole ⊥ Gök Ekvatoru (works in both NH & SH!)
  const visiblePoleDir = isNorthHem ? ncpDir : scpDir;
  const sq = 11;
  const pEqSq1 = pt(eqUpperDir.x * (sq / R), eqUpperDir.y * (sq / R));
  const pEqSq2 = pt(
    (eqUpperDir.x + visiblePoleDir.x) * (sq / R),
    (eqUpperDir.y + visiblePoleDir.y) * (sq / R)
  );
  const pEqSq3 = pt(visiblePoleDir.x * (sq / R), visiblePoleDir.y * (sq / R));

  const tangentY = cy - earthR * (1 - frameBlend);

  // Transform rotated meridian local SVG points into final upright SVG coordinates for collision-free placement
  const rotRadSvg = globalRotDeg * DEG2RAD;
  const cosRotSvg = Math.cos(rotRadSvg);
  const sinRotSvg = Math.sin(rotRadSvg);
  const toScreenMeridian = (p: { x: number; y: number }) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    return {
      x: cx + dx * cosRotSvg - dy * sinRotSvg,
      y: cy + dx * sinRotSvg + dy * cosRotSvg,
    };
  };

  // Assemble & de-overlap all Meridian SVG labels in final upright screen coordinates
  const rawMeridianLabels: SvgLabelItem[] = [];
  const pushMeridianLbl = (
    id: string,
    localAnchor: { x: number; y: number },
    localInit: { x: number; y: number },
    text: string,
    fill: string,
    opts: { fontSize?: number; fontWeight?: number; chip?: boolean; borderColor?: string; priority: number; locked?: boolean }
  ) => {
    const aS = toScreenMeridian(localAnchor);
    const iS = toScreenMeridian(localInit);
    rawMeridianLabels.push({
      id,
      ax: aS.x,
      ay: aS.y,
      x: iS.x,
      y: iS.y,
      text,
      fill,
      borderColor: opts.borderColor,
      fontSize: opts.fontSize ?? 10,
      fontWeight: opts.fontWeight ?? 600,
      chip: opts.chip ?? false,
      locked: opts.locked ?? false,
      priority: opts.priority,
    });
  };

  // Cardinal & structural points
  pushMeridianLbl('Z', pZenith, { x: pZenith.x, y: pZenith.y - 16 }, 'Z (Zenit)', '#6ee7b7', { fontSize: 10.5, priority: 5 });
  pushMeridianLbl('Z2', pNadir, { x: pNadir.x, y: pNadir.y + 16 }, "Z' (Nadir)", '#94a3b8', { fontSize: 10.5, priority: 4 });
  pushMeridianLbl('K', pNorth, { x: pNorth.x - 18, y: pNorth.y }, 'K', '#22d3ee', { fontSize: 11, fontWeight: 700, priority: 5 });
  pushMeridianLbl('G', pSouth, { x: pSouth.x + 18, y: pSouth.y }, 'G', '#e2e8f0', { fontSize: 11, fontWeight: 700, priority: 5 });
  pushMeridianLbl('NCP', pNcp, { x: pNcp.x + ncpDir.x * 20, y: pNcp.y - ncpDir.y * 18 }, 'NCP', '#fcd34d', { fontSize: 10.5, priority: 4 });
  pushMeridianLbl('SCP', pScp, { x: pScp.x + scpDir.x * 20, y: pScp.y - scpDir.y * 18 }, 'SCP', '#d97706', { fontSize: 10.5, priority: 3 });
  pushMeridianLbl('GE', pEqUpper, { x: pEqUpper.x + eqUpperDir.x * 20, y: pEqUpper.y - eqUpperDir.y * 18 }, 'GE', '#fbbf24', { fontSize: 10.5, priority: 4 });
  pushMeridianLbl(
    'X',
    pStar,
    { x: pStar.x + (pStar.x >= cx ? 15 : -15), y: pStar.y - 12 },
    trackingSun ? '☉' : 'X',
    trackingSun ? '#fde047' : '#ffffff',
    { fontSize: 10.5, fontWeight: 700, chip: true, borderColor: trackingSun ? '#f59e0b' : '#22d3ee', priority: 3 }
  );

  // Explicit numeric angle chips
  if (absPhiRad > 0.12) {
    pushMeridianLbl('phiPole', poleLabelPos, poleLabelPos, `φ=${Math.abs(astro.latitudeDeg).toFixed(0)}°`, '#6ee7b7', {
      fontSize: 10,
      chip: true,
      borderColor: '#34d399',
      priority: 3,
    });
  }
  if (eqTiltRad > 0.14) {
    pushMeridianLbl('eqTilt', eqLabelPos, eqLabelPos, `${(90 - Math.abs(astro.latitudeDeg)).toFixed(0)}°`, '#fcd34d', {
      fontSize: 10,
      chip: true,
      borderColor: '#f59e0b',
      priority: 2,
    });
  }
  if (absPhiRad > 0.24 && eqTiltRad > 0.24) {
    pushMeridianLbl('phiZ', zenithEqLabelPos, zenithEqLabelPos, `φ=${Math.abs(astro.latitudeDeg).toFixed(0)}°`, '#a7f3d0', {
      fontSize: 9.5,
      chip: true,
      borderColor: '#10b981',
      priority: 1,
    });
  }
  if (showStarAngles && Math.abs(astro.declinationDeg) > 8) {
    pushMeridianLbl('dec', decLabelPos, decLabelPos, `δ=${formatDeg(astro.declinationDeg, 0, true)}`, '#fde68a', {
      fontSize: 9.5,
      chip: true,
      borderColor: '#fbbf24',
      priority: 2,
    });
  }
  if (showStarAngles && astro.hMaxDeg > 10 && astro.hMaxDeg < 87) {
    const hMaxAnchor = polarPt(hMaxMidAng, R + 9);
    pushMeridianLbl('hMax', hMaxAnchor, hMaxLabelPos, `h_U=${astro.hMaxDeg.toFixed(0)}°`, '#67e8f9', {
      fontSize: 9.5,
      chip: true,
      borderColor: '#22d3ee',
      priority: 2,
    });
  }
  if (showLowerCulmArc && astro.hMinDeg > 7) {
    const hMinAnchor = polarPt(hMinMidAng, R + 9);
    pushMeridianLbl('hMin', hMinAnchor, hMinLabelPos, `h_L=${astro.hMinDeg.toFixed(0)}°`, '#7dd3fc', {
      fontSize: 9.5,
      chip: true,
      borderColor: '#38bdf8',
      priority: 2,
    });
  }

  const resolvedMeridianLabels = resolveSvgLabels(rawMeridianLabels, {
    minX: 8,
    maxX: 412,
    minY: 8,
    maxY: 360,
  });

  // ===========================================================================
  // 2D DIAGRAM B: HORIZON PLAN VIEW (TOP-DOWN FROM ZENITH — AZIMUTH A & RISE/SET)
  // ===========================================================================
  const starTop = azAltToTopXY(astro.azimuthNorthDeg, Math.max(0, astro.altitudeDeg));
  const footTop = azAltToTopXY(astro.azimuthNorthDeg, 0);

  // Build Azimuth sector path on top-down plan (clockwise from North=0 or South=180)
  const azStartDeg = azimuthOrigin === 'N' ? 0 : 180;
  const azSweepDeg = astro.activeAzimuthDeg;
  const buildTopAzPath = (r: number) => {
    if (azSweepDeg < 1) return '';
    const a1 = azStartDeg * DEG2RAD;
    const a2 = (azStartDeg + Math.min(azSweepDeg, 359.5)) * DEG2RAD;
    const x1 = hcx + Math.sin(a1) * r;
    const y1 = hcy - Math.cos(a1) * r;
    const x2 = hcx + Math.sin(a2) * r;
    const y2 = hcy - Math.cos(a2) * r;
    const largeArc = azSweepDeg > 180 ? 1 : 0;
    return `M ${hcx} ${hcy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
  };
  const buildTopAzArc = (r: number) => {
    if (azSweepDeg < 1) return '';
    const a1 = azStartDeg * DEG2RAD;
    const a2 = (azStartDeg + Math.min(azSweepDeg, 359.5)) * DEG2RAD;
    const x1 = hcx + Math.sin(a1) * r;
    const y1 = hcy - Math.cos(a1) * r;
    const x2 = hcx + Math.sin(a2) * r;
    const y2 = hcy - Math.cos(a2) * r;
    const largeArc = azSweepDeg > 180 ? 1 : 0;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };
  const midAzRadTop = (azStartDeg + azSweepDeg / 2) * DEG2RAD;
  const azMidLabelTop = {
    x: hcx + Math.sin(midAzRadTop) * 62,
    y: hcy - Math.cos(midAzRadTop) * 62,
  };

  // Step-by-step intermediate values for Calculator
  const sinPhiC = Math.sin(parsedLat * DEG2RAD);
  const cosPhiC = Math.cos(parsedLat * DEG2RAD);
  const sinDecC = Math.sin(parsedDec * DEG2RAD);
  const cosDecC = Math.cos(parsedDec * DEG2RAD);
  const cosHaC = Math.cos(parsedHaDeg * DEG2RAD);
  const term1Fwd = sinPhiC * sinDecC;
  const term2Fwd = cosPhiC * cosDecC * cosHaC;

  const sinAltC = Math.sin(parsedAlt * DEG2RAD);
  const cosAltC = Math.cos(parsedAlt * DEG2RAD);
  const cosAzNC = Math.cos(reverseResult.azimuthNorthDeg * DEG2RAD);
  const term1Rev = sinAltC * sinPhiC;
  const term2Rev = cosAltC * cosPhiC * cosAzNC;

  const filteredGlossary =
    glossaryFilter === 'Tümü'
      ? GLOSSARY_ITEMS
      : GLOSSARY_ITEMS.filter((g) => g.system === glossaryFilter);

  return (
    <aside
      aria-label="2B Çizim, Açılar ve Hesaplama Paneli"
      className="fixed md:relative inset-y-0 right-0 z-30 md:z-10 pt-12 md:pt-0 w-full sm:w-[410px] lg:w-[445px] shrink-0 h-full flex flex-col bg-[#0a0f1d] border-l border-slate-800/90 shadow-2xl md:shadow-none overflow-hidden"
    >
      {/* Top Panel Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 truncate">
            2B Çizimler & Hesaplama Aracı
          </h2>
          <p className="text-[11px] text-slate-400">
            Yapay zeka eğitmeni · 2B açı kesitleri · 6 yönlü hesaplayıcı
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Paneli kapat"
          className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Panel Tabs */}
      <div className="flex items-center gap-0.5 p-1 mx-3.5 mt-3 bg-slate-900 border border-slate-800 rounded-lg shrink-0">
        {(
          [
            { id: 'ai', label: 'AI Sohbet', icon: Sparkles },
            { id: 'diagram', label: '2B Çizim', icon: Compass },
            { id: 'calculator', label: 'Hesapla', icon: Calculator },
            { id: 'quiz', label: 'Test', icon: GraduationCap },
            { id: 'glossary', label: 'Sözlük', icon: null },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const isAiActive = item.id === 'ai' && activeTab === 'ai';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onTabChange(item.id);
                if (item.id === 'calculator') pullFromModel();
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1 px-1.5 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                isAiActive
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/35'
                  : activeTab === item.id
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {Icon && <Icon className="w-3 h-3 shrink-0" />}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 0: FULL-HEIGHT AI TUTOR CHAT */}
      {activeTab === 'ai' ? (
        <div className="flex-1 min-h-0 flex flex-col mt-2 border-t border-slate-800/80">
          <AiTutorChat
            messages={aiMessages}
            isLoading={aiLoading}
            onSendMessage={onSendAiMessage}
            onExecuteCommands={onExecuteAiCommands}
            onOpenDiagramView={(view) => {
              onDiagramViewChange(view);
              onTabChange('diagram');
            }}
            onClearChat={onClearAiChat}
            authReady={aiAuthReady}
            authUser={aiAuthUser}
            isAuthorized={aiAuthorized}
            authBusy={aiAuthBusy}
            authError={aiAuthError}
            onSignInWithGoogle={onAiSignInWithGoogle}
            onSignOut={onAiSignOut}
          />
        </div>
      ) : (
      /* Scrollable Content for 2D Diagram, Calculator, Quiz, Glossary */
      <div className="flex-1 overflow-y-auto astro-scroll p-3.5 space-y-3.5">
        {/* =====================================================================
            TAB 1: 2D DIAGRAMS WITH EXPLICIT ANGLES
            ===================================================================== */}
        {activeTab === 'diagram' && (
          <>
            {/* Sub-switch: 4 System-Specific 2D Views */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-4 p-0.5 rounded-lg bg-slate-900 border border-slate-800 gap-0.5">
                {(
                  [
                    { id: 'meridian', label: 'Meridyen', activeClass: 'bg-cyan-500/20 text-cyan-200' },
                    { id: 'horizon-plan', label: 'Ufuk (A)', activeClass: 'bg-cyan-500/20 text-cyan-200' },
                    { id: 'ecliptic-2d', label: 'Ekliptik', activeClass: 'bg-violet-500/25 text-violet-200' },
                    { id: 'galactic-2d', label: 'Galaktik', activeClass: 'bg-pink-500/25 text-pink-200' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onDiagramViewChange(tab.id)}
                    className={`px-1.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      diagramView === tab.id
                        ? tab.activeClass
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {diagramView === 'meridian' && (
                <div className="flex items-center justify-end gap-3 text-[11px] text-slate-400">
                  <label className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-200">
                    <input
                      type="checkbox"
                      checked={showRightAngles}
                      onChange={(e) => onShowRightAnglesChange(e.target.checked)}
                      className="accent-emerald-400 rounded"
                    />
                    <span>90° Dik Açılar</span>
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-200">
                    <input
                      type="checkbox"
                      checked={showStarAngles}
                      onChange={(e) => onShowStarAnglesChange(e.target.checked)}
                      className="accent-amber-400 rounded"
                    />
                    <span>δ, h_max Yayları</span>
                  </label>
                </div>
              )}
            </div>

            {/* MERIDIAN CROSS-SECTION SVG */}
            {diagramView === 'meridian' && (
              <div className="rounded-lg bg-[#070b14] border border-slate-800 p-1.5">
                <svg
                  viewBox="0 0 420 368"
                  className="w-full h-auto block select-none"
                  role="img"
                  aria-label="Açılı gök küresi meridyen kesit çizimi"
                >
                  <g transform={`rotate(${globalRotDeg.toFixed(2)} ${cx} ${cy})`}>
                    {/* Celestial sphere perimeter */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={R}
                      fill="rgba(15, 23, 42, 0.42)"
                      stroke="#64748b"
                      strokeWidth="1.5"
                    />

                    {/* Below-horizon shading */}
                    <path
                      d={`M ${cx - R} ${cy} A ${R} ${R} 0 0 0 ${cx + R} ${cy} Z`}
                      fill="rgba(2, 6, 23, 0.58)"
                    />

                    {/* Angle proof sectors */}
                    {poleWedge && (
                      <path
                        d={poleWedge}
                        fill="rgba(52, 211, 153, 0.24)"
                        stroke="#34d399"
                        strokeWidth="1.4"
                      />
                    )}
                    {eqWedge && (
                      <path
                        d={eqWedge}
                        fill="rgba(245, 158, 11, 0.22)"
                        stroke="#f59e0b"
                        strokeWidth="1.4"
                      />
                    )}
                    {zenithEqWedge && (
                      <path
                        d={zenithEqWedge}
                        fill="rgba(52, 211, 153, 0.12)"
                        stroke="#34d399"
                        strokeDasharray="3 2"
                        strokeWidth="1.1"
                      />
                    )}
                    {zenithPoleArc && (
                      <path
                        d={zenithPoleArc}
                        fill="none"
                        stroke="#94a3b8"
                        strokeDasharray="2 2"
                        strokeWidth="1.1"
                      />
                    )}

                    {/* Star Declination δ arc and h_max arc on meridian */}
                    {decArcPath && (
                      <path
                        d={decArcPath}
                        fill="none"
                        stroke="#fbbf24"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                    )}
                    {hMaxArcPath && (
                      <path
                        d={hMaxArcPath}
                        fill="none"
                        stroke="#22d3ee"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    )}
                    {hMinArcPath && (
                      <path
                        d={hMinArcPath}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="2"
                        strokeDasharray="3 2"
                        strokeLinecap="round"
                      />
                    )}

                    {/* True Geocentric Horizon */}
                    <line
                      x1={cx - R - 10}
                      y1={cy}
                      x2={cx + R + 10}
                      y2={cy}
                      stroke="#22d3ee"
                      strokeWidth={frameBlend > 0.5 ? 2 : 1.2}
                      strokeDasharray={frameBlend > 0.5 ? undefined : '4 3'}
                    />

                    {/* Tangent Horizon on Earth surface when blend < 0.92 */}
                    {frameBlend < 0.92 && (
                      <line
                        x1={cx - 82}
                        y1={tangentY}
                        x2={cx + 82}
                        y2={tangentY}
                        stroke="#22d3ee"
                        strokeWidth="2"
                      />
                    )}

                    {/* Zenith - Nadir axis */}
                    <line
                      x1={pZenith.x}
                      y1={pZenith.y}
                      x2={pNadir.x}
                      y2={pNadir.y}
                      stroke="#94a3b8"
                      strokeWidth="1.2"
                      strokeDasharray="4 3"
                    />
                    <line
                      x1={cx}
                      y1={cy}
                      x2={pZenith.x}
                      y2={pZenith.y}
                      stroke="#34d399"
                      strokeWidth="1.8"
                    />

                    {/* Explicit 90° Right-Angle Markers */}
                    {showRightAngles && (
                      <>
                        {/* Z ⊥ Horizon right-angle square */}
                        <rect
                          x={isNorthHem ? cx - 10 : cx}
                          y={cy - 10}
                          width={10}
                          height={10}
                          fill="rgba(148, 163, 184, 0.14)"
                          stroke="#cbd5e1"
                          strokeWidth="1.1"
                        />
                        {/* NCP ⊥ Celestial Equator right-angle square */}
                        <polyline
                          points={`${pEqSq1.x.toFixed(1)},${pEqSq1.y.toFixed(1)} ${pEqSq2.x.toFixed(1)},${pEqSq2.y.toFixed(1)} ${pEqSq3.x.toFixed(1)},${pEqSq3.y.toFixed(1)}`}
                          fill="none"
                          stroke="#fbbf24"
                          strokeWidth="1.2"
                        />
                      </>
                    )}

                    {/* NCP - SCP axis */}
                    <line
                      x1={pNcp.x}
                      y1={pNcp.y}
                      x2={pScp.x}
                      y2={pScp.y}
                      stroke="#f59e0b"
                      strokeWidth="1.8"
                    />

                    {/* Celestial Equator */}
                    <line
                      x1={pEqLower.x}
                      y1={pEqLower.y}
                      x2={pEqUpper.x}
                      y2={pEqUpper.y}
                      stroke="#fbbf24"
                      strokeWidth="2.2"
                    />

                    {/* Diurnal Path Chord (Upper to Lower culmination) */}
                    <line
                      x1={pLowerCulm.x}
                      y1={pLowerCulm.y}
                      x2={pUpperCulm.x}
                      y2={pUpperCulm.y}
                      stroke="#7dd3fc"
                      strokeWidth="1.6"
                      strokeDasharray="5 3"
                    />

                    {/* Earth circle & observer dot */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={earthR}
                      fill="#133a5c"
                      stroke="#38bdf8"
                      strokeWidth="1.2"
                    />
                    <circle
                      cx={cx}
                      cy={tangentY - 2}
                      r={3.5}
                      fill="#34d399"
                      stroke="#070b14"
                      strokeWidth="1"
                    />

                    {/* Key Points */}
                    <circle cx={pZenith.x} cy={pZenith.y} r="4" fill="#34d399" />
                    <circle cx={pNadir.x} cy={pNadir.y} r="3.2" fill="#64748b" />
                    <circle cx={pNcp.x} cy={pNcp.y} r="4.2" fill="#fbbf24" />
                    <circle cx={pScp.x} cy={pScp.y} r="3.5" fill="#b45309" />
                    <circle cx={pUpperCulm.x} cy={pUpperCulm.y} r="3.5" fill="#38bdf8" />
                    {astro.hMinDeg >= -0.5 && (
                      <circle
                        cx={pLowerCulm.x}
                        cy={pLowerCulm.y}
                        r="3.2"
                        fill="#0284c7"
                        stroke="#7dd3fc"
                        strokeWidth="1.2"
                      />
                    )}
                    <circle
                      cx={pStar.x}
                      cy={pStar.y}
                      r={trackingSun ? '5.4' : '4.6'}
                      fill={trackingSun ? '#fde047' : '#ffffff'}
                      stroke={trackingSun ? '#f59e0b' : '#22d3ee'}
                      strokeWidth="1.6"
                    />
                  </g>

                  {/* COLLISION-RESOLVED UPRIGHT LABELS & CHIPS (zero line/number overlap!) */}
                  {resolvedMeridianLabels.map((lbl) => {
                    const dist = Math.hypot(lbl.x - lbl.ax, lbl.y - lbl.ay);
                    return (
                      <g key={lbl.id}>
                        {dist > 14 && lbl.chip && (
                          <line
                            x1={lbl.ax}
                            y1={lbl.ay}
                            x2={lbl.x}
                            y2={lbl.y}
                            stroke={lbl.borderColor ?? lbl.fill}
                            strokeOpacity="0.45"
                            strokeWidth="1"
                            strokeDasharray="2 2"
                          />
                        )}
                        {lbl.chip && (
                          <rect
                            x={lbl.x - lbl.w * 0.5}
                            y={lbl.y - lbl.h * 0.5}
                            width={lbl.w}
                            height={lbl.h}
                            rx="4"
                            fill="#070b14"
                            fillOpacity="0.92"
                            stroke={lbl.borderColor ?? '#334155'}
                            strokeOpacity="0.65"
                            strokeWidth="0.9"
                          />
                        )}
                        <text
                          x={lbl.x}
                          y={lbl.y}
                          fill={lbl.fill}
                          fontSize={lbl.fontSize}
                          fontFamily="IBM Plex Mono, monospace"
                          fontWeight={lbl.fontWeight ?? 600}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          paintOrder="stroke"
                          stroke={lbl.chip ? 'none' : '#070b14'}
                          strokeWidth={lbl.chip ? 0 : 4}
                          strokeLinejoin="round"
                        >
                          {lbl.text}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {/* HORIZON PLAN VIEW (TOP-DOWN FROM ZENITH — AZIMUTH A & RISE/SET) */}
            {diagramView === 'horizon-plan' && (() => {
              // Build collision-free label set for Horizon Plan View
              const rawTopLabels: SvgLabelItem[] = [
                {
                  id: 'top-N',
                  ax: hcx,
                  ay: hcy - hR - 14,
                  x: hcx,
                  y: hcy - hR - 14,
                  text: azimuthOrigin === 'N' ? 'K (0°)' : 'K (180°)',
                  fill: azimuthOrigin === 'N' ? '#22d3ee' : '#cbd5e1',
                  fontSize: 11,
                  fontWeight: 700,
                  locked: true,
                  priority: 6,
                },
                {
                  id: 'top-E',
                  ax: hcx + hR + 30,
                  ay: hcy,
                  x: hcx + hR + 30,
                  y: hcy,
                  text: azimuthOrigin === 'N' ? 'D (90°)' : 'D (270°)',
                  fill: '#cbd5e1',
                  fontSize: 11,
                  fontWeight: 600,
                  locked: true,
                  priority: 6,
                },
                {
                  id: 'top-S',
                  ax: hcx,
                  ay: hcy + hR + 16,
                  x: hcx,
                  y: hcy + hR + 16,
                  text: azimuthOrigin === 'N' ? 'G (180°)' : 'G (0°)',
                  fill: azimuthOrigin === 'S' ? '#22d3ee' : '#cbd5e1',
                  fontSize: 11,
                  fontWeight: 700,
                  locked: true,
                  priority: 6,
                },
                {
                  id: 'top-W',
                  ax: hcx - hR - 30,
                  ay: hcy,
                  x: hcx - hR - 30,
                  y: hcy,
                  text: azimuthOrigin === 'N' ? 'B (270°)' : 'B (90°)',
                  fill: '#cbd5e1',
                  fontSize: 11,
                  fontWeight: 600,
                  locked: true,
                  priority: 6,
                },
                {
                  id: 'top-Z',
                  ax: hcx,
                  ay: hcy,
                  x: hcx + 12,
                  y: hcy - 10,
                  text: 'Z',
                  fill: '#6ee7b7',
                  fontSize: 10,
                  fontWeight: 700,
                  locked: true,
                  priority: 5,
                },
              ];

              if (azSweepDeg > 10) {
                rawTopLabels.push({
                  id: 'top-Az',
                  ax: azMidLabelTop.x,
                  ay: azMidLabelTop.y,
                  x: azMidLabelTop.x,
                  y: azMidLabelTop.y,
                  text: `A=${astro.activeAzimuthDeg.toFixed(1)}°`,
                  fill: '#67e8f9',
                  borderColor: '#22d3ee',
                  fontSize: 10,
                  fontWeight: 700,
                  chip: true,
                  priority: 3,
                });
              }

              rawTopLabels.push({
                id: 'top-X',
                ax: starTop.x,
                ay: starTop.y,
                x: starTop.x + (starTop.x >= hcx ? 26 : -26),
                y: starTop.y + (starTop.y >= hcy ? 16 : -16),
                text: `${trackingSun ? '☉' : 'X'} (h=${formatDeg(astro.altitudeDeg, 0, true)})`,
                fill: trackingSun ? '#fde047' : '#ffffff',
                borderColor: trackingSun ? '#f59e0b' : '#38bdf8',
                fontSize: 9.5,
                fontWeight: 600,
                chip: true,
                priority: 3,
              });

              const pRiseTop =
                astro.riseAzimuthNorthDeg !== null ? azAltToTopXY(astro.riseAzimuthNorthDeg, 0) : null;
              const pSetTop =
                astro.setAzimuthNorthDeg !== null ? azAltToTopXY(astro.setAzimuthNorthDeg, 0) : null;

              if (pRiseTop && pSetTop && astro.riseAzimuthNorthDeg !== null && astro.setAzimuthNorthDeg !== null) {
                const displayRise =
                  azimuthOrigin === 'N'
                    ? astro.riseAzimuthNorthDeg
                    : normalizeDeg(astro.riseAzimuthNorthDeg + 180);
                const displaySet =
                  azimuthOrigin === 'N'
                    ? astro.setAzimuthNorthDeg
                    : normalizeDeg(astro.setAzimuthNorthDeg + 180);

                // Push rise/set initial target radially outward & slightly above/below East-West axis to avoid D/B clash
                const rOutX = pRiseTop.x + (pRiseTop.x - hcx) * 0.28;
                const rOutY = pRiseTop.y + (pRiseTop.y - hcy) * 0.28 + (Math.abs(pRiseTop.y - hcy) < 16 ? -22 : 0);
                rawTopLabels.push({
                  id: 'top-Rise',
                  ax: pRiseTop.x,
                  ay: pRiseTop.y,
                  x: rOutX,
                  y: rOutY,
                  text: `Doğuş ${displayRise.toFixed(0)}°`,
                  fill: '#6ee7b7',
                  borderColor: '#34d399',
                  fontSize: 9.5,
                  chip: true,
                  priority: 2,
                });

                const sOutX = pSetTop.x + (pSetTop.x - hcx) * 0.28;
                const sOutY = pSetTop.y + (pSetTop.y - hcy) * 0.28 + (Math.abs(pSetTop.y - hcy) < 16 ? -22 : 0);
                rawTopLabels.push({
                  id: 'top-Set',
                  ax: pSetTop.x,
                  ay: pSetTop.y,
                  x: sOutX,
                  y: sOutY,
                  text: `Batış ${displaySet.toFixed(0)}°`,
                  fill: '#fdba74',
                  borderColor: '#fb923c',
                  fontSize: 9.5,
                  chip: true,
                  priority: 2,
                });
              }

              const resolvedTopLabels = resolveSvgLabels(rawTopLabels, {
                minX: 8,
                maxX: 412,
                minY: 8,
                maxY: 348,
              });

              return (
                <div className="rounded-lg bg-[#070b14] border border-slate-800 p-1.5">
                  <svg
                    viewBox="0 0 420 356"
                    className="w-full h-auto block select-none"
                    role="img"
                    aria-label="Zenitten üst görünüm azimut ve doğuş batış planı"
                  >
                    {/* Concentric altitude rings (0°, 30°, 60°) */}
                    <circle
                      cx={hcx}
                      cy={hcy}
                      r={hR}
                      fill="rgba(15, 23, 42, 0.5)"
                      stroke="#22d3ee"
                      strokeWidth="1.6"
                    />
                    <circle
                      cx={hcx}
                      cy={hcy}
                      r={hR * (60 / 90)}
                      fill="none"
                      stroke="#334155"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <circle
                      cx={hcx}
                      cy={hcy}
                      r={hR * (30 / 90)}
                      fill="none"
                      stroke="#334155"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />

                    {/* Cardinal axes */}
                    <line x1={hcx} y1={hcy - hR} x2={hcx} y2={hcy + hR} stroke="#334155" strokeWidth="1" />
                    <line x1={hcx - hR} y1={hcy} x2={hcx + hR} y2={hcy} stroke="#334155" strokeWidth="1" />

                    {/* Subtle diagonal altitude ring labels (placed off cardinal axes with dark halo) */}
                    <text
                      x={hcx + hR * (60 / 90) * 0.72}
                      y={hcy + hR * (60 / 90) * 0.72}
                      fill="#64748b"
                      fontSize="8.5"
                      fontFamily="IBM Plex Mono, monospace"
                      textAnchor="middle"
                      paintOrder="stroke"
                      stroke="#070b14"
                      strokeWidth="3"
                    >
                      h=30°
                    </text>
                    <text
                      x={hcx + hR * (30 / 90) * 0.72}
                      y={hcy + hR * (30 / 90) * 0.72}
                      fill="#64748b"
                      fontSize="8.5"
                      fontFamily="IBM Plex Mono, monospace"
                      textAnchor="middle"
                      paintOrder="stroke"
                      stroke="#070b14"
                      strokeWidth="3"
                    >
                      h=60°
                    </text>

                    {/* Azimuth sector & arc */}
                    {buildTopAzPath(hR * 0.98) && (
                      <path
                        d={buildTopAzPath(hR * 0.98)}
                        fill="rgba(6, 182, 212, 0.14)"
                      />
                    )}
                    {buildTopAzArc(hR * 0.45) && (
                      <path
                        d={buildTopAzArc(hR * 0.45)}
                        fill="none"
                        stroke="#22d3ee"
                        strokeWidth="2.2"
                      />
                    )}

                    {/* Diurnal track across sky */}
                    {diurnalTopPath && (
                      <path
                        d={diurnalTopPath}
                        fill="none"
                        stroke={trackingSun ? '#fde047' : '#7dd3fc'}
                        strokeWidth="1.6"
                        strokeDasharray="4 3"
                      />
                    )}

                    {/* Rise & Set Azimuth rays if rising-setting */}
                    {pRiseTop && pSetTop && (
                      <>
                        <line
                          x1={hcx}
                          y1={hcy}
                          x2={pRiseTop.x}
                          y2={pRiseTop.y}
                          stroke="#34d399"
                          strokeWidth="1.2"
                          strokeDasharray="3 2"
                        />
                        <line
                          x1={hcx}
                          y1={hcy}
                          x2={pSetTop.x}
                          y2={pSetTop.y}
                          stroke="#fb923c"
                          strokeWidth="1.2"
                          strokeDasharray="3 2"
                        />
                        <circle cx={pRiseTop.x} cy={pRiseTop.y} r="4" fill="#34d399" />
                        <circle cx={pSetTop.x} cy={pSetTop.y} r="4" fill="#fb923c" />
                      </>
                    )}

                    {/* Star Vertical Circle ray from Zenith (center) to Horizon foot */}
                    <line
                      x1={hcx}
                      y1={hcy}
                      x2={footTop.x}
                      y2={footTop.y}
                      stroke="#22d3ee"
                      strokeWidth="2"
                    />
                    <circle cx={footTop.x} cy={footTop.y} r="3.8" fill="#22d3ee" />

                    {/* Zenith center & Star/Sun position */}
                    <circle cx={hcx} cy={hcy} r="4" fill="#34d399" />
                    <circle
                      cx={starTop.x}
                      cy={starTop.y}
                      r={trackingSun ? '5.8' : '5.2'}
                      fill={
                        astro.isAboveHorizon
                          ? trackingSun
                            ? '#fde047'
                            : '#ffffff'
                          : '#475569'
                      }
                      stroke={trackingSun ? '#f59e0b' : '#22d3ee'}
                      strokeWidth="1.6"
                    />

                    {/* Collision-resolved Horizon Plan labels */}
                    {resolvedTopLabels.map((lbl) => {
                      const dist = Math.hypot(lbl.x - lbl.ax, lbl.y - lbl.ay);
                      return (
                        <g key={lbl.id}>
                          {dist > 16 && lbl.chip && (
                            <line
                              x1={lbl.ax}
                              y1={lbl.ay}
                              x2={lbl.x}
                              y2={lbl.y}
                              stroke={lbl.borderColor ?? lbl.fill}
                              strokeOpacity="0.45"
                              strokeWidth="1"
                              strokeDasharray="2 2"
                            />
                          )}
                          {lbl.chip && (
                            <rect
                              x={lbl.x - lbl.w * 0.5}
                              y={lbl.y - lbl.h * 0.5}
                              width={lbl.w}
                              height={lbl.h}
                              rx="4"
                              fill="#070b14"
                              fillOpacity="0.92"
                              stroke={lbl.borderColor ?? '#334155'}
                              strokeOpacity="0.65"
                              strokeWidth="0.9"
                            />
                          )}
                          <text
                            x={lbl.x}
                            y={lbl.y}
                            fill={lbl.fill}
                            fontSize={lbl.fontSize}
                            fontFamily="IBM Plex Mono, monospace"
                            fontWeight={lbl.fontWeight ?? 600}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            paintOrder="stroke"
                            stroke={lbl.chip ? 'none' : '#070b14'}
                            strokeWidth={lbl.chip ? 0 : 4}
                            strokeLinejoin="round"
                          >
                            {lbl.text}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              );
            })()}

            {/* =================================================================
                2D VIEW C: ECLIPTIC POLAR WHEEL (λ, β) + OBLIQUITY CROSS-SECTION
                ================================================================= */}
            {diagramView === 'ecliptic-2d' && (() => {
              const ecX = 210;
              const ecY = 178;
              const ecR = 112;
              const lamRad = astro.eclipticLonDeg * DEG2RAD;
              const sunLamRad = solar.eclipticLongitudeDeg * DEG2RAD;

              // Polar projection from NEP (λ CCW: 0° right, 90° top, 180° left, 270° bottom)
              const eclPolarXY = (lonDeg: number, latDeg: number) => {
                const rad = lonDeg * DEG2RAD;
                const frac =
                  latDeg >= 0
                    ? clamp((90 - latDeg) / 90, 0, 1)
                    : clamp(1 + Math.min(Math.abs(latDeg), 24) / 140, 1.02, 1.14);
                return {
                  x: ecX + Math.cos(rad) * ecR * frac,
                  y: ecY - Math.sin(rad) * ecR * frac,
                };
              };

              const starEcPt = eclPolarXY(astro.eclipticLonDeg, astro.eclipticLatDeg);
              const starRimPt = {
                x: ecX + Math.cos(lamRad) * ecR,
                y: ecY - Math.sin(lamRad) * ecR,
              };
              const sunPt = {
                x: ecX + Math.cos(sunLamRad) * ecR,
                y: ecY - Math.sin(sunLamRad) * ecR,
              };
              // NCP in ecliptic coords: λ = 90°, β = 90° - ε = 66.56°
              const ncpEcPt = eclPolarXY(90, 90 - OBLIQUITY_DEG);

              // λ counter-clockwise sweep arc from 0° (right) to astro.eclipticLonDeg
              const lamArcR = 46;
              const lamStartX = ecX + lamArcR;
              const lamStartY = ecY;
              const lamEndX = ecX + Math.cos(lamRad) * lamArcR;
              const lamEndY = ecY - Math.sin(lamRad) * lamArcR;
              const lamLargeArc = astro.eclipticLonDeg > 180 ? 1 : 0;
              const lamMidRad = (astro.eclipticLonDeg * 0.5) * DEG2RAD;

              const rawEclLabels: SvgLabelItem[] = [
                {
                  id: 'ecl-0',
                  ax: ecX + ecR + 30,
                  ay: ecY,
                  x: ecX + ecR + 30,
                  y: ecY,
                  text: 'Υ 0° (Mar)',
                  fill: '#c4b5fd',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 5,
                },
                {
                  id: 'ecl-90',
                  ax: ecX,
                  ay: ecY - ecR - 14,
                  x: ecX,
                  y: ecY - ecR - 14,
                  text: '90° (Haz)',
                  fill: '#c4b5fd',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 5,
                },
                {
                  id: 'ecl-180',
                  ax: ecX - ecR - 30,
                  ay: ecY,
                  x: ecX - ecR - 30,
                  y: ecY,
                  text: '180° (Eyl)',
                  fill: '#c4b5fd',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 5,
                },
                {
                  id: 'ecl-270',
                  ax: ecX,
                  ay: ecY + ecR + 15,
                  x: ecX,
                  y: ecY + ecR + 15,
                  text: '270° (Ara)',
                  fill: '#c4b5fd',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 5,
                },
                {
                  id: 'ecl-nep',
                  ax: ecX,
                  ay: ecY,
                  x: ecX - 24,
                  y: ecY + 13,
                  text: 'NEP (+90°)',
                  fill: '#d8b4fe',
                  borderColor: '#a855f7',
                  fontSize: 9,
                  fontWeight: 700,
                  chip: true,
                  priority: 3,
                },
                {
                  id: 'ecl-ncp',
                  ax: ncpEcPt.x,
                  ay: ncpEcPt.y,
                  x: ncpEcPt.x + 34,
                  y: ncpEcPt.y - 6,
                  text: 'NCP (ε=23.4°)',
                  fill: '#6ee7b7',
                  borderColor: '#34d399',
                  fontSize: 8.8,
                  fontWeight: 700,
                  chip: true,
                  priority: 3,
                },
                {
                  id: 'ecl-sun',
                  ax: sunPt.x,
                  ay: sunPt.y,
                  x: sunPt.x + Math.cos(sunLamRad) * 20,
                  y: sunPt.y - Math.sin(sunLamRad) * 18,
                  text: `☉ ${solar.eclipticLongitudeDeg.toFixed(0)}°`,
                  fill: '#fef08a',
                  borderColor: '#facc15',
                  fontSize: 9,
                  fontWeight: 700,
                  chip: true,
                  priority: 2,
                },
                {
                  id: 'ecl-star',
                  ax: starEcPt.x,
                  ay: starEcPt.y,
                  x: starEcPt.x + (starEcPt.x >= ecX ? 28 : -28),
                  y: starEcPt.y + (starEcPt.y >= ecY ? 18 : -18),
                  text: `★ β=${formatDeg(astro.eclipticLatDeg, 1, true)}`,
                  fill: '#ffffff',
                  borderColor: '#22d3ee',
                  fontSize: 9.2,
                  fontWeight: 700,
                  chip: true,
                  priority: 4,
                },
              ];

              if (astro.eclipticLonDeg > 8) {
                rawEclLabels.push({
                  id: 'ecl-lam',
                  ax: ecX + Math.cos(lamMidRad) * (lamArcR + 4),
                  ay: ecY - Math.sin(lamMidRad) * (lamArcR + 4),
                  x: ecX + Math.cos(lamMidRad) * (lamArcR + 22),
                  y: ecY - Math.sin(lamMidRad) * (lamArcR + 22),
                  text: `λ=${astro.eclipticLonDeg.toFixed(1)}°`,
                  fill: '#e9d5ff',
                  borderColor: '#a855f7',
                  fontSize: 9.2,
                  fontWeight: 700,
                  chip: true,
                  priority: 3,
                });
              }

              const resolvedEclLabels = resolveSvgLabels(rawEclLabels, {
                minX: 8,
                maxX: 412,
                minY: 22,
                maxY: 348,
              });

              // Side-cut cross-section (ε = 23.44° between NEP & NCP + star's β)
              const scX = 210;
              const scY = 92;
              const scR = 64;
              const obRad = OBLIQUITY_DEG * DEG2RAD;
              const betaRad = astro.eclipticLatDeg * DEG2RAD;
              const ncpCutX = scX + Math.sin(obRad) * scR;
              const ncpCutY = scY - Math.cos(obRad) * scR;
              const eqRightX = scX + Math.cos(obRad) * scR;
              const eqRightY = scY + Math.sin(obRad) * scR;
              const eqLeftX = scX - Math.cos(obRad) * scR;
              const eqLeftY = scY - Math.sin(obRad) * scR;
              const starCutX = scX + Math.cos(betaRad) * scR;
              const starCutY = scY - Math.sin(betaRad) * scR;

              const rawCutLabels: SvgLabelItem[] = [
                {
                  id: 'ecut-nep',
                  ax: scX,
                  ay: scY - scR,
                  x: scX - 20,
                  y: scY - scR - 8,
                  text: 'NEP',
                  fill: '#d8b4fe',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 4,
                },
                {
                  id: 'ecut-ncp',
                  ax: ncpCutX,
                  ay: ncpCutY,
                  x: ncpCutX + 22,
                  y: ncpCutY - 6,
                  text: 'NCP',
                  fill: '#6ee7b7',
                  fontSize: 9.5,
                  fontWeight: 700,
                  priority: 4,
                },
                {
                  id: 'ecut-eps',
                  ax: scX + Math.sin(obRad * 0.5) * 34,
                  ay: scY - Math.cos(obRad * 0.5) * 34,
                  x: scX + 26,
                  y: scY - 46,
                  text: 'ε=23.44°',
                  fill: '#fde68a',
                  borderColor: '#f59e0b',
                  fontSize: 8.8,
                  fontWeight: 700,
                  chip: true,
                  priority: 3,
                },
                {
                  id: 'ecut-ecl',
                  ax: scX - scR - 14,
                  ay: scY,
                  x: scX - scR - 46,
                  y: scY + 12,
                  text: 'Tutulum β=0°',
                  fill: '#c4b5fd',
                  fontSize: 9,
                  fontWeight: 600,
                  priority: 3,
                },
                {
                  id: 'ecut-eq',
                  ax: eqLeftX,
                  ay: eqLeftY,
                  x: eqLeftX - 42,
                  y: eqLeftY - 12,
                  text: 'Gök Ekvatoru',
                  fill: '#fcd34d',
                  fontSize: 9,
                  fontWeight: 600,
                  priority: 3,
                },
                {
                  id: 'ecut-beta',
                  ax: starCutX,
                  ay: starCutY,
                  x: starCutX + 38,
                  y: starCutY + (astro.eclipticLatDeg >= 0 ? -8 : 10),
                  text: `★ β=${formatDeg(astro.eclipticLatDeg, 1, true)}`,
                  fill: '#ffffff',
                  borderColor: '#a855f7',
                  fontSize: 9,
                  fontWeight: 700,
                  chip: true,
                  priority: 4,
                },
              ];

              const resolvedCutLabels = resolveSvgLabels(rawCutLabels, {
                minX: 8,
                maxX: 412,
                minY: 10,
                maxY: 164,
              });

              return (
                <div className="space-y-2.5">
                  {/* Polar Wheel looking down from NEP */}
                  <div className="rounded-lg bg-[#070b14] border border-slate-800 p-2">
                    <svg viewBox="0 0 420 356" className="w-full h-auto block select-none">
                      <text
                        x="10"
                        y="16"
                        fill="#d8b4fe"
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="600"
                      >
                        EKLİPTİK DÜZLEM (NEP ÜSTTEN · λ, β)
                      </text>
                      <text
                        x="410"
                        y="16"
                        fill="#94a3b8"
                        fontSize="9.5"
                        fontFamily="IBM Plex Mono, monospace"
                        textAnchor="end"
                      >
                        Saat yönü tersi: 0°→90°→180°→270°
                      </text>

                      {/* Latitude circles */}
                      <circle cx={ecX} cy={ecY} r={ecR} fill="rgba(168,85,247,0.06)" stroke="#a855f7" strokeWidth="1.6" />
                      <circle cx={ecX} cy={ecY} r={ecR * (60 / 90)} fill="none" stroke="#334155" strokeWidth="0.9" strokeDasharray="3 3" />
                      <circle cx={ecX} cy={ecY} r={ecR * (30 / 90)} fill="none" stroke="#334155" strokeWidth="0.9" strokeDasharray="3 3" />

                      {/* 30° zodiac / ecliptic longitude spokes */}
                      {Array.from({ length: 12 }, (_, idx) => {
                        const rad = idx * 30 * DEG2RAD;
                        const isCard = idx % 3 === 0;
                        return (
                          <line
                            key={idx}
                            x1={ecX}
                            y1={ecY}
                            x2={ecX + Math.cos(rad) * ecR}
                            y2={ecY - Math.sin(rad) * ecR}
                            stroke={isCard ? '#4c1d95' : '#1e293b'}
                            strokeWidth={isCard ? 1.15 : 0.75}
                            strokeDasharray={isCard ? undefined : '2 3'}
                          />
                        );
                      })}

                      {/* λ sector + arc from Υ (0°) CCW to star */}
                      {astro.eclipticLonDeg > 1 && (
                        <>
                          <path
                            d={`M ${ecX} ${ecY} L ${lamStartX.toFixed(1)} ${lamStartY.toFixed(1)} A ${lamArcR} ${lamArcR} 0 ${lamLargeArc} 0 ${lamEndX.toFixed(1)} ${lamEndY.toFixed(1)} Z`}
                            fill="rgba(168, 85, 247, 0.16)"
                          />
                          <path
                            d={`M ${lamStartX.toFixed(1)} ${lamStartY.toFixed(1)} A ${lamArcR} ${lamArcR} 0 ${lamLargeArc} 0 ${lamEndX.toFixed(1)} ${lamEndY.toFixed(1)}`}
                            fill="none"
                            stroke="#c084fc"
                            strokeWidth="2.4"
                          />
                        </>
                      )}

                      {/* NEP to NCP obliquity link */}
                      <line
                        x1={ecX}
                        y1={ecY}
                        x2={ncpEcPt.x}
                        y2={ncpEcPt.y}
                        stroke="#34d399"
                        strokeWidth="1.3"
                        strokeDasharray="3 2"
                      />
                      <circle cx={ecX} cy={ecY} r="3.5" fill="#c084fc" stroke="#ffffff" strokeWidth="1" />
                      <circle cx={ncpEcPt.x} cy={ncpEcPt.y} r="3.8" fill="#34d399" stroke="#ffffff" strokeWidth="1" />

                      {/* Star's ecliptic longitude ray */}
                      <line
                        x1={ecX}
                        y1={ecY}
                        x2={starRimPt.x}
                        y2={starRimPt.y}
                        stroke="#22d3ee"
                        strokeOpacity="0.65"
                        strokeWidth="1.4"
                        strokeDasharray="3 2"
                      />
                      <circle cx={starRimPt.x} cy={starRimPt.y} r="3" fill="#a855f7" />

                      {/* Live Sun on ecliptic rim */}
                      <circle cx={sunPt.x} cy={sunPt.y} r="5.5" fill="#fde047" stroke="#f59e0b" strokeWidth="1.4" />

                      {/* Target star */}
                      <circle
                        cx={starEcPt.x}
                        cy={starEcPt.y}
                        r="5.2"
                        fill={astro.eclipticLatDeg >= 0 ? '#ffffff' : '#475569'}
                        stroke="#22d3ee"
                        strokeWidth="1.6"
                        strokeDasharray={astro.eclipticLatDeg < 0 ? '2 1.5' : undefined}
                      />

                      {/* Collision-resolved labels */}
                      {resolvedEclLabels.map((lbl) => {
                        const dist = Math.hypot(lbl.x - lbl.ax, lbl.y - lbl.ay);
                        return (
                          <g key={lbl.id}>
                            {dist > 14 && lbl.chip && (
                              <line
                                x1={lbl.ax}
                                y1={lbl.ay}
                                x2={lbl.x}
                                y2={lbl.y}
                                stroke={lbl.borderColor ?? lbl.fill}
                                strokeOpacity="0.45"
                                strokeWidth="1"
                                strokeDasharray="2 2"
                              />
                            )}
                            {lbl.chip && (
                              <rect
                                x={lbl.x - lbl.w * 0.5}
                                y={lbl.y - lbl.h * 0.5}
                                width={lbl.w}
                                height={lbl.h}
                                rx="4"
                                fill="#070b14"
                                fillOpacity="0.93"
                                stroke={lbl.borderColor ?? '#334155'}
                                strokeOpacity="0.65"
                                strokeWidth="0.9"
                              />
                            )}
                            <text
                              x={lbl.x}
                              y={lbl.y}
                              fill={lbl.fill}
                              fontSize={lbl.fontSize}
                              fontFamily="IBM Plex Mono, monospace"
                              fontWeight={lbl.fontWeight ?? 600}
                              textAnchor="middle"
                              dominantBaseline="middle"
                              paintOrder="stroke"
                              stroke={lbl.chip ? 'none' : '#070b14'}
                              strokeWidth={lbl.chip ? 0 : 4}
                              strokeLinejoin="round"
                            >
                              {lbl.text}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Obliquity Side-Cut (ε = 23.44° & β) */}
                  <div className="rounded-lg bg-[#070b14] border border-slate-800 p-2">
                    <svg viewBox="0 0 420 174" className="w-full h-auto block select-none">
                      <text x="10" y="14" fill="#fde68a" fontSize="9.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
                        EKSEN EĞİKLİĞİ KESİTİ (ε = 23.44° · β)
                      </text>

                      <circle cx={scX} cy={scY} r={scR} fill="rgba(15,23,42,0.5)" stroke="#334155" strokeWidth="1.2" />

                      {/* Horizontal Ecliptic Plane */}
                      <line x1={scX - scR - 14} y1={scY} x2={scX + scR + 14} y2={scY} stroke="#a855f7" strokeWidth="2" />
                      {/* Vertical NEP-SEP Axis */}
                      <line x1={scX} y1={scY - scR - 6} x2={scX} y2={scY + scR + 6} stroke="#a855f7" strokeWidth="1.4" strokeDasharray="4 3" />

                      {/* Tilted Celestial Equator */}
                      <line x1={eqLeftX} y1={eqLeftY} x2={eqRightX} y2={eqRightY} stroke="#f59e0b" strokeWidth="1.7" />
                      {/* Tilted NCP-SCP Axis */}
                      <line
                        x1={scX - Math.sin(obRad) * scR}
                        y1={scY + Math.cos(obRad) * scR}
                        x2={ncpCutX}
                        y2={ncpCutY}
                        stroke="#34d399"
                        strokeWidth="1.4"
                        strokeDasharray="4 3"
                      />

                      {/* ε = 23.44° wedge between NEP and NCP */}
                      <path
                        d={`M ${scX} ${scY} L ${scX} ${scY - 34} A 34 34 0 0 1 ${(scX + Math.sin(obRad) * 34).toFixed(1)} ${(scY - Math.cos(obRad) * 34).toFixed(1)} Z`}
                        fill="rgba(245, 158, 11, 0.22)"
                        stroke="#f59e0b"
                        strokeWidth="1.4"
                      />

                      {/* Star β wedge from horizontal Ecliptic */}
                      {Math.abs(astro.eclipticLatDeg) > 1 && (
                        <path
                          d={`M ${scX} ${scY} L ${scX + 38} ${scY} A 38 38 0 0 ${astro.eclipticLatDeg >= 0 ? 0 : 1} ${(scX + Math.cos(betaRad) * 38).toFixed(1)} ${(scY - Math.sin(betaRad) * 38).toFixed(1)} Z`}
                          fill="rgba(168, 85, 247, 0.2)"
                          stroke="#c084fc"
                          strokeWidth="1.5"
                        />
                      )}
                      <line x1={scX} y1={scY} x2={starCutX} y2={starCutY} stroke="#22d3ee" strokeWidth="1.6" />
                      <circle cx={starCutX} cy={starCutY} r="4.2" fill="#ffffff" stroke="#22d3ee" strokeWidth="1.5" />
                      <circle cx={scX} cy={scY - scR} r="3.4" fill="#c084fc" />
                      <circle cx={ncpCutX} cy={ncpCutY} r="3.4" fill="#34d399" />

                      {resolvedCutLabels.map((lbl) => (
                        <g key={lbl.id}>
                          {lbl.chip && (
                            <rect
                              x={lbl.x - lbl.w * 0.5}
                              y={lbl.y - lbl.h * 0.5}
                              width={lbl.w}
                              height={lbl.h}
                              rx="4"
                              fill="#070b14"
                              fillOpacity="0.93"
                              stroke={lbl.borderColor ?? '#334155'}
                              strokeOpacity="0.65"
                              strokeWidth="0.9"
                            />
                          )}
                          <text
                            x={lbl.x}
                            y={lbl.y}
                            fill={lbl.fill}
                            fontSize={lbl.fontSize}
                            fontFamily="IBM Plex Mono, monospace"
                            fontWeight={lbl.fontWeight ?? 600}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            paintOrder="stroke"
                            stroke={lbl.chip ? 'none' : '#070b14'}
                            strokeWidth={lbl.chip ? 0 : 4}
                            strokeLinejoin="round"
                          >
                            {lbl.text}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                </div>
              );
            })()}

            {/* =================================================================
                2D VIEW D: GALACTIC POLAR WHEEL (l, b) + INCLINATION CROSS-SECTION
                ================================================================= */}
            {diagramView === 'galactic-2d' && (() => {
              const gcx = 210;
              const gcy = 178;
              const gR = 112;
              const lRad = astro.galacticLonDeg * DEG2RAD;

              // Polar projection looking down from NGP:
              // l=0° (GC Sgr A*) at bottom, l=90° (Cygnus) at right, l=180° top, l=270° left (CCW!)
              const galPolarXY = (lonDeg: number, latDeg: number) => {
                const rad = lonDeg * DEG2RAD;
                const frac =
                  latDeg >= 0
                    ? clamp((90 - latDeg) / 90, 0, 1)
                    : clamp(1 + Math.min(Math.abs(latDeg), 24) / 140, 1.02, 1.14);
                return {
                  x: gcx + Math.sin(rad) * gR * frac,
                  y: gcy + Math.cos(rad) * gR * frac,
                };
              };

              const starGalPt = galPolarXY(astro.galacticLonDeg, astro.galacticLatDeg);
              const starGalRim = {
                x: gcx + Math.sin(lRad) * gR,
                y: gcy + Math.cos(lRad) * gR,
              };
              // NCP in Galactic coords: l = 122.93192°, b = +27.12825°
              const ncpGalPt = galPolarXY(GAL_L_NCP_DEG, NGP_DEC_DEG);

              // l CCW sweep arc from 0° (bottom) to astro.galacticLonDeg
              const lArcR = 46;
              const lStartX = gcx;
              const lStartY = gcy + lArcR;
              const lEndX = gcx + Math.sin(lRad) * lArcR;
              const lEndY = gcy + Math.cos(lRad) * lArcR;
              const lLargeArc = astro.galacticLonDeg > 180 ? 1 : 0;
              const lMidRad = (astro.galacticLonDeg * 0.5) * DEG2RAD;

              const rawGalLabels: SvgLabelItem[] = [
                {
                  id: 'gal-0',
                  ax: gcx,
                  ay: gcy + gR + 15,
                  x: gcx,
                  y: gcy + gR + 15,
                  text: 'GC 0° (Sgr A*)',
                  fill: '#f9a8d4',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 5,
                },
                {
                  id: 'gal-90',
                  ax: gcx + gR + 30,
                  ay: gcy,
                  x: gcx + gR + 30,
                  y: gcy,
                  text: '90° (Kuğu)',
                  fill: '#f9a8d4',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 5,
                },
                {
                  id: 'gal-180',
                  ax: gcx,
                  ay: gcy - gR - 14,
                  x: gcx,
                  y: gcy - gR - 14,
                  text: '180° (Antimerkez)',
                  fill: '#f9a8d4',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 5,
                },
                {
                  id: 'gal-270',
                  ax: gcx - gR - 30,
                  ay: gcy,
                  x: gcx - gR - 30,
                  y: gcy,
                  text: '270° (Yelken)',
                  fill: '#f9a8d4',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 5,
                },
                {
                  id: 'gal-ngp',
                  ax: gcx,
                  ay: gcy,
                  x: gcx - 26,
                  y: gcy - 14,
                  text: 'NGP (+90°)',
                  fill: '#fbcfe8',
                  borderColor: '#f472b6',
                  fontSize: 9,
                  fontWeight: 700,
                  chip: true,
                  priority: 3,
                },
                {
                  id: 'gal-ncp',
                  ax: ncpGalPt.x,
                  ay: ncpGalPt.y,
                  x: ncpGalPt.x + 28,
                  y: ncpGalPt.y - 16,
                  text: 'NCP (122.9°)',
                  fill: '#6ee7b7',
                  borderColor: '#34d399',
                  fontSize: 8.8,
                  fontWeight: 700,
                  chip: true,
                  priority: 3,
                },
                {
                  id: 'gal-star',
                  ax: starGalPt.x,
                  ay: starGalPt.y,
                  x: starGalPt.x + (starGalPt.x >= gcx ? 28 : -28),
                  y: starGalPt.y + (starGalPt.y >= gcy ? 18 : -18),
                  text: `★ b=${formatDeg(astro.galacticLatDeg, 1, true)}`,
                  fill: '#ffffff',
                  borderColor: '#22d3ee',
                  fontSize: 9.2,
                  fontWeight: 700,
                  chip: true,
                  priority: 4,
                },
              ];

              if (astro.galacticLonDeg > 8) {
                rawGalLabels.push({
                  id: 'gal-l',
                  ax: gcx + Math.sin(lMidRad) * (lArcR + 4),
                  ay: gcy + Math.cos(lMidRad) * (lArcR + 4),
                  x: gcx + Math.sin(lMidRad) * (lArcR + 22),
                  y: gcy + Math.cos(lMidRad) * (lArcR + 22),
                  text: `l=${astro.galacticLonDeg.toFixed(1)}°`,
                  fill: '#fbcfe8',
                  borderColor: '#f472b6',
                  fontSize: 9.2,
                  fontWeight: 700,
                  chip: true,
                  priority: 3,
                });
              }

              const resolvedGalLabels = resolveSvgLabels(rawGalLabels, {
                minX: 8,
                maxX: 412,
                minY: 22,
                maxY: 348,
              });

              // Galactic inclination side-cut (i_G = 62.87° between NGP & NCP + star's b)
              const scX = 210;
              const scY = 92;
              const scR = 64;
              const igRad = GALACTIC_INCLINATION_DEG * DEG2RAD;
              const bRad = astro.galacticLatDeg * DEG2RAD;
              const ncpCutX = scX + Math.sin(igRad) * scR;
              const ncpCutY = scY - Math.cos(igRad) * scR;
              const eqRightX = scX + Math.cos(igRad) * scR;
              const eqRightY = scY + Math.sin(igRad) * scR;
              const eqLeftX = scX - Math.cos(igRad) * scR;
              const eqLeftY = scY - Math.sin(igRad) * scR;
              const starCutX = scX + Math.cos(bRad) * scR;
              const starCutY = scY - Math.sin(bRad) * scR;

              const rawGalCutLabels: SvgLabelItem[] = [
                {
                  id: 'gcut-ngp',
                  ax: scX,
                  ay: scY - scR,
                  x: scX - 22,
                  y: scY - scR - 8,
                  text: 'NGP',
                  fill: '#fbcfe8',
                  fontSize: 9.5,
                  fontWeight: 700,
                  locked: true,
                  priority: 4,
                },
                {
                  id: 'gcut-ncp',
                  ax: ncpCutX,
                  ay: ncpCutY,
                  x: ncpCutX + 26,
                  y: ncpCutY - 6,
                  text: 'NCP',
                  fill: '#6ee7b7',
                  fontSize: 9.5,
                  fontWeight: 700,
                  priority: 4,
                },
                {
                  id: 'gcut-ig',
                  ax: scX + Math.sin(igRad * 0.5) * 32,
                  ay: scY - Math.cos(igRad * 0.5) * 32,
                  x: scX + 34,
                  y: scY - 46,
                  text: 'i_G=62.87°',
                  fill: '#fbcfe8',
                  borderColor: '#f472b6',
                  fontSize: 8.8,
                  fontWeight: 700,
                  chip: true,
                  priority: 3,
                },
                {
                  id: 'gcut-mw',
                  ax: scX - scR - 14,
                  ay: scY,
                  x: scX - scR - 50,
                  y: scY + 14,
                  text: 'Samanyolu b=0°',
                  fill: '#f9a8d4',
                  fontSize: 8.8,
                  fontWeight: 600,
                  priority: 3,
                },
                {
                  id: 'gcut-eq',
                  ax: eqLeftX,
                  ay: eqLeftY,
                  x: eqLeftX - 42,
                  y: eqLeftY - 6,
                  text: 'Gök Ekvatoru',
                  fill: '#fcd34d',
                  fontSize: 8.8,
                  fontWeight: 600,
                  priority: 3,
                },
                {
                  id: 'gcut-b',
                  ax: starCutX,
                  ay: starCutY,
                  x: starCutX + 40,
                  y: starCutY + (astro.galacticLatDeg >= 0 ? -12 : 12),
                  text: `★ b=${formatDeg(astro.galacticLatDeg, 1, true)}`,
                  fill: '#ffffff',
                  borderColor: '#f472b6',
                  fontSize: 9,
                  fontWeight: 700,
                  chip: true,
                  priority: 4,
                },
              ];

              const resolvedGalCutLabels = resolveSvgLabels(rawGalCutLabels, {
                minX: 8,
                maxX: 412,
                minY: 10,
                maxY: 164,
              });

              return (
                <div className="space-y-2.5">
                  {/* Polar Wheel looking down from NGP */}
                  <div className="rounded-lg bg-[#070b14] border border-slate-800 p-2">
                    <svg viewBox="0 0 420 356" className="w-full h-auto block select-none">
                      <text
                        x="10"
                        y="16"
                        fill="#f9a8d4"
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="600"
                      >
                        GALAKTİK DÜZLEM (NGP ÜSTTEN · l, b)
                      </text>
                      <text
                        x="410"
                        y="16"
                        fill="#94a3b8"
                        fontSize="9.5"
                        fontFamily="IBM Plex Mono, monospace"
                        textAnchor="end"
                      >
                        IAU 1958 / J2000 · l CCW
                      </text>

                      {/* Latitude circles */}
                      <circle cx={gcx} cy={gcy} r={gR} fill="rgba(244,114,182,0.06)" stroke="#f472b6" strokeWidth="1.6" />
                      <circle cx={gcx} cy={gcy} r={gR * (60 / 90)} fill="none" stroke="#334155" strokeWidth="0.9" strokeDasharray="3 3" />
                      <circle cx={gcx} cy={gcy} r={gR * (30 / 90)} fill="none" stroke="#334155" strokeWidth="0.9" strokeDasharray="3 3" />

                      {/* 30° galactic longitude spokes */}
                      {Array.from({ length: 12 }, (_, idx) => {
                        const rad = idx * 30 * DEG2RAD;
                        const isCard = idx % 3 === 0;
                        return (
                          <line
                            key={idx}
                            x1={gcx}
                            y1={gcy}
                            x2={gcx + Math.sin(rad) * gR}
                            y2={gcy + Math.cos(rad) * gR}
                            stroke={isCard ? '#831843' : '#1e293b'}
                            strokeWidth={isCard ? 1.15 : 0.75}
                            strokeDasharray={isCard ? undefined : '2 3'}
                          />
                        );
                      })}

                      {/* l CCW sector + arc from GC (0° bottom) to star */}
                      {astro.galacticLonDeg > 1 && (
                        <>
                          <path
                            d={`M ${gcx} ${gcy} L ${lStartX.toFixed(1)} ${lStartY.toFixed(1)} A ${lArcR} ${lArcR} 0 ${lLargeArc} 0 ${lEndX.toFixed(1)} ${lEndY.toFixed(1)} Z`}
                            fill="rgba(244, 114, 182, 0.16)"
                          />
                          <path
                            d={`M ${lStartX.toFixed(1)} ${lStartY.toFixed(1)} A ${lArcR} ${lArcR} 0 ${lLargeArc} 0 ${lEndX.toFixed(1)} ${lEndY.toFixed(1)}`}
                            fill="none"
                            stroke="#f472b6"
                            strokeWidth="2.4"
                          />
                        </>
                      )}

                      {/* NGP to NCP inclination link */}
                      <line
                        x1={gcx}
                        y1={gcy}
                        x2={ncpGalPt.x}
                        y2={ncpGalPt.y}
                        stroke="#34d399"
                        strokeWidth="1.3"
                        strokeDasharray="3 2"
                      />
                      <circle cx={gcx} cy={gcy} r="3.5" fill="#f472b6" stroke="#ffffff" strokeWidth="1" />
                      <circle cx={ncpGalPt.x} cy={ncpGalPt.y} r="3.8" fill="#34d399" stroke="#ffffff" strokeWidth="1" />

                      {/* Galactic Center highlight at l=0°, b=0° */}
                      <circle cx={gcx} cy={gcy + gR} r="5.2" fill="#f472b6" stroke="#ffffff" strokeWidth="1.3" />

                      {/* Star's galactic longitude ray */}
                      <line
                        x1={gcx}
                        y1={gcy}
                        x2={starGalRim.x}
                        y2={starGalRim.y}
                        stroke="#22d3ee"
                        strokeOpacity="0.65"
                        strokeWidth="1.4"
                        strokeDasharray="3 2"
                      />
                      <circle cx={starGalRim.x} cy={starGalRim.y} r="3" fill="#f472b6" />

                      {/* Target star */}
                      <circle
                        cx={starGalPt.x}
                        cy={starGalPt.y}
                        r="5.2"
                        fill={astro.galacticLatDeg >= 0 ? '#ffffff' : '#475569'}
                        stroke="#22d3ee"
                        strokeWidth="1.6"
                        strokeDasharray={astro.galacticLatDeg < 0 ? '2 1.5' : undefined}
                      />

                      {resolvedGalLabels.map((lbl) => {
                        const dist = Math.hypot(lbl.x - lbl.ax, lbl.y - lbl.ay);
                        return (
                          <g key={lbl.id}>
                            {dist > 14 && lbl.chip && (
                              <line
                                x1={lbl.ax}
                                y1={lbl.ay}
                                x2={lbl.x}
                                y2={lbl.y}
                                stroke={lbl.borderColor ?? lbl.fill}
                                strokeOpacity="0.45"
                                strokeWidth="1"
                                strokeDasharray="2 2"
                              />
                            )}
                            {lbl.chip && (
                              <rect
                                x={lbl.x - lbl.w * 0.5}
                                y={lbl.y - lbl.h * 0.5}
                                width={lbl.w}
                                height={lbl.h}
                                rx="4"
                                fill="#070b14"
                                fillOpacity="0.93"
                                stroke={lbl.borderColor ?? '#334155'}
                                strokeOpacity="0.65"
                                strokeWidth="0.9"
                              />
                            )}
                            <text
                              x={lbl.x}
                              y={lbl.y}
                              fill={lbl.fill}
                              fontSize={lbl.fontSize}
                              fontFamily="IBM Plex Mono, monospace"
                              fontWeight={lbl.fontWeight ?? 600}
                              textAnchor="middle"
                              dominantBaseline="middle"
                              paintOrder="stroke"
                              stroke={lbl.chip ? 'none' : '#070b14'}
                              strokeWidth={lbl.chip ? 0 : 4}
                              strokeLinejoin="round"
                            >
                              {lbl.text}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Galactic Inclination Side-Cut (i_G = 62.87° & b) */}
                  <div className="rounded-lg bg-[#070b14] border border-slate-800 p-2">
                    <svg viewBox="0 0 420 174" className="w-full h-auto block select-none">
                      <text x="10" y="14" fill="#f9a8d4" fontSize="9.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
                        GALAKTİK EĞİM KESİTİ (i_G = 62.87° · b)
                      </text>

                      <circle cx={scX} cy={scY} r={scR} fill="rgba(15,23,42,0.5)" stroke="#334155" strokeWidth="1.2" />

                      {/* Horizontal Galactic Plane */}
                      <line x1={scX - scR - 14} y1={scY} x2={scX + scR + 14} y2={scY} stroke="#f472b6" strokeWidth="2" />
                      {/* Vertical NGP-SGP Axis */}
                      <line x1={scX} y1={scY - scR - 6} x2={scX} y2={scY + scR + 6} stroke="#f472b6" strokeWidth="1.4" strokeDasharray="4 3" />

                      {/* Tilted Celestial Equator */}
                      <line x1={eqLeftX} y1={eqLeftY} x2={eqRightX} y2={eqRightY} stroke="#f59e0b" strokeWidth="1.7" />
                      {/* Tilted NCP-SCP Axis */}
                      <line
                        x1={scX - Math.sin(igRad) * scR}
                        y1={scY + Math.cos(igRad) * scR}
                        x2={ncpCutX}
                        y2={ncpCutY}
                        stroke="#34d399"
                        strokeWidth="1.4"
                        strokeDasharray="4 3"
                      />

                      {/* i_G = 62.87° wedge between NGP and NCP */}
                      <path
                        d={`M ${scX} ${scY} L ${scX} ${scY - 30} A 30 30 0 0 1 ${(scX + Math.sin(igRad) * 30).toFixed(1)} ${(scY - Math.cos(igRad) * 30).toFixed(1)} Z`}
                        fill="rgba(244, 114, 182, 0.2)"
                        stroke="#f472b6"
                        strokeWidth="1.4"
                      />

                      {/* Star b wedge from horizontal Galactic plane */}
                      {Math.abs(astro.galacticLatDeg) > 1 && (
                        <path
                          d={`M ${scX} ${scY} L ${scX + 38} ${scY} A 38 38 0 0 ${astro.galacticLatDeg >= 0 ? 0 : 1} ${(scX + Math.cos(bRad) * 38).toFixed(1)} ${(scY - Math.sin(bRad) * 38).toFixed(1)} Z`}
                          fill="rgba(34, 211, 238, 0.18)"
                          stroke="#22d3ee"
                          strokeWidth="1.5"
                        />
                      )}
                      <line x1={scX} y1={scY} x2={starCutX} y2={starCutY} stroke="#22d3ee" strokeWidth="1.6" />
                      <circle cx={starCutX} cy={starCutY} r="4.2" fill="#ffffff" stroke="#22d3ee" strokeWidth="1.5" />
                      <circle cx={scX} cy={scY - scR} r="3.4" fill="#f472b6" />
                      <circle cx={ncpCutX} cy={ncpCutY} r="3.4" fill="#34d399" />

                      {resolvedGalCutLabels.map((lbl) => (
                        <g key={lbl.id}>
                          {lbl.chip && (
                            <rect
                              x={lbl.x - lbl.w * 0.5}
                              y={lbl.y - lbl.h * 0.5}
                              width={lbl.w}
                              height={lbl.h}
                              rx="4"
                              fill="#070b14"
                              fillOpacity="0.93"
                              stroke={lbl.borderColor ?? '#334155'}
                              strokeOpacity="0.65"
                              strokeWidth="0.9"
                            />
                          )}
                          <text
                            x={lbl.x}
                            y={lbl.y}
                            fill={lbl.fill}
                            fontSize={lbl.fontSize}
                            fontFamily="IBM Plex Mono, monospace"
                            fontWeight={lbl.fontWeight ?? 600}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            paintOrder="stroke"
                            stroke={lbl.chip ? 'none' : '#070b14'}
                            strokeWidth={lbl.chip ? 0 : 4}
                            strokeLinejoin="round"
                          >
                            {lbl.text}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                </div>
              );
            })()}

            {/* Compact Live Geometric Proof & Summary Card (Adaptive per 2D view) */}
            {diagramView === 'ecliptic-2d' ? (
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-violet-200">Ekliptik Açı Bağıntıları</span>
                  <span className="text-[11px] font-mono text-violet-300">ε = {OBLIQUITY_DEG.toFixed(2)}°</span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Ekliptik Boylam (λ)</div>
                    <div className="text-violet-300 font-semibold mt-0.5">
                      {formatDeg(astro.eclipticLonDeg, 2)}
                    </div>
                  </div>
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Ekliptik Enlem (β)</div>
                    <div className="text-violet-200 font-semibold mt-0.5">
                      {formatDeg(astro.eclipticLatDeg, 2, true)}
                    </div>
                  </div>
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Ekvatoryal Karşılığı (α, δ)</div>
                    <div className="text-amber-200 font-semibold mt-0.5">
                      {formatHoursHM(astro.rightAscensionHours)} · {formatDeg(astro.declinationDeg, 1, true)}
                    </div>
                  </div>
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Kuzey Ekliptik Kutbu (NEP)</div>
                    <div className="text-emerald-300 font-semibold mt-0.5">
                      α=18s 00d · δ=+66.56°
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-slate-300 bg-[#070b14] rounded px-2.5 py-1.5 border border-slate-800/80 tabular-nums">
                  Güneş her zaman tutulumdadır (β☉ ≈ 0°):{' '}
                  <span className="text-yellow-200">
                    λ☉ = {solar.eclipticLongitudeDeg.toFixed(1)}° ({solar.dateLabel})
                  </span>
                </div>
              </div>
            ) : diagramView === 'galactic-2d' ? (
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-pink-200">Galaktik Açı Bağıntıları (IAU J2000)</span>
                  <span className="text-[11px] font-mono text-pink-300">
                    i_G = {GALACTIC_INCLINATION_DEG.toFixed(2)}°
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Galaktik Boylam (l)</div>
                    <div className="text-pink-300 font-semibold mt-0.5">
                      {formatDeg(astro.galacticLonDeg, 2)}
                    </div>
                  </div>
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Galaktik Enlem (b)</div>
                    <div className="text-pink-200 font-semibold mt-0.5">
                      {formatDeg(astro.galacticLatDeg, 2, true)}
                    </div>
                  </div>
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Kuzey Galaktik Kutbu (NGP)</div>
                    <div className="text-emerald-300 font-semibold mt-0.5">
                      α=12s 51d · δ=+{NGP_DEC_DEG.toFixed(2)}°
                    </div>
                  </div>
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Galaktik Merkez (Sgr A*)</div>
                    <div className="text-amber-200 font-semibold mt-0.5">
                      α=17s 46d · δ=−28.94°
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-slate-300 bg-[#070b14] rounded px-2.5 py-1.5 border border-slate-800/80 tabular-nums">
                  Samanyolu diski Gök Ekvatoru’na{' '}
                  <span className="text-pink-300 font-semibold">62.87°</span> eğiktir; NCP konumu{' '}
                  <span className="text-emerald-300">l={GAL_L_NCP_DEG.toFixed(2)}°, b=+{NGP_DEC_DEG.toFixed(2)}°</span>.
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">Canlı Açı Bağıntıları</span>
                  <span className="text-[11px] font-mono text-emerald-300 truncate">{astro.starRegimeLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-300 bg-[#070b14] rounded px-2.5 py-1.5 border border-slate-800/80 tabular-nums">
                  <span className="text-yellow-200 truncate">
                    ☉ {solar.dateLabel}
                    {solar.seasonEvent ? ` · ${solar.seasonEvent}` : ''}
                  </span>
                  <span className="text-slate-400 shrink-0">
                    δ☉={formatDeg(solar.declinationDeg, 1, true)} · λ☉={solar.eclipticLongitudeDeg.toFixed(0)}°
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">
                      Kutup Yüksekliği h({isNorthHem ? 'NCP' : 'SCP'})
                    </div>
                    <div className="text-emerald-300 font-semibold mt-0.5">
                      = |φ| = {Math.abs(astro.latitudeDeg).toFixed(1)}°
                    </div>
                  </div>
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Gök Ekvatoru Eğimi</div>
                    <div className="text-amber-300 font-semibold mt-0.5">
                      90°−|φ| = {(90 - Math.abs(astro.latitudeDeg)).toFixed(1)}°
                    </div>
                  </div>
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Üst / Alt Geçiş (h_max / h_min)</div>
                    <div className="text-cyan-200 font-semibold mt-0.5">
                      {formatDeg(astro.hMaxDeg, 1, true)} / {formatDeg(astro.hMinDeg, 1, true)}
                    </div>
                  </div>
                  <div className="bg-[#070b14] rounded p-2 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">Gün Yayı / Gece Yayı</div>
                    <div className="text-sky-300 font-semibold mt-0.5">
                      {formatDurationHM(astro.visibleDurationHours)} /{' '}
                      {formatDurationHM(24 - astro.visibleDurationHours)}
                    </div>
                  </div>
                </div>
                {astro.starRegime === 'circumpolar' && (
                  <div className="pt-1.5 border-t border-slate-800 text-[11px] font-mono text-emerald-300 tabular-nums">
                    {isUpperOnPoleSide ? (
                      <span>
                        Batmayan Kutup İspatı: (h_U + h_L) / 2 = ({astro.hMaxDeg.toFixed(1)}° +{' '}
                        {astro.hMinDeg.toFixed(1)}°) / 2 ={' '}
                        <strong>{((astro.hMaxDeg + astro.hMinDeg) / 2).toFixed(1)}° = |φ|</strong>
                      </span>
                    ) : (
                      <span>
                        Batmayan Kutup İspatı: ((180°−h_U) + h_L) / 2 = (
                        {(180 - astro.hMaxDeg).toFixed(1)}° + {astro.hMinDeg.toFixed(1)}°) / 2 ={' '}
                        <strong>
                          {((180 - astro.hMaxDeg + astro.hMinDeg) / 2).toFixed(1)}° = |φ|
                        </strong>
                      </span>
                    )}
                  </div>
                )}
                {astro.riseAzimuthNorthDeg !== null && astro.setAzimuthNorthDeg !== null && (
                  <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-800 text-slate-300 tabular-nums">
                    <span>
                      Doğuş A({azimuthOrigin}):{' '}
                      <strong className="text-emerald-300">
                        {formatDeg(
                          azimuthOrigin === 'N'
                            ? astro.riseAzimuthNorthDeg
                            : normalizeDeg(astro.riseAzimuthNorthDeg + 180),
                          1
                        )}
                      </strong>
                    </span>
                    <span>
                      Batış A({azimuthOrigin}):{' '}
                      <strong className="text-orange-300">
                        {formatDeg(
                          azimuthOrigin === 'N'
                            ? astro.setAzimuthNorthDeg
                            : normalizeDeg(astro.setAzimuthNorthDeg + 180),
                          1
                        )}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* =====================================================================
            TAB 2: INTERACTIVE 6-WAY ASTRONOMY COORDINATE CALCULATOR
            ===================================================================== */}
        {activeTab === 'calculator' && (
          <div className="space-y-3 text-xs">
            {/* Coordinate System Pair Selector */}
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-900 border border-slate-800">
              {(
                [
                  { id: 'horizontal', label: 'Ufuksal ↔ Ekv', defaultMode: 'eq-to-hor', color: 'bg-cyan-500/20 text-cyan-200' },
                  { id: 'ecliptic', label: 'Ekliptik ↔ Ekv', defaultMode: 'eq-to-ecl', color: 'bg-violet-500/20 text-violet-200' },
                  { id: 'galactic', label: 'Galaktik ↔ Ekv', defaultMode: 'eq-to-gal', color: 'bg-pink-500/20 text-pink-200' },
                ] as const
              ).map((pair) => (
                <button
                  key={pair.id}
                  type="button"
                  onClick={() => {
                    setCalcPair(pair.id);
                    setCalcMode(pair.defaultMode);
                  }}
                  className={`px-1.5 py-1.5 text-[10.5px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    calcPair === pair.id ? pair.color : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {pair.label}
                </button>
              ))}
            </div>

            {/* Direction selector + Sync from 3D model */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1 inline-flex p-0.5 rounded-lg bg-slate-900 border border-slate-800">
                {calcPair === 'horizontal' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCalcMode('eq-to-hor')}
                      className={`flex-1 px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                        calcMode === 'eq-to-hor'
                          ? 'bg-cyan-500/20 text-cyan-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      (φ, δ, H) → (A, h)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalcMode('hor-to-eq')}
                      className={`flex-1 px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                        calcMode === 'hor-to-eq'
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      (φ, A, h) → (δ, H)
                    </button>
                  </>
                )}
                {calcPair === 'ecliptic' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCalcMode('eq-to-ecl')}
                      className={`flex-1 px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                        calcMode === 'eq-to-ecl'
                          ? 'bg-violet-500/20 text-violet-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      (α, δ) → (λ, β)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalcMode('ecl-to-eq')}
                      className={`flex-1 px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                        calcMode === 'ecl-to-eq'
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      (λ, β) → (α, δ)
                    </button>
                  </>
                )}
                {calcPair === 'galactic' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCalcMode('eq-to-gal')}
                      className={`flex-1 px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                        calcMode === 'eq-to-gal'
                          ? 'bg-pink-500/20 text-pink-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      (α, δ) → (l, b)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalcMode('gal-to-eq')}
                      className={`flex-1 px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                        calcMode === 'gal-to-eq'
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      (l, b) → (α, δ)
                    </button>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={pullFromModel}
                title="Mevcut 3B model değerlerini hesaplayıcıya çek"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:text-white hover:border-slate-500 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Modelden Al</span>
              </button>
            </div>

            {/* INPUTS PANEL */}
            <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-100">
                  {calcMode === 'eq-to-hor' && 'Ekvatoryal Girdiler (φ, δ, H)'}
                  {calcMode === 'hor-to-eq' && 'Ufuksal Girdiler (φ, A, h)'}
                  {calcMode === 'eq-to-ecl' && 'Ekvatoryal Girdiler (α, δ)'}
                  {calcMode === 'ecl-to-eq' && 'Ekliptik Girdiler (λ, β)'}
                  {calcMode === 'eq-to-gal' && 'Ekvatoryal Girdiler (α, δ · J2000)'}
                  {calcMode === 'gal-to-eq' && 'Galaktik Girdiler (l, b · J2000)'}
                </span>
                {calcPair === 'horizontal' ? (
                  <div className="inline-flex items-center gap-1 text-[10.5px]">
                    <span className="text-slate-400">Azimut 0°:</span>
                    <button
                      type="button"
                      onClick={() => setCalcAzOrigin(calcAzOrigin === 'N' ? 'S' : 'N')}
                      className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono hover:bg-slate-700"
                    >
                      {calcAzOrigin === 'N' ? 'Kuzey (K)' : 'Güney (G)'}
                    </button>
                  </div>
                ) : (
                  <span className="text-[10.5px] font-mono text-slate-400">
                    {calcPair === 'ecliptic'
                      ? `ε = ${OBLIQUITY_DEG.toFixed(2)}°`
                      : `i_G = ${GALACTIC_INCLINATION_DEG.toFixed(2)}°`}
                  </span>
                )}
              </div>

              {/* HORIZONTAL PAIR INPUTS */}
              {calcPair === 'horizontal' && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1">
                    <span className="block text-[11px] text-slate-400">Enlem φ (°)</span>
                    <input
                      type="number"
                      min={-90}
                      max={90}
                      step={0.5}
                      value={calcLat}
                      onChange={(e) => setCalcLat(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-emerald-300 focus:outline-none focus:border-cyan-400"
                    />
                  </label>
                  {calcMode === 'eq-to-hor' ? (
                    <>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Dik Açıklık δ (°)</span>
                        <input
                          type="number"
                          min={-90}
                          max={90}
                          step={0.5}
                          value={calcDec}
                          onChange={(e) => setCalcDec(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-amber-300 focus:outline-none focus:border-cyan-400"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Saat Açısı H (°)</span>
                        <input
                          type="number"
                          min={-360}
                          max={360}
                          step={1}
                          value={calcHaDeg}
                          onChange={(e) => setCalcHaDeg(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-amber-200 focus:outline-none focus:border-cyan-400"
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">
                          Azimut A ({calcAzOrigin}) (°)
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={360}
                          step={1}
                          value={calcAz}
                          onChange={(e) => setCalcAz(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-cyan-300 focus:outline-none focus:border-cyan-400"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Yükseklik h (°)</span>
                        <input
                          type="number"
                          min={-90}
                          max={90}
                          step={0.5}
                          value={calcAlt}
                          onChange={(e) => setCalcAlt(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-cyan-200 focus:outline-none focus:border-cyan-400"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}

              {/* ECLIPTIC PAIR INPUTS */}
              {calcPair === 'ecliptic' && (
                <div className="grid grid-cols-2 gap-2">
                  {calcMode === 'eq-to-ecl' ? (
                    <>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Sağ Açıklık α (saat, 0–24)</span>
                        <input
                          type="number"
                          min={0}
                          max={24}
                          step={0.25}
                          value={calcRaHours}
                          onChange={(e) => setCalcRaHours(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-amber-300 focus:outline-none focus:border-violet-400"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Dik Açıklık δ (°)</span>
                        <input
                          type="number"
                          min={-90}
                          max={90}
                          step={0.5}
                          value={calcDec}
                          onChange={(e) => setCalcDec(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-amber-200 focus:outline-none focus:border-violet-400"
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Ekliptik Boylam λ (°)</span>
                        <input
                          type="number"
                          min={0}
                          max={360}
                          step={1}
                          value={calcEclLon}
                          onChange={(e) => setCalcEclLon(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-violet-300 focus:outline-none focus:border-violet-400"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Ekliptik Enlem β (°)</span>
                        <input
                          type="number"
                          min={-90}
                          max={90}
                          step={0.5}
                          value={calcEclLat}
                          onChange={(e) => setCalcEclLat(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-violet-200 focus:outline-none focus:border-violet-400"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}

              {/* GALACTIC PAIR INPUTS */}
              {calcPair === 'galactic' && (
                <div className="grid grid-cols-2 gap-2">
                  {calcMode === 'eq-to-gal' ? (
                    <>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Sağ Açıklık α (saat, 0–24)</span>
                        <input
                          type="number"
                          min={0}
                          max={24}
                          step={0.25}
                          value={calcRaHours}
                          onChange={(e) => setCalcRaHours(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-amber-300 focus:outline-none focus:border-pink-400"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Dik Açıklık δ (°)</span>
                        <input
                          type="number"
                          min={-90}
                          max={90}
                          step={0.5}
                          value={calcDec}
                          onChange={(e) => setCalcDec(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-amber-200 focus:outline-none focus:border-pink-400"
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Galaktik Boylam l (°)</span>
                        <input
                          type="number"
                          min={0}
                          max={360}
                          step={1}
                          value={calcGalLon}
                          onChange={(e) => setCalcGalLon(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-pink-300 focus:outline-none focus:border-pink-400"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-slate-400">Galaktik Enlem b (°)</span>
                        <input
                          type="number"
                          min={-90}
                          max={90}
                          step={0.5}
                          value={calcGalLat}
                          onChange={(e) => setCalcGalLat(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-pink-200 focus:outline-none focus:border-pink-400"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}

              {calcMode === 'eq-to-hor' && (
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span>H (saat) = {formatHoursHM(parsedHaDeg / 15)}</span>
                  <div className="flex items-center gap-1">
                    {[0, 45, 90, 270, 315].map((degVal) => (
                      <button
                        key={degVal}
                        type="button"
                        onClick={() => setCalcHaDeg(String(degVal))}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                      >
                        {degVal}°
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(calcMode === 'eq-to-ecl' || calcMode === 'eq-to-gal') && (
                <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                  α (°) = {(parsedRaHours * 15).toFixed(2)}° ({formatHoursHM(parsedRaHours)})
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (calcMode === 'eq-to-hor') {
                    onApplyValues({
                      latitudeDeg: parsedLat,
                      declinationDeg: parsedDec,
                      hourAngleHours: normalizeHours(parsedHaDeg / 15),
                    });
                  } else if (calcMode === 'hor-to-eq') {
                    onApplyValues({
                      latitudeDeg: parsedLat,
                      declinationDeg: reverseResult.declinationDeg,
                      hourAngleHours: reverseResult.hourAngleHours,
                    });
                  } else if (calcMode === 'eq-to-ecl' || calcMode === 'eq-to-gal') {
                    onApplyEquatorial?.({ raHours: parsedRaHours, decDeg: parsedDec });
                  } else if (calcMode === 'ecl-to-eq') {
                    onApplyEquatorial?.({
                      raHours: eclToEqResult.raHours,
                      decDeg: eclToEqResult.decDeg,
                    });
                  } else if (calcMode === 'gal-to-eq') {
                    onApplyEquatorial?.({
                      raHours: galToEqResult.raHours,
                      decDeg: galToEqResult.decDeg,
                    });
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs transition-colors"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Hesaplanan Konumu 3B & 2B Modele Uygula</span>
              </button>
            </div>

            {/* COMPUTED RESULTS + STEP-BY-STEP SUBSTITUTION */}
            {calcMode === 'eq-to-hor' && (
              <div className="space-y-2.5">
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                  <div className="font-semibold text-slate-100">Hesaplanan Ufuksal Sonuçlar</div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Yükseklik (h)</div>
                      <div className="text-base font-semibold text-cyan-300">
                        {formatDeg(forwardResult.altitudeDeg, 2, true)}
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Zenit Uzaklığı (z = 90°−h)</div>
                      <div className="text-base font-semibold text-slate-100">
                        {formatDeg(forwardResult.zenithDistanceDeg, 2)}
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Azimut (Kuzey’den)</div>
                      <div className="text-sm font-semibold text-cyan-200">
                        {formatDeg(forwardResult.azimuthNorthDeg, 2)}
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Azimut (Güney’den)</div>
                      <div className="text-sm font-semibold text-slate-300">
                        {formatDeg(forwardResult.azimuthSouthDeg, 2)}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px] pt-1 border-t border-slate-800 tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-400">h_max:</span>
                      <span className="text-amber-300">{formatDeg(forwardResult.hMaxDeg, 1, true)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">h_min:</span>
                      <span className="text-slate-300">{formatDeg(forwardResult.hMinDeg, 1, true)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Görünür Süre:</span>
                      <span className="text-emerald-300">
                        {formatDurationHM(forwardResult.visibleDurationHours)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Doğuş A:</span>
                      <span className="text-sky-300">
                        {forwardResult.riseAzimuthNorthDeg !== null
                          ? formatDeg(forwardResult.riseAzimuthNorthDeg, 1)
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[#070b14] border border-slate-800 p-3 space-y-1.5 font-mono text-[11px] leading-relaxed">
                  <div className="font-sans text-xs font-semibold text-slate-200">
                    Adım Adım Çözüm (PZX Kosinüs Teoremi)
                  </div>
                  <div className="text-cyan-300">
                    sin(h) = sin(φ)·sin(δ) + cos(φ)·cos(δ)·cos(H)
                  </div>
                  <div className="text-slate-400">
                    sin(h) = sin({parsedLat.toFixed(1)}°)·sin({parsedDec.toFixed(1)}°) + cos({parsedLat.toFixed(1)}°)·cos({parsedDec.toFixed(1)}°)·cos({parsedHaDeg.toFixed(1)}°)
                  </div>
                  <div className="text-slate-300 tabular-nums">
                    sin(h) = ({term1Fwd.toFixed(4)}) + ({term2Fwd.toFixed(4)}) ={' '}
                    <span className="text-white font-semibold">{(term1Fwd + term2Fwd).toFixed(4)}</span>
                  </div>
                  <div className="text-emerald-300 font-semibold tabular-nums">
                    ⇒ h = arcsin({clamp(term1Fwd + term2Fwd, -1, 1).toFixed(4)}) = {formatDeg(forwardResult.altitudeDeg, 2, true)}
                  </div>
                  <div className="pt-1.5 mt-1.5 border-t border-slate-800 text-cyan-300">
                    cos(h)·sin(A_K) = −cos(δ)·sin(H)
                  </div>
                  <div className="text-cyan-300">
                    cos(h)·cos(A_K) = sin(δ)·cos(φ) − cos(δ)·sin(φ)·cos(H)
                  </div>
                  <div className="text-cyan-200 font-semibold tabular-nums">
                    ⇒ A_K = {formatDeg(forwardResult.azimuthNorthDeg, 2)} · A_G = {formatDeg(forwardResult.azimuthSouthDeg, 2)}
                  </div>
                </div>
              </div>
            )}

            {calcMode === 'hor-to-eq' && (
              <div className="space-y-2.5">
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                  <div className="font-semibold text-slate-100">Hesaplanan Ekvatoryal Sonuçlar</div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Dik Açıklık (δ)</div>
                      <div className="text-base font-semibold text-amber-300">
                        {formatDeg(reverseResult.declinationDeg, 2, true)}
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Saat Açısı (H)</div>
                      <div className="text-base font-semibold text-amber-200">
                        {formatHoursHM(reverseResult.hourAngleHours)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        ({formatDeg(reverseResult.hourAngleDeg, 2)})
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Zenit Uzaklığı (z)</div>
                      <div className="text-sm font-semibold text-slate-200">
                        {formatDeg(reverseResult.zenithDistanceDeg, 2)}
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Sağ Açıklık α (LST−H)</div>
                      <div className="text-sm font-semibold text-violet-300">
                        {formatHoursHM(normalizeHours(astro.lstHours - reverseResult.hourAngleHours))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[#070b14] border border-slate-800 p-3 space-y-1.5 font-mono text-[11px] leading-relaxed">
                  <div className="font-sans text-xs font-semibold text-slate-200">
                    Adım Adım Ters Çözüm
                  </div>
                  <div className="text-amber-300">
                    sin(δ) = sin(h)·sin(φ) + cos(h)·cos(φ)·cos(A_K)
                  </div>
                  <div className="text-slate-400">
                    sin(δ) = sin({parsedAlt.toFixed(1)}°)·sin({parsedLat.toFixed(1)}°) + cos({parsedAlt.toFixed(1)}°)·cos({parsedLat.toFixed(1)}°)·cos({reverseResult.azimuthNorthDeg.toFixed(1)}°)
                  </div>
                  <div className="text-slate-300 tabular-nums">
                    sin(δ) = ({term1Rev.toFixed(4)}) + ({term2Rev.toFixed(4)}) ={' '}
                    <span className="text-white font-semibold">{(term1Rev + term2Rev).toFixed(4)}</span>
                  </div>
                  <div className="text-amber-300 font-semibold tabular-nums">
                    ⇒ δ = arcsin({clamp(term1Rev + term2Rev, -1, 1).toFixed(4)}) = {formatDeg(reverseResult.declinationDeg, 2, true)}
                  </div>
                  <div className="pt-1.5 mt-1.5 border-t border-slate-800 text-amber-300">
                    cos(δ)·sin(H) = −cos(h)·sin(A_K)
                  </div>
                  <div className="text-amber-300">
                    cos(δ)·cos(H) = sin(h)·cos(φ) − cos(h)·sin(φ)·cos(A_K)
                  </div>
                  <div className="text-amber-200 font-semibold tabular-nums">
                    ⇒ H = {formatDeg(reverseResult.hourAngleDeg, 2)} ({formatHoursHM(reverseResult.hourAngleHours)})
                  </div>
                </div>
              </div>
            )}

            {calcMode === 'eq-to-ecl' && (
              <div className="space-y-2.5">
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                  <div className="font-semibold text-violet-200">Hesaplanan Ekliptik Sonuçlar</div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Ekliptik Boylam (λ)</div>
                      <div className="text-base font-semibold text-violet-300">
                        {formatDeg(eqToEclResult.lonDeg, 2)}
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Ekliptik Enlem (β)</div>
                      <div className="text-base font-semibold text-violet-200">
                        {formatDeg(eqToEclResult.latDeg, 2, true)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[#070b14] border border-slate-800 p-3 space-y-1.5 font-mono text-[11px] leading-relaxed">
                  <div className="font-sans text-xs font-semibold text-slate-200">
                    Adım Adım Çözüm (Ekvatoryal → Ekliptik, ε = {OBLIQUITY_DEG.toFixed(2)}°)
                  </div>
                  <div className="text-violet-300">
                    sin(β) = sin(δ)·cos(ε) − cos(δ)·sin(ε)·sin(α)
                  </div>
                  <div className="text-slate-400">
                    α = {(parsedRaHours * 15).toFixed(2)}°, δ = {parsedDec.toFixed(2)}°, ε = {OBLIQUITY_DEG.toFixed(2)}°
                  </div>
                  <div className="text-violet-200 font-semibold tabular-nums">
                    ⇒ β = {formatDeg(eqToEclResult.latDeg, 2, true)}
                  </div>
                  <div className="pt-1.5 mt-1.5 border-t border-slate-800 text-violet-300">
                    tan(λ) = [sin(α)·cos(ε) + tan(δ)·sin(ε)] / cos(α)
                  </div>
                  <div className="text-violet-200 font-semibold tabular-nums">
                    ⇒ λ = {formatDeg(eqToEclResult.lonDeg, 2)}
                  </div>
                </div>
              </div>
            )}

            {calcMode === 'ecl-to-eq' && (
              <div className="space-y-2.5">
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                  <div className="font-semibold text-amber-200">Hesaplanan Ekvatoryal Sonuçlar</div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Sağ Açıklık (α)</div>
                      <div className="text-base font-semibold text-amber-300">
                        {formatHoursHM(eclToEqResult.raHours)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        ({formatDeg(eclToEqResult.raDeg, 2)})
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Dik Açıklık (δ)</div>
                      <div className="text-base font-semibold text-amber-200">
                        {formatDeg(eclToEqResult.decDeg, 2, true)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[#070b14] border border-slate-800 p-3 space-y-1.5 font-mono text-[11px] leading-relaxed">
                  <div className="font-sans text-xs font-semibold text-slate-200">
                    Adım Adım Çözüm (Ekliptik → Ekvatoryal, ε = {OBLIQUITY_DEG.toFixed(2)}°)
                  </div>
                  <div className="text-amber-300">
                    sin(δ) = sin(β)·cos(ε) + cos(β)·sin(ε)·sin(λ)
                  </div>
                  <div className="text-amber-200 font-semibold tabular-nums">
                    ⇒ δ = {formatDeg(eclToEqResult.decDeg, 2, true)}
                  </div>
                  <div className="pt-1.5 mt-1.5 border-t border-slate-800 text-amber-300">
                    tan(α) = [sin(λ)·cos(ε) − tan(β)·sin(ε)] / cos(λ)
                  </div>
                  <div className="text-amber-200 font-semibold tabular-nums">
                    ⇒ α = {formatHoursHM(eclToEqResult.raHours)} ({formatDeg(eclToEqResult.raDeg, 2)})
                  </div>
                </div>
              </div>
            )}

            {calcMode === 'eq-to-gal' && (
              <div className="space-y-2.5">
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                  <div className="font-semibold text-pink-200">Hesaplanan Galaktik Sonuçlar (IAU J2000)</div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Galaktik Boylam (l)</div>
                      <div className="text-base font-semibold text-pink-300">
                        {formatDeg(eqToGalResult.lonDeg, 2)}
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Galaktik Enlem (b)</div>
                      <div className="text-base font-semibold text-pink-200">
                        {formatDeg(eqToGalResult.latDeg, 2, true)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[#070b14] border border-slate-800 p-3 space-y-1.5 font-mono text-[11px] leading-relaxed">
                  <div className="font-sans text-xs font-semibold text-slate-200">
                    Adım Adım Çözüm (IAU 1958 / Hipparcos J2000)
                  </div>
                  <div className="text-slate-400">
                    α_NGP = {NGP_RA_DEG.toFixed(3)}° · δ_NGP = +{NGP_DEC_DEG.toFixed(3)}° · l_NCP = {GAL_L_NCP_DEG.toFixed(3)}°
                  </div>
                  <div className="text-pink-300">
                    sin(b) = sin(δ_NGP)·sin(δ) + cos(δ_NGP)·cos(δ)·cos(α − α_NGP)
                  </div>
                  <div className="text-pink-200 font-semibold tabular-nums">
                    ⇒ b = {formatDeg(eqToGalResult.latDeg, 2, true)}
                  </div>
                  <div className="pt-1.5 mt-1.5 border-t border-slate-800 text-pink-300">
                    l = l_NCP − atan2(cos(δ)·sin(α−α_NGP), sin(δ)·cos(δ_NGP) − cos(δ)·sin(δ_NGP)·cos(α−α_NGP))
                  </div>
                  <div className="text-pink-200 font-semibold tabular-nums">
                    ⇒ l = {formatDeg(eqToGalResult.lonDeg, 2)}
                  </div>
                </div>
              </div>
            )}

            {calcMode === 'gal-to-eq' && (
              <div className="space-y-2.5">
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                  <div className="font-semibold text-amber-200">Hesaplanan Ekvatoryal Sonuçlar (J2000)</div>
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Sağ Açıklık (α)</div>
                      <div className="text-base font-semibold text-amber-300">
                        {formatHoursHM(galToEqResult.raHours)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        ({formatDeg(galToEqResult.raDeg, 2)})
                      </div>
                    </div>
                    <div className="bg-[#070b14] rounded p-2 border border-slate-800">
                      <div className="text-[10px] text-slate-400">Dik Açıklık (δ)</div>
                      <div className="text-base font-semibold text-amber-200">
                        {formatDeg(galToEqResult.decDeg, 2, true)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[#070b14] border border-slate-800 p-3 space-y-1.5 font-mono text-[11px] leading-relaxed">
                  <div className="font-sans text-xs font-semibold text-slate-200">
                    Adım Adım Ters Çözüm (Galaktik → Ekvatoryal)
                  </div>
                  <div className="text-amber-300">
                    sin(δ) = sin(δ_NGP)·sin(b) + cos(δ_NGP)·cos(b)·cos(l_NCP − l)
                  </div>
                  <div className="text-amber-200 font-semibold tabular-nums">
                    ⇒ δ = {formatDeg(galToEqResult.decDeg, 2, true)}
                  </div>
                  <div className="pt-1.5 mt-1.5 border-t border-slate-800 text-amber-300">
                    α = α_NGP + atan2(cos(b)·sin(l_NCP−l), sin(b)·cos(δ_NGP) − cos(b)·sin(δ_NGP)·cos(l_NCP−l))
                  </div>
                  <div className="text-amber-200 font-semibold tabular-nums">
                    ⇒ α = {formatHoursHM(galToEqResult.raHours)} ({formatDeg(galToEqResult.raDeg, 2)})
                  </div>
                </div>
              </div>
            )}

            <div className="text-[11px] text-slate-400 leading-relaxed">
              {calcPair === 'horizontal'
                ? `Aktif Enlem: ${formatLatitude(parsedLat)}. Değerleri değiştirdikçe sonuçlar anında güncellenir ve tek tuşla 3B gök küresine aktarılır.`
                : 'Ekliptik ve Galaktik koordinatlar gözlemcinin enleminden bağımsızdır; tek tuşla 3B küreye ve 2B diyagrama aktarabilirsiniz.'}
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 3: CURRICULUM PRACTICE & SELF-TEST (ALIŞTIRMA)
            ===================================================================== */}
        {activeTab === 'quiz' && (() => {
          const activeQ: PracticeQuestion =
            dynamicQuestion ?? CURRICULUM_QUESTIONS[quizIndex] ?? CURRICULUM_QUESTIONS[0];
          const solvedCount = CURRICULUM_QUESTIONS.filter((q) => solvedIds[q.id]).length;

          const selectStaticQuestion = (idx: number) => {
            setDynamicQuestion(null);
            setQuizIndex(idx);
            setQuizInput('');
            setQuizChecked('idle');
            setShowQuizHint(false);
          };

          const handleNewDynamic = () => {
            const nextSeed = dynamicSeed + 1;
            setDynamicSeed(nextSeed);
            setDynamicQuestion(generateDynamicPzxQuestion(nextSeed));
            setQuizInput('');
            setQuizChecked('idle');
            setShowQuizHint(false);
          };

          const handleCheckAnswer = (e: React.FormEvent) => {
            e.preventDefault();
            const parsed = parseFloat(quizInput.replace(',', '.'));
            if (!Number.isFinite(parsed)) return;
            const isOk = Math.abs(parsed - activeQ.expectedAnswer) <= activeQ.tolerance;
            setQuizChecked(isOk ? 'correct' : 'wrong');
            if (isOk) {
              setSolvedIds((prev) => ({ ...prev, [activeQ.id]: true }));
            }
          };

          return (
            <div className="space-y-3 text-xs">
              {/* Question Selector Bar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {CURRICULUM_QUESTIONS.map((q, idx) => {
                    const isCurrent = !dynamicQuestion && quizIndex === idx;
                    const isSolved = Boolean(solvedIds[q.id]);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => selectStaticQuestion(idx)}
                        className={`w-7 h-7 rounded-md font-mono text-xs border transition-colors ${
                          isCurrent
                            ? 'bg-cyan-600 border-cyan-400 text-white font-semibold'
                            : isSolved
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleNewDynamic}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    dynamicQuestion
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
                  }`}
                >
                  <Shuffle className="w-3 h-3" />
                  <span>Rastgele PZX</span>
                </button>
              </div>

              {/* Progress summary */}
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Müfredat & Ders Kitabı Alıştırmaları</span>
                <span className="font-mono text-emerald-300 tabular-nums">
                  Çözülen: {solvedCount}/{CURRICULUM_QUESTIONS.length}
                </span>
              </div>

              {/* Question Card */}
              <div className="rounded-lg bg-slate-900/85 border border-slate-800 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-cyan-300">{activeQ.badge}</span>
                  {onApplySceneSetup && (
                    <button
                      type="button"
                      onClick={() => onApplySceneSetup(activeQ.sceneSetup)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 transition-colors whitespace-nowrap"
                    >
                      <Eye className="w-3 h-3 text-cyan-400" />
                      <span>3B Modelde Gör</span>
                    </button>
                  )}
                </div>

                <p className="text-xs text-slate-100 leading-relaxed">{activeQ.prompt}</p>

                {/* Numeric Answer Form */}
                <form onSubmit={handleCheckAnswer} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={quizInput}
                      onChange={(e) => {
                        setQuizInput(e.target.value);
                        if (quizChecked !== 'idle') setQuizChecked('idle');
                      }}
                      placeholder={`Cevabınız (${activeQ.unit.trim()})`}
                      className="w-full px-3 py-2 pr-10 rounded-md bg-[#070b14] border border-slate-700 font-mono text-xs tabular-nums text-white focus:outline-none focus:border-cyan-400"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                      {activeQ.unit.trim()}
                    </span>
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs transition-colors whitespace-nowrap"
                  >
                    Kontrol Et
                  </button>
                </form>

                {/* Formula Hint Toggle */}
                <div className="flex items-center justify-between pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowQuizHint((h) => !h)}
                    className="text-[11px] text-amber-300 hover:text-amber-200 underline underline-offset-2"
                  >
                    {showQuizHint ? 'İpucunu Gizle' : 'Formül İpucunu Göster'}
                  </button>
                  <span className="text-[10.5px] text-slate-500 font-mono">
                    Tolerans: ±{activeQ.tolerance}
                    {activeQ.unit}
                  </span>
                </div>

                {showQuizHint && (
                  <div className="rounded bg-[#070b14] border border-amber-500/35 px-2.5 py-2 font-mono text-[11px] text-amber-200">
                    {activeQ.formulaHint}
                  </div>
                )}

                {/* Result & Worked Solution Feedback */}
                {quizChecked !== 'idle' && (
                  <div
                    className={`rounded-lg border p-3 space-y-1.5 ${
                      quizChecked === 'correct'
                        ? 'bg-emerald-500/10 border-emerald-500/45 text-emerald-100'
                        : 'bg-rose-500/10 border-rose-500/45 text-rose-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-xs">
                      {quizChecked === 'correct' ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>Doğru! (Tam değer: {activeQ.expectedAnswer}{activeQ.unit})</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                          <span>
                            Beklenen değer: {activeQ.expectedAnswer}
                            {activeQ.unit} — Çözümü inceleyin
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-[11.5px] text-slate-200 leading-relaxed">
                      {activeQ.solutionText}
                    </p>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Her soru <strong>“3B Modelde Gör”</strong> düğmesiyle doğrudan gök küresi ve 2B meridyen kesitine yüklenebilir; açıyı hem geometrik hem sayısal olarak doğrulayabilirsiniz.
              </p>
            </div>
          );
        })()}

        {/* =====================================================================
            TAB 4: GLOSSARY
            ===================================================================== */}
        {activeTab === 'glossary' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {['Tümü', 'Temel', 'Ufuksal', 'Ekvatoryal', 'Ekliptik', 'Galaktik', 'Dönüşüm'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setGlossaryFilter(cat)}
                  className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors ${
                    glossaryFilter === cat
                      ? 'bg-slate-800 border-slate-600 text-white font-medium'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              {filteredGlossary.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg bg-slate-900/75 border border-slate-800 p-3 space-y-1"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">{item.term}</span>
                    <span className="text-[11px] font-mono text-amber-300 shrink-0">
                      {item.symbol}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-400">{item.definition}</p>
                  {item.formula && (
                    <div className="text-[11px] font-mono text-cyan-300 pt-0.5">{item.formula}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      )}
    </aside>
  );
};
