import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { PanelRightClose, PanelRightOpen, Sparkles } from 'lucide-react';
import {
  AzimuthOrigin,
  CoordinateSystemId,
  ECLIPTIC_PRESETS,
  GALACTIC_PRESETS,
  STAR_PRESETS,
  StarPreset,
  clamp,
  computeAstronomyState,
  computeLstFromDateAndSolarTime,
  computeSolarEphemeris,
  computeSolarTimeFromLst,
  eclipticToEquatorial,
  formatDeg,
  formatHoursHM,
  formatLatitude,
  galacticToEquatorial,
  horizontalToEquatorial,
  normalizeHours,
} from './astronomy/math';
import {
  CameraPresetId,
  GUIDED_STEPS,
  LayerFlags,
  PracticeQuestion,
} from './astronomy/lessons';
import type {
  ChatApiResponse,
  DiagramViewId,
  ModelCommand,
  ModelStateSnapshot,
} from './astronomy/aiBridge';
import { CelestialViewport } from './scene/CelestialViewport';
import { ControlDock, DockTab } from './components/ControlDock';
import { MeridianSection2D, SidePanelTab } from './components/MeridianSection2D';
import type { AiChatMessage } from './components/AiTutorChat';
import {
  auth,
  isAuthorizedAiUser,
  signInWithGoogleForAi,
  signOutFromAi,
} from './firebase';

const ALL_OBJECT_PRESETS: StarPreset[] = [
  ...STAR_PRESETS,
  ...ECLIPTIC_PRESETS,
  ...GALACTIC_PRESETS,
];

const INITIAL_LAYERS: LayerFlags = {
  showHorizontal: true,
  showEquatorial: true,
  showPzxTriangle: false,
  showDiurnalPath: true,
  showEcliptic: false,
  showGalactic: false,
  showAngleProofs: true,
  showLabels: true,
};

const SYSTEM_NAV_ITEMS: {
  id: CoordinateSystemId;
  label: string;
  shortLabel: string;
  activeBorder: string;
  activeText: string;
}[] = [
  {
    id: 'horizontal',
    label: 'Ufuksal (A, h)',
    shortLabel: 'Ufuksal',
    activeBorder: 'border-cyan-400',
    activeText: 'text-cyan-200',
  },
  {
    id: 'equatorial',
    label: 'Ekvatoryal (α, δ, H)',
    shortLabel: 'Ekvatoryal',
    activeBorder: 'border-amber-400',
    activeText: 'text-amber-200',
  },
  {
    id: 'ecliptic',
    label: 'Ekliptik (λ, β)',
    shortLabel: 'Ekliptik',
    activeBorder: 'border-violet-400',
    activeText: 'text-violet-200',
  },
  {
    id: 'galactic',
    label: 'Galaktik (l, b)',
    shortLabel: 'Galaktik',
    activeBorder: 'border-pink-400',
    activeText: 'text-pink-200',
  },
];

const CAMERA_NAV_ITEMS: { id: CameraPresetId; label: string }[] = [
  { id: 'isometric', label: '3B Perspektif' },
  { id: 'meridian-east', label: 'Meridyen Yanı' },
  { id: 'earth-side', label: 'Dünya Açısı' },
  { id: 'zenith-top', label: 'Üstten' },
];

export default function App() {
  // Active top-level astronomical coordinate system
  const [activeSystem, setActiveSystem] = useState<CoordinateSystemId>('horizontal');
  const [levelSystemPlane, setLevelSystemPlane] = useState<boolean>(false);

  // Core astronomical parameters (default: İstanbul +41°, visible star in East-South sky)
  const [latitudeDeg, setLatitudeDeg] = useState<number>(41);
  const [declinationDeg, setDeclinationDeg] = useState<number>(32);
  const [rightAscensionHours, setRightAscensionHours] = useState<number>(18.5);
  const [lstHours, setLstHours] = useState<number>(16.2); // H = 21.7h
  const [azimuthOrigin, setAzimuthOrigin] = useState<AzimuthOrigin>('N');

  // Calendar date & Solar tracking state (default: 21 Mart Vernal Equinox = day 80)
  const [dayOfYear, setDayOfYear] = useState<number>(80);
  const [trackingSun, setTrackingSun] = useState<boolean>(false);

  // 0 = Earth Axis Vertical (observer tilted on Earth), 1 = Horizon Flat (textbook celestial sphere)
  const [frameBlend, setFrameBlend] = useState<number>(1);
  const [isMorphAnimating, setIsMorphAnimating] = useState<boolean>(false);
  const morphRafRef = useRef<number>(0);

  const [layers, setLayers] = useState<LayerFlags>(INITIAL_LAYERS);

  // Playback & UI state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playSpeed, setPlaySpeed] = useState<number>(1.6);
  const [activeTab, setActiveTab] = useState<DockTab>('transform');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [sidePanelOpen, setSidePanelOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1180 : true
  );
  const [sidePanelTab, setSidePanelTab] = useState<SidePanelTab>('ai');
  const [diagramView, setDiagramView] = useState<DiagramViewId>('meridian');
  const [showRightAngles, setShowRightAngles] = useState<boolean>(true);
  const [showStarAngles, setShowStarAngles] = useState<boolean>(true);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  // AI Tutor Chat & Firebase Google Auth state
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isAiAuthorized = useMemo(() => isAuthorizedAiUser(firebaseUser), [firebaseUser]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!isAuthorizedAiUser(user)) {
        setAiMessages([]);
      }
    });
    return unsubscribe;
  }, []);

  const handleAiSignInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogleForAi();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Giriş penceresi kapatıldı. Devam etmek için tekrar deneyin.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Tarayıcı açılır pencereyi engelledi. Lütfen popup izni verip tekrar deneyin.');
      } else {
        setAuthError('Google ile giriş yapılamadı. Lütfen tekrar deneyin.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleAiSignOut = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutFromAi();
      setAiMessages([]);
    } catch {
      setAuthError('Çıkış yapılırken bir sorun oluştu.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  // Camera preset trigger
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('isometric');
  const [cameraRequestNonce, setCameraRequestNonce] = useState<number>(0);

  const solar = useMemo(() => computeSolarEphemeris(dayOfYear), [dayOfYear]);
  const localSolarHours = useMemo(
    () => computeSolarTimeFromLst(dayOfYear, lstHours),
    [dayOfYear, lstHours]
  );

  const activeDeclinationDeg = trackingSun ? solar.declinationDeg : declinationDeg;
  const activeRightAscensionHours = trackingSun ? solar.rightAscensionHours : rightAscensionHours;

  const astro = useMemo(
    () =>
      computeAstronomyState({
        latitudeDeg,
        declinationDeg: activeDeclinationDeg,
        rightAscensionHours: activeRightAscensionHours,
        lstHours,
        azimuthOrigin,
      }),
    [latitudeDeg, activeDeclinationDeg, activeRightAscensionHours, lstHours, azimuthOrigin]
  );

  const handleSelectCameraPreset = useCallback((preset: CameraPresetId) => {
    setCameraPreset(preset);
    setCameraRequestNonce((n) => n + 1);
  }, []);

  const stopMorphAnim = useCallback(() => {
    if (morphRafRef.current) {
      window.cancelAnimationFrame(morphRafRef.current);
      morphRafRef.current = 0;
    }
    setIsMorphAnimating(false);
  }, []);

  // Top-bar Coordinate System Switcher
  const handleSelectSystem = useCallback(
    (sys: CoordinateSystemId) => {
      stopMorphAnim();
      setActiveSystem(sys);
      if (sys === 'horizontal') {
        setLevelSystemPlane(false);
        setLayers({
          showHorizontal: true,
          showEquatorial: true,
          showPzxTriangle: false,
          showDiurnalPath: true,
          showEcliptic: false,
          showGalactic: false,
          showAngleProofs: true,
          showLabels: true,
        });
        setActiveTab((prev) => (prev === 'star' ? 'transform' : prev));
        handleSelectCameraPreset('isometric');
      } else if (sys === 'equatorial') {
        setLevelSystemPlane(false);
        setFrameBlend(1);
        setLayers({
          showHorizontal: false,
          showEquatorial: true,
          showPzxTriangle: false,
          showDiurnalPath: true,
          showEcliptic: true,
          showGalactic: false,
          showAngleProofs: false,
          showLabels: true,
        });
        setActiveTab('star');
        handleSelectCameraPreset('isometric');
      } else if (sys === 'ecliptic') {
        setLevelSystemPlane(true);
        setFrameBlend(1);
        setIsPlaying(false);
        setLayers({
          showHorizontal: false,
          showEquatorial: true,
          showPzxTriangle: false,
          showDiurnalPath: false,
          showEcliptic: true,
          showGalactic: false,
          showAngleProofs: false,
          showLabels: true,
        });
        setActiveTab('star');
        handleSelectCameraPreset('isometric');
      } else if (sys === 'galactic') {
        setLevelSystemPlane(true);
        setFrameBlend(1);
        setIsPlaying(false);
        setTrackingSun(false);
        setLayers({
          showHorizontal: false,
          showEquatorial: true,
          showPzxTriangle: false,
          showDiurnalPath: false,
          showEcliptic: false,
          showGalactic: true,
          showAngleProofs: false,
          showLabels: true,
        });
        setActiveTab('star');
        handleSelectCameraPreset('isometric');
      }
    },
    [handleSelectCameraPreset, stopMorphAnim]
  );

  const handleFrameBlendChange = useCallback(
    (val: number) => {
      stopMorphAnim();
      setLevelSystemPlane(false);
      setFrameBlend(val);
    },
    [stopMorphAnim]
  );

  // Sync 2D diagram sub-view when switching top-level coordinate system
  useEffect(() => {
    if (activeSystem === 'ecliptic') {
      setDiagramView('ecliptic-2d');
    } else if (activeSystem === 'galactic') {
      setDiagramView('galactic-2d');
    } else {
      setDiagramView((prev) =>
        prev === 'ecliptic-2d' || prev === 'galactic-2d' ? 'meridian' : prev
      );
    }
  }, [activeSystem]);

  // Smooth animated morph between Earth View (0) and Horizon View (1)
  const runAnimatedMorph = useCallback(
    (target: 'earth' | 'horizon' | 'toggle') => {
      stopMorphAnim();
      setLevelSystemPlane(false);
      const startVal = frameBlend;
      const targetVal =
        target === 'earth' ? 0 : target === 'horizon' ? 1 : startVal > 0.5 ? 0 : 1;
      const durationMs = 1900;
      const startTime = performance.now();

      if (targetVal === 0) {
        handleSelectCameraPreset('earth-side');
      } else {
        handleSelectCameraPreset('isometric');
      }

      setIsMorphAnimating(true);
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        setFrameBlend(startVal + (targetVal - startVal) * eased);
        if (t < 1) {
          morphRafRef.current = window.requestAnimationFrame(step);
        } else {
          morphRafRef.current = 0;
          setIsMorphAnimating(false);
        }
      };
      morphRafRef.current = window.requestAnimationFrame(step);
    },
    [frameBlend, handleSelectCameraPreset, stopMorphAnim]
  );

  const handleAnimateMorphToggle = useCallback(() => {
    runAnimatedMorph('toggle');
  }, [runAnimatedMorph]);

  useEffect(() => () => stopMorphAnim(), [stopMorphAnim]);

  const handleDayOfYearChange = useCallback(
    (nextDay: number, activateSunAndEcliptic = false) => {
      const preservedSolarHours = computeSolarTimeFromLst(dayOfYear, lstHours);
      setDayOfYear(nextDay);
      setLstHours(computeLstFromDateAndSolarTime(nextDay, preservedSolarHours));
      if (activateSunAndEcliptic) {
        setTrackingSun(true);
        setLayers((prev) => ({ ...prev, showEcliptic: true, showDiurnalPath: true }));
      }
    },
    [dayOfYear, lstHours]
  );

  const handleLocalSolarHoursChange = useCallback(
    (nextSolarHours: number) => {
      setLstHours(computeLstFromDateAndSolarTime(dayOfYear, nextSolarHours));
    },
    [dayOfYear]
  );

  const handleToggleTrackingSun = useCallback((trackSun: boolean) => {
    setTrackingSun(trackSun);
    if (trackSun) {
      setLayers((prev) => ({ ...prev, showEcliptic: true }));
    }
  }, []);

  const handleDeclinationChange = useCallback((dec: number) => {
    setTrackingSun(false);
    setDeclinationDeg(dec);
  }, []);

  const handleRightAscensionChange = useCallback((ra: number) => {
    setTrackingSun(false);
    setRightAscensionHours(ra);
  }, []);

  const handleEclipticChange = useCallback((lonDeg: number, latDeg: number) => {
    setTrackingSun(false);
    const eq = eclipticToEquatorial(lonDeg, latDeg);
    setRightAscensionHours(eq.raHours);
    setDeclinationDeg(eq.decDeg);
  }, []);

  const handleGalacticChange = useCallback((lonDeg: number, latDeg: number) => {
    setTrackingSun(false);
    const eq = galacticToEquatorial(lonDeg, latDeg);
    setRightAscensionHours(eq.raHours);
    setDeclinationDeg(eq.decDeg);
  }, []);

  const handleHourAngleChange = useCallback(
    (nextHaHours: number) => {
      setLstHours(normalizeHours(activeRightAscensionHours + nextHaHours));
    },
    [activeRightAscensionHours]
  );

  const handleAdvanceLst = useCallback((deltaHours: number) => {
    setLstHours((prev) => normalizeHours(prev + deltaHours));
  }, []);

  const handleToggleLayer = useCallback((key: keyof LayerFlags) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleApplyStarPreset = useCallback((preset: StarPreset) => {
    if (preset.category === 'sun') {
      const targetDay =
        preset.id === 'sun-summer' ? 172 : preset.id === 'sun-winter' ? 355 : 80;
      const sunEphem = computeSolarEphemeris(targetDay);
      setDayOfYear(targetDay);
      setTrackingSun(true);
      setLayers((prev) => ({ ...prev, showEcliptic: true, showDiurnalPath: true }));
      setLstHours(normalizeHours(sunEphem.rightAscensionHours + preset.defaultHourAngleHours));
    } else {
      setTrackingSun(false);
      setDeclinationDeg(preset.declinationDeg);
      setRightAscensionHours(preset.rightAscensionHours);
      setLstHours(normalizeHours(preset.rightAscensionHours + preset.defaultHourAngleHours));
    }
  }, []);

  const handleApplyCalculatorValues = useCallback(
    (vals: { latitudeDeg: number; declinationDeg: number; hourAngleHours: number }) => {
      setIsPlaying(false);
      setTrackingSun(false);
      setLatitudeDeg(vals.latitudeDeg);
      setDeclinationDeg(vals.declinationDeg);
      setLstHours(normalizeHours(rightAscensionHours + vals.hourAngleHours));
    },
    [rightAscensionHours]
  );

  const handleApplyEquatorialValues = useCallback(
    (vals: { raHours: number; decDeg: number }) => {
      setIsPlaying(false);
      setTrackingSun(false);
      setRightAscensionHours(normalizeHours(vals.raHours));
      setDeclinationDeg(vals.decDeg);
    },
    []
  );

  const handleApplySceneSetup = useCallback(
    (setup: PracticeQuestion['sceneSetup']) => {
      stopMorphAnim();
      setIsPlaying(false);
      setTrackingSun(false);
      setLatitudeDeg(setup.latitudeDeg);
      setDeclinationDeg(setup.declinationDeg);
      const nextRa = setup.rightAscensionHours ?? rightAscensionHours;
      if (setup.rightAscensionHours !== undefined) {
        setRightAscensionHours(setup.rightAscensionHours);
      }
      setLstHours(normalizeHours(nextRa + setup.hourAngleHours));
      setFrameBlend(setup.frameBlend);
      if (setup.activeSystem) {
        setActiveSystem(setup.activeSystem);
      }
      if (setup.levelSystemPlane !== undefined) {
        setLevelSystemPlane(setup.levelSystemPlane);
      }
      if (setup.layers) {
        setLayers((prev) => ({ ...prev, ...setup.layers }));
      }
      handleSelectCameraPreset(setup.cameraPreset);
    },
    [rightAscensionHours, handleSelectCameraPreset, stopMorphAnim]
  );

  const handleSelectStep = useCallback(
    (idx: number) => {
      const step = GUIDED_STEPS[idx];
      if (!step) return;
      stopMorphAnim();
      setActiveStepIndex(idx);
      setIsPlaying(false);
      setTrackingSun(false);
      setActiveSystem(step.activeSystem);
      setLevelSystemPlane(Boolean(step.levelSystemPlane));
      setFrameBlend(step.frameBlend);
      setLatitudeDeg(step.latitudeDeg);
      setDeclinationDeg(step.declinationDeg);
      const nextRa = step.rightAscensionHours ?? rightAscensionHours;
      if (step.rightAscensionHours !== undefined) {
        setRightAscensionHours(step.rightAscensionHours);
      }
      setLstHours(normalizeHours(nextRa + step.hourAngleHours));
      setLayers((prev) => ({ ...prev, ...step.layers }));
      handleSelectCameraPreset(step.cameraPreset);
    },
    [rightAscensionHours, handleSelectCameraPreset, stopMorphAnim]
  );

  const handleResetAll = useCallback(() => {
    stopMorphAnim();
    setIsPlaying(false);
    setTrackingSun(false);
    setActiveSystem('horizontal');
    setLevelSystemPlane(false);
    setDayOfYear(80);
    setLatitudeDeg(41);
    setDeclinationDeg(32);
    setRightAscensionHours(18.5);
    setLstHours(16.2);
    setAzimuthOrigin('N');
    setFrameBlend(1);
    setLayers(INITIAL_LAYERS);
    setActiveStepIndex(0);
    handleSelectCameraPreset('isometric');
  }, [handleSelectCameraPreset, stopMorphAnim]);

  // Execute validated full-program AI commands directly on the live 3D & 2D model
  const executeAiCommands = useCallback(
    (commands: ModelCommand[]) => {
      // Track sequential state locally across multiple commands in the same turn
      let curLat = latitudeDeg;
      let curDec = declinationDeg;
      let curRa = rightAscensionHours;
      let curLst = lstHours;
      let curDay = dayOfYear;
      let curTrackSun = trackingSun;
      let curAzOrigin = azimuthOrigin;

      for (const cmd of commands) {
        if (cmd.type === 'reset_scene') {
          handleResetAll();
          curLat = 41;
          curDec = 32;
          curRa = 18.5;
          curLst = 16.2;
          curDay = 80;
          curTrackSun = false;
          curAzOrigin = 'N';
          continue;
        }

        if (cmd.type === 'load_guided_step') {
          handleSelectStep(clamp(cmd.payload.stepNumber - 1, 0, GUIDED_STEPS.length - 1));
          continue;
        }

        if (cmd.type === 'animate_morph') {
          runAnimatedMorph(cmd.payload.target);
          continue;
        }

        if (cmd.type === 'control_side_panel') {
          const p = cmd.payload;
          if (p.diagramView) setDiagramView(p.diagramView);
          if (p.showRightAngles !== undefined) setShowRightAngles(p.showRightAngles);
          if (p.showStarAngles !== undefined) setShowStarAngles(p.showStarAngles);
          if (p.tab) {
            setSidePanelTab(p.tab);
            setSidePanelOpen(true);
          } else if (p.open !== undefined) {
            setSidePanelOpen(p.open);
          }
          continue;
        }

        if (cmd.type === 'select_preset_object') {
          const found = ALL_OBJECT_PRESETS.find((p) => p.id === cmd.payload.presetId);
          if (found) {
            handleApplyStarPreset(found);
            if (found.category === 'sun') {
              curDay = found.id === 'sun-summer' ? 172 : found.id === 'sun-winter' ? 355 : 80;
              curTrackSun = true;
              const sunEphem = computeSolarEphemeris(curDay);
              curLst = normalizeHours(sunEphem.rightAscensionHours + found.defaultHourAngleHours);
            } else {
              curTrackSun = false;
              curDec = found.declinationDeg;
              curRa = found.rightAscensionHours;
              curLst = normalizeHours(found.rightAscensionHours + found.defaultHourAngleHours);
            }
          }
          continue;
        }

        if (cmd.type === 'set_object_coordinates') {
          stopMorphAnim();
          const p = cmd.payload;
          if (p.latitudeDeg !== undefined) {
            curLat = clamp(p.latitudeDeg, -90, 90);
            setLatitudeDeg(curLat);
          }
          if (p.azimuthOrigin) {
            curAzOrigin = p.azimuthOrigin;
            setAzimuthOrigin(curAzOrigin);
          }
          curTrackSun = false;
          setTrackingSun(false);

          if (p.system === 'ecliptic') {
            const eq = eclipticToEquatorial(p.lonOrRaDeg, p.latOrDecDeg);
            curRa = eq.raHours;
            curDec = eq.decDeg;
            setRightAscensionHours(curRa);
            setDeclinationDeg(curDec);
            if (p.switchToSystem) {
              handleSelectSystem('ecliptic');
            }
          } else if (p.system === 'galactic') {
            const eq = galacticToEquatorial(p.lonOrRaDeg, p.latOrDecDeg);
            curRa = eq.raHours;
            curDec = eq.decDeg;
            setRightAscensionHours(curRa);
            setDeclinationDeg(curDec);
            if (p.switchToSystem) {
              handleSelectSystem('galactic');
            }
          } else if (p.system === 'horizontal') {
            const rev = horizontalToEquatorial(curLat, p.lonOrRaDeg, p.latOrDecDeg, curAzOrigin);
            curDec = rev.declinationDeg;
            curLst = normalizeHours(curRa + rev.hourAngleHours);
            setDeclinationDeg(curDec);
            setLstHours(curLst);
            if (p.switchToSystem) {
              handleSelectSystem('horizontal');
            }
          } else {
            curRa = normalizeHours(p.lonOrRaDeg / 15);
            curDec = clamp(p.latOrDecDeg, -90, 90);
            setRightAscensionHours(curRa);
            setDeclinationDeg(curDec);
            if (p.switchToSystem) {
              handleSelectSystem('equatorial');
            }
          }
          continue;
        }

        if (cmd.type === 'configure_scene') {
          stopMorphAnim();
          const p = cmd.payload;

          // If switching active coordinate system, apply its clean defaults first, then override with explicit fields
          if (p.activeSystem) {
            handleSelectSystem(p.activeSystem);
          }
          if (p.levelSystemPlane !== undefined) {
            setLevelSystemPlane(p.levelSystemPlane);
          }
          if (p.latitudeDeg !== undefined) {
            curLat = clamp(p.latitudeDeg, -90, 90);
            setLatitudeDeg(curLat);
          }
          if (p.dayOfYear !== undefined) {
            const preservedSolar = computeSolarTimeFromLst(curDay, curLst);
            curDay = Math.round(clamp(p.dayOfYear, 1, 365));
            setDayOfYear(curDay);
            if (
              p.localSolarHours === undefined &&
              p.hourAngleHours === undefined &&
              p.lstHours === undefined
            ) {
              curLst = computeLstFromDateAndSolarTime(curDay, preservedSolar);
              setLstHours(curLst);
            }
          }
          if (p.trackingSun !== undefined) {
            curTrackSun = p.trackingSun;
            setTrackingSun(curTrackSun);
            if (curTrackSun) {
              setLayers((prev) => ({ ...prev, showEcliptic: true, showDiurnalPath: true }));
            }
          }
          if (p.declinationDeg !== undefined) {
            curDec = clamp(p.declinationDeg, -90, 90);
            setDeclinationDeg(curDec);
            if (p.trackingSun === undefined) {
              curTrackSun = false;
              setTrackingSun(false);
            }
          }
          if (p.rightAscensionHours !== undefined) {
            curRa = normalizeHours(p.rightAscensionHours);
            setRightAscensionHours(curRa);
            if (p.trackingSun === undefined) {
              curTrackSun = false;
              setTrackingSun(false);
            }
          }
          if (p.localSolarHours !== undefined) {
            curLst = computeLstFromDateAndSolarTime(curDay, p.localSolarHours);
            setLstHours(curLst);
          } else if (p.hourAngleHours !== undefined) {
            const effRa = curTrackSun
              ? computeSolarEphemeris(curDay).rightAscensionHours
              : curRa;
            curLst = normalizeHours(effRa + p.hourAngleHours);
            setLstHours(curLst);
          } else if (p.lstHours !== undefined) {
            curLst = normalizeHours(p.lstHours);
            setLstHours(curLst);
          }
          if (p.azimuthOrigin) {
            curAzOrigin = p.azimuthOrigin;
            setAzimuthOrigin(curAzOrigin);
          }
          if (p.frameBlend !== undefined) {
            setLevelSystemPlane(false);
            setFrameBlend(clamp(p.frameBlend, 0, 1));
          }
          if (p.layers) {
            setLayers((prev) => ({ ...prev, ...p.layers }));
          }
          if (p.isPlaying !== undefined) {
            setIsPlaying(p.isPlaying);
          }
          if (p.playSpeed !== undefined) {
            setPlaySpeed(clamp(p.playSpeed, 0.3, 4.0));
          }
          if (p.cameraPreset) {
            handleSelectCameraPreset(p.cameraPreset);
          }
        }
      }
    },
    [
      azimuthOrigin,
      dayOfYear,
      declinationDeg,
      handleApplyStarPreset,
      handleResetAll,
      handleSelectCameraPreset,
      handleSelectStep,
      handleSelectSystem,
      latitudeDeg,
      lstHours,
      rightAscensionHours,
      runAnimatedMorph,
      stopMorphAnim,
      trackingSun,
    ]
  );

  // Send user chat message to server-side Gemini astronomy tutor & apply live model updates
  const handleSendAiMessage = useCallback(
    async (text: string) => {
      const userMsg: AiChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text,
      };
      const priorHistory = aiMessages
        .filter((m) => !m.error)
        .slice(-12)
        .map((m) => ({ role: m.role, text: m.text }));

      setAiMessages((prev) => [...prev, userMsg]);
      setAiLoading(true);

      const snapshot: ModelStateSnapshot = {
        activeSystem,
        levelSystemPlane,
        latitudeDeg,
        declinationDeg: activeDeclinationDeg,
        rightAscensionHours: activeRightAscensionHours,
        lstHours,
        hourAngleHours: astro.hourAngleHours,
        dayOfYear,
        dateLabel: solar.dateLabel,
        localSolarHours,
        trackingSun,
        azimuthOrigin,
        frameBlend,
        cameraPreset,
        isPlaying,
        playSpeed,
        layers,
        sidePanelOpen,
        sidePanelTab,
        diagramView,
        altitudeDeg: astro.altitudeDeg,
        azimuthNorthDeg: astro.azimuthNorthDeg,
        azimuthSouthDeg: astro.azimuthSouthDeg,
        eclipticLonDeg: astro.eclipticLonDeg,
        eclipticLatDeg: astro.eclipticLatDeg,
        galacticLonDeg: astro.galacticLonDeg,
        galacticLatDeg: astro.galacticLatDeg,
        hMaxDeg: astro.hMaxDeg,
        hMinDeg: astro.hMinDeg,
        visibleDurationHours: astro.visibleDurationHours,
        starRegimeLabel: astro.starRegimeLabel,
      };

      const currentUser = auth.currentUser;
      if (!currentUser || !isAuthorizedAiUser(currentUser)) {
        setAiMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: 'Erişiminiz yok. Yapay zeka asistanını kullanmak için yetkili Google hesabıyla giriş yapmalısınız.',
            error: true,
          },
        ]);
        setAiLoading(false);
        return;
      }

      try {
        const idToken = await currentUser.getIdToken();
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            message: text,
            history: priorHistory,
            currentState: snapshot,
          }),
        });
        const data = (await res.json()) as ChatApiResponse;
        if (!res.ok || data.error) {
          throw new Error(data.error || 'Sunucu yanıt vermedi.');
        }

        if (Array.isArray(data.actions) && data.actions.length > 0) {
          executeAiCommands(data.actions);
        }

        const assistantMsg: AiChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          actions: data.actions,
          actionSummaries: data.actionSummaries,
          demoSteps: data.demoSteps,
          suggestedDiagramView: data.suggestedDiagramView,
        };
        setAiMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        const errMsg =
          err instanceof Error
            ? err.message
            : 'Yapay zeka servisine ulaşılamadı. Lütfen tekrar deneyin.';
        setAiMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: errMsg,
            error: true,
          },
        ]);
      } finally {
        setAiLoading(false);
      }
    },
    [
      activeDeclinationDeg,
      activeRightAscensionHours,
      activeSystem,
      aiMessages,
      astro,
      azimuthOrigin,
      cameraPreset,
      dayOfYear,
      diagramView,
      executeAiCommands,
      frameBlend,
      isPlaying,
      latitudeDeg,
      layers,
      levelSystemPlane,
      localSolarHours,
      lstHours,
      playSpeed,
      sidePanelOpen,
      sidePanelTab,
      solar.dateLabel,
      trackingSun,
    ]
  );

  // Keyboard shortcuts: H = hide/show dock, Space = play/pause diurnal motion
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#070b14] text-slate-100 select-none flex flex-col">
      {/* Top 3-Zone Bar: Brand — 4 Coordinate Systems Switcher — 2D Panel Action */}
      <header className="relative z-40 h-12 px-4 sm:px-5 flex items-center justify-between gap-4 sm:gap-8 bg-[#070b14] border-b border-slate-800/90 shrink-0">
        {/* Zone 1: Single-line Brand Title */}
        <h1 className="text-sm sm:text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          Gök Küresi Modeli
        </h1>

        {/* Zone 2: 4 Astronomical Coordinate System Switcher Links */}
        <nav
          aria-label="Astronomik koordinat sistemleri"
          className="flex items-center gap-3 sm:gap-6 text-xs font-medium text-slate-400 overflow-x-auto no-scrollbar"
        >
          {SYSTEM_NAV_ITEMS.map((item) => {
            const isActive = activeSystem === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSystem(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? `${item.activeText} ${item.activeBorder}`
                    : 'border-transparent hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                <span className="hidden md:inline">{item.label}</span>
                <span className="md:hidden">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: AI Assistant & 2D Panel Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (sidePanelOpen && sidePanelTab === 'ai') {
                setSidePanelOpen(false);
              } else {
                setSidePanelTab('ai');
                setSidePanelOpen(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
              sidePanelOpen && sidePanelTab === 'ai'
                ? 'bg-cyan-600 border-cyan-500 text-white'
                : 'bg-slate-900 border-cyan-500/40 text-cyan-200 hover:border-cyan-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Asistan</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (sidePanelOpen && sidePanelTab !== 'ai') {
                setSidePanelOpen(false);
              } else {
                if (sidePanelTab === 'ai') setSidePanelTab('diagram');
                setSidePanelOpen(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
              sidePanelOpen && sidePanelTab !== 'ai'
                ? 'bg-slate-800 border-slate-500 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
            }`}
          >
            {sidePanelOpen && sidePanelTab !== 'ai' ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">2B & Hesapla</span>
            <span className="sm:hidden">2B</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Left 3D Stage (flex-1) + Right 2D/Calculator Panel (zero overlap!) */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* Left Zone: Full 3D Celestial Sphere Stage + Quiet Telemetry + Stage-Centered Bottom Dock */}
        <main className="relative flex-1 min-w-0 h-full overflow-hidden">
          {/* Quiet Unboxed Live Coordinate Telemetry Strip (Top-Left of 3D stage, adapts to active system) */}
          <div
            aria-live="polite"
            className="absolute top-3 left-4 z-10 pointer-events-none flex flex-col gap-0.5 text-xs max-w-[68%]"
          >
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono tabular-nums text-slate-300">
              {activeSystem === 'horizontal' && (
                <>
                  <span>
                    <span className="text-slate-500">φ </span>
                    <span className="text-emerald-300 font-medium">
                      {formatLatitude(astro.latitudeDeg)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">A({azimuthOrigin}) </span>
                    <span className="text-cyan-300 font-medium">
                      {formatDeg(astro.activeAzimuthDeg, 1)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">h </span>
                    <span className="text-cyan-200 font-medium">
                      {formatDeg(astro.altitudeDeg, 1, true)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">δ </span>
                    <span className="text-amber-300 font-medium">
                      {formatDeg(astro.declinationDeg, 1, true)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">H </span>
                    <span className="text-amber-200 font-medium">
                      {formatHoursHM(astro.hourAngleHours)}
                    </span>
                  </span>
                </>
              )}

              {activeSystem === 'equatorial' && (
                <>
                  <span>
                    <span className="text-slate-500">α </span>
                    <span className="text-violet-300 font-medium">
                      {formatHoursHM(astro.rightAscensionHours)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">δ </span>
                    <span className="text-amber-300 font-medium">
                      {formatDeg(astro.declinationDeg, 1, true)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">H </span>
                    <span className="text-amber-200 font-medium">
                      {formatHoursHM(astro.hourAngleHours)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">LST </span>
                    <span className="text-slate-200 font-medium">
                      {formatHoursHM(astro.lstHours)}
                    </span>
                  </span>
                </>
              )}

              {activeSystem === 'ecliptic' && (
                <>
                  <span>
                    <span className="text-slate-500">λ </span>
                    <span className="text-violet-300 font-semibold">
                      {formatDeg(astro.eclipticLonDeg, 2)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">β </span>
                    <span className="text-violet-200 font-semibold">
                      {formatDeg(astro.eclipticLatDeg, 2, true)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">α </span>
                    <span className="text-amber-200 font-medium">
                      {formatHoursHM(astro.rightAscensionHours)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">δ </span>
                    <span className="text-amber-300 font-medium">
                      {formatDeg(astro.declinationDeg, 1, true)}
                    </span>
                  </span>
                </>
              )}

              {activeSystem === 'galactic' && (
                <>
                  <span>
                    <span className="text-slate-500">l </span>
                    <span className="text-pink-300 font-semibold">
                      {formatDeg(astro.galacticLonDeg, 2)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">b </span>
                    <span className="text-pink-200 font-semibold">
                      {formatDeg(astro.galacticLatDeg, 2, true)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">α </span>
                    <span className="text-amber-200 font-medium">
                      {formatHoursHM(astro.rightAscensionHours)}
                    </span>
                  </span>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <span>
                    <span className="text-slate-500">δ </span>
                    <span className="text-amber-300 font-medium">
                      {formatDeg(astro.declinationDeg, 1, true)}
                    </span>
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              {activeSystem === 'ecliptic' ? (
                <>
                  <span className="text-violet-300">Tutulum (Ekliptik) · ε = 23.44°</span>
                  <span aria-hidden="true">·</span>
                  <span>{levelSystemPlane ? 'Ekliptik Düzlem Yatay (NEP ↑)' : 'Gözlemci Göğünde'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-yellow-200/90 font-mono">
                    {solar.dateLabel} (λ☉={solar.eclipticLongitudeDeg.toFixed(0)}°)
                  </span>
                </>
              ) : activeSystem === 'galactic' ? (
                <>
                  <span className="text-pink-300">Samanyolu (IAU J2000) · i_G = 62.87°</span>
                  <span aria-hidden="true">·</span>
                  <span>{levelSystemPlane ? 'Galaktik Düzlem Yatay (NGP ↑)' : 'Gözlemci Göğünde'}</span>
                </>
              ) : (
                <>
                  <span className="text-yellow-200/90 font-mono">
                    {solar.dateLabel} · {formatHoursHM(localSolarHours)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{trackingSun ? '☉ Güneş Takibi' : astro.starRegimeLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{astro.isAboveHorizon ? 'Ufuk Üstünde' : 'Ufuk Altında'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {levelSystemPlane
                      ? 'Ekvator Yatay (NCP ↑)'
                      : frameBlend < 0.2
                      ? 'Dünya Merkezli Bakış'
                      : frameBlend > 0.8
                      ? 'Ufuksal Gök Küresi'
                      : `Dönüşüm %${Math.round(frameBlend * 100)}`}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Compact Top-Right Camera Angle Bar + Quiet Arc Legend */}
          <div className="absolute top-3 right-4 z-10 flex flex-col items-end gap-1.5">
            <div
              aria-label="Kamera açıları"
              className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-[#0a0f1d]/90 border border-slate-800 px-1 py-0.5 text-[11px]"
            >
              {CAMERA_NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectCameraPreset(item.id)}
                  className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                    cameraPreset === item.id
                      ? 'bg-slate-800 text-cyan-200 font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div
              aria-label="3B renk açıklaması"
              className="hidden xl:flex items-center gap-3 pointer-events-none text-[10.5px] text-slate-400"
            >
              {layers.showHorizontal && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" aria-hidden="true" />
                  <span>Ufuksal</span>
                </span>
              )}
              {layers.showEquatorial && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-amber-400 inline-block" aria-hidden="true" />
                  <span>Ekvatoryal</span>
                </span>
              )}
              {(layers.showEcliptic || activeSystem === 'ecliptic') && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-violet-400 inline-block" aria-hidden="true" />
                  <span>Ekliptik</span>
                </span>
              )}
              {(layers.showGalactic || activeSystem === 'galactic') && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-pink-400 inline-block" aria-hidden="true" />
                  <span>Galaktik</span>
                </span>
              )}
              {layers.showPzxTriangle && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-rose-400 inline-block" aria-hidden="true" />
                  <span>PZX</span>
                </span>
              )}
            </div>
          </div>

          <CelestialViewport
            astro={astro}
            solar={solar}
            trackingSun={trackingSun}
            azimuthOrigin={azimuthOrigin}
            activeSystem={activeSystem}
            levelSystemPlane={levelSystemPlane}
            frameBlend={frameBlend}
            layers={layers}
            isPlaying={isPlaying}
            playSpeedHoursPerSec={playSpeed}
            onAdvanceLst={handleAdvanceLst}
            cameraPreset={cameraPreset}
            cameraRequestNonce={cameraRequestNonce}
            highlightTermId={null}
          />

          {/* Stage-Centered Collapsible Bottom Control Dock (never collides with right panel!) */}
          <ControlDock
            activeSystem={activeSystem}
            levelSystemPlane={levelSystemPlane}
            onToggleLevelSystemPlane={setLevelSystemPlane}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            collapsed={dockCollapsed}
            onToggleCollapsed={() => setDockCollapsed((c) => !c)}
            astro={astro}
            solar={solar}
            dayOfYear={dayOfYear}
            localSolarHours={localSolarHours}
            trackingSun={trackingSun}
            onDayOfYearChange={handleDayOfYearChange}
            onLocalSolarHoursChange={handleLocalSolarHoursChange}
            onToggleTrackingSun={handleToggleTrackingSun}
            frameBlend={frameBlend}
            isMorphAnimating={isMorphAnimating}
            onFrameBlendChange={handleFrameBlendChange}
            onAnimateMorphToggle={handleAnimateMorphToggle}
            onLatitudeChange={setLatitudeDeg}
            onDeclinationChange={handleDeclinationChange}
            onHourAngleChange={handleHourAngleChange}
            onRightAscensionChange={handleRightAscensionChange}
            onEclipticChange={handleEclipticChange}
            onGalacticChange={handleGalacticChange}
            azimuthOrigin={azimuthOrigin}
            onAzimuthOriginChange={setAzimuthOrigin}
            isPlaying={isPlaying}
            onTogglePlaying={() => setIsPlaying((p) => !p)}
            playSpeed={playSpeed}
            onPlaySpeedChange={setPlaySpeed}
            layers={layers}
            onToggleLayer={handleToggleLayer}
            onApplyStarPreset={handleApplyStarPreset}
            activeStepIndex={activeStepIndex}
            onSelectStep={handleSelectStep}
            onSelectCameraPreset={handleSelectCameraPreset}
            onResetAll={handleResetAll}
          />
        </main>

        {/* Right Zone: Non-overlapping Split-Pane AI Tutor, 2D Diagrams & Multi-System Calculator */}
        <MeridianSection2D
          activeSystem={activeSystem}
          astro={astro}
          solar={solar}
          trackingSun={trackingSun}
          azimuthOrigin={azimuthOrigin}
          frameBlend={frameBlend}
          isOpen={sidePanelOpen}
          activeTab={sidePanelTab}
          onTabChange={setSidePanelTab}
          diagramView={diagramView}
          onDiagramViewChange={setDiagramView}
          showRightAngles={showRightAngles}
          onShowRightAnglesChange={setShowRightAngles}
          showStarAngles={showStarAngles}
          onShowStarAnglesChange={setShowStarAngles}
          onClose={() => setSidePanelOpen(false)}
          onApplyValues={handleApplyCalculatorValues}
          onApplyEquatorial={handleApplyEquatorialValues}
          onApplySceneSetup={handleApplySceneSetup}
          aiMessages={aiMessages}
          aiLoading={aiLoading}
          onSendAiMessage={handleSendAiMessage}
          onExecuteAiCommands={executeAiCommands}
          onClearAiChat={() => setAiMessages([])}
          aiAuthReady={authReady}
          aiAuthUser={
            firebaseUser
              ? {
                  email: firebaseUser.email,
                  displayName: firebaseUser.displayName,
                  emailVerified: firebaseUser.emailVerified,
                }
              : null
          }
          aiAuthorized={isAiAuthorized}
          aiAuthBusy={authBusy}
          aiAuthError={authError}
          onAiSignInWithGoogle={handleAiSignInWithGoogle}
          onAiSignOut={handleAiSignOut}
        />
      </div>
    </div>
  );
}
