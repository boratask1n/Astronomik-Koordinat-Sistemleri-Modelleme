import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen } from 'lucide-react';
import {
  AzimuthOrigin,
  StarPreset,
  computeAstronomyState,
  formatDeg,
  formatHoursHM,
  formatLatitude,
  normalizeHours,
} from './astronomy/math';
import {
  CameraPresetId,
  GUIDED_STEPS,
  LayerFlags,
} from './astronomy/lessons';
import { CelestialViewport } from './scene/CelestialViewport';
import { ControlDock, DockTab } from './components/ControlDock';
import { MeridianSection2D } from './components/MeridianSection2D';

const INITIAL_LAYERS: LayerFlags = {
  showHorizontal: true,
  showEquatorial: true,
  showPzxTriangle: false,
  showDiurnalPath: true,
  showEcliptic: false,
  showAngleProofs: true,
  showLabels: true,
};

const CAMERA_NAV_ITEMS: { id: CameraPresetId; label: string }[] = [
  { id: 'isometric', label: '3B Perspektif' },
  { id: 'meridian-east', label: 'Meridyen Yanı' },
  { id: 'earth-side', label: 'Dünya Açısı' },
  { id: 'zenith-top', label: 'Zenit Üstü' },
];

export default function App() {
  // Core astronomical parameters (default: İstanbul +41°, Vega-like visible star in East-South sky)
  const [latitudeDeg, setLatitudeDeg] = useState<number>(41);
  const [declinationDeg, setDeclinationDeg] = useState<number>(32);
  const [rightAscensionHours, setRightAscensionHours] = useState<number>(18.5);
  const [lstHours, setLstHours] = useState<number>(16.2); // H = LST - RA = 21.7h (rising in East)
  const [azimuthOrigin, setAzimuthOrigin] = useState<AzimuthOrigin>('N');

  // 0 = Earth Axis Vertical (observer tilted on Earth), 1 = Horizon Flat (textbook celestial sphere)
  const [frameBlend, setFrameBlend] = useState<number>(1);
  const [layers, setLayers] = useState<LayerFlags>(INITIAL_LAYERS);

  // Playback & UI state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<DockTab>('transform');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [proofDrawerOpen, setProofDrawerOpen] = useState<boolean>(false);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  // Camera preset trigger
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('isometric');
  const [cameraRequestNonce, setCameraRequestNonce] = useState<number>(0);

  const astro = useMemo(
    () =>
      computeAstronomyState({
        latitudeDeg,
        declinationDeg,
        rightAscensionHours,
        lstHours,
        azimuthOrigin,
      }),
    [latitudeDeg, declinationDeg, rightAscensionHours, lstHours, azimuthOrigin]
  );

  const handleSelectCameraPreset = useCallback((preset: CameraPresetId) => {
    setCameraPreset(preset);
    setCameraRequestNonce((n) => n + 1);
  }, []);

  const handleHourAngleChange = useCallback(
    (nextHaHours: number) => {
      setLstHours(normalizeHours(rightAscensionHours + nextHaHours));
    },
    [rightAscensionHours]
  );

  const handleAdvanceLst = useCallback((deltaHours: number) => {
    setLstHours((prev) => normalizeHours(prev + deltaHours));
  }, []);

  const handleToggleLayer = useCallback((key: keyof LayerFlags) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleApplyStarPreset = useCallback((preset: StarPreset) => {
    setDeclinationDeg(preset.declinationDeg);
    setRightAscensionHours(preset.rightAscensionHours);
    setLstHours(normalizeHours(preset.rightAscensionHours + preset.defaultHourAngleHours));
  }, []);

  const handleSelectStep = useCallback(
    (idx: number) => {
      const step = GUIDED_STEPS[idx];
      if (!step) return;
      setActiveStepIndex(idx);
      setIsPlaying(false);
      setFrameBlend(step.frameBlend);
      setLatitudeDeg(step.latitudeDeg);
      setDeclinationDeg(step.declinationDeg);
      setLstHours(normalizeHours(rightAscensionHours + step.hourAngleHours));
      setLayers((prev) => ({ ...prev, ...step.layers }));
      handleSelectCameraPreset(step.cameraPreset);
    },
    [rightAscensionHours, handleSelectCameraPreset]
  );

  const handleResetAll = useCallback(() => {
    setIsPlaying(false);
    setLatitudeDeg(41);
    setDeclinationDeg(32);
    setRightAscensionHours(18.5);
    setLstHours(16.2);
    setAzimuthOrigin('N');
    setFrameBlend(1);
    setLayers(INITIAL_LAYERS);
    setActiveStepIndex(0);
    handleSelectCameraPreset('isometric');
  }, [handleSelectCameraPreset]);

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
    <div className="relative w-screen h-screen overflow-hidden bg-[#070b14] text-slate-100 select-none">
      {/* Top 3-Zone Bar */}
      <header className="fixed top-0 inset-x-0 z-20 h-12 px-5 flex items-center justify-between gap-8 bg-[#070b14]/92 border-b border-slate-800/80">
        {/* Zone 1: Single-line Brand Title */}
        <h1 className="text-sm sm:text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          Gök Küresi Modeli
        </h1>

        {/* Zone 2: 4 Single-line Camera View Navigation Links */}
        <nav aria-label="Kamera açıları" className="hidden lg:flex items-center gap-6 text-xs font-medium text-slate-400">
          {CAMERA_NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectCameraPreset(item.id)}
              className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 ${
                cameraPreset === item.id
                  ? 'text-slate-100 border-cyan-400'
                  : 'border-transparent hover:text-slate-200 hover:border-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 Primary Action (2B Kesit & İspat) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setProofDrawerOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
              proofDrawerOpen
                ? 'bg-cyan-600 border-cyan-500 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-100 hover:border-slate-500'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>2B Kesit & İspat</span>
          </button>
        </div>
      </header>

      {/* Quiet Unboxed Live Coordinate Telemetry Strip (Top-Left below header, zero pill clutter) */}
      <div
        aria-live="polite"
        className="fixed top-14 left-5 z-10 pointer-events-none flex flex-col gap-0.5 text-xs"
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono tabular-nums text-slate-300">
          <span>
            <span className="text-slate-500">φ </span>
            <span className="text-emerald-300 font-medium">{formatLatitude(astro.latitudeDeg)}</span>
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span>
            <span className="text-slate-500">A({azimuthOrigin}) </span>
            <span className="text-cyan-300 font-medium">{formatDeg(astro.activeAzimuthDeg, 1)}</span>
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span>
            <span className="text-slate-500">h </span>
            <span className="text-cyan-200 font-medium">{formatDeg(astro.altitudeDeg, 1, true)}</span>
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span>
            <span className="text-slate-500">δ </span>
            <span className="text-amber-300 font-medium">{formatDeg(astro.declinationDeg, 1, true)}</span>
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span>
            <span className="text-slate-500">H </span>
            <span className="text-amber-200 font-medium">{formatHoursHM(astro.hourAngleHours)}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <span>{astro.starRegimeLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{astro.isAboveHorizon ? 'Ufuk Üstünde' : 'Ufuk Altında'}</span>
          <span aria-hidden="true">·</span>
          <span>
            {frameBlend < 0.2
              ? 'Dünya Merkezli Bakış'
              : frameBlend > 0.8
              ? 'Ufuksal Gök Küresi'
              : `Dönüşüm %${Math.round(frameBlend * 100)}`}
          </span>
        </div>
      </div>

      {/* Full-Viewport 3D Celestial Sphere Stage */}
      <main className="w-full h-full pt-12">
        <CelestialViewport
          astro={astro}
          azimuthOrigin={azimuthOrigin}
          frameBlend={frameBlend}
          layers={layers}
          isPlaying={isPlaying}
          playSpeedHoursPerSec={1.6}
          onAdvanceLst={handleAdvanceLst}
          cameraPreset={cameraPreset}
          cameraRequestNonce={cameraRequestNonce}
          highlightTermId={null}
        />
      </main>

      {/* Collapsible 2D Textbook Cross-Section & PZX Formula Drawer */}
      <MeridianSection2D
        astro={astro}
        frameBlend={frameBlend}
        isOpen={proofDrawerOpen}
        onClose={() => setProofDrawerOpen(false)}
      />

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        activeTab={activeTab}
        onTabChange={setActiveTab}
        collapsed={dockCollapsed}
        onToggleCollapsed={() => setDockCollapsed((c) => !c)}
        astro={astro}
        frameBlend={frameBlend}
        onFrameBlendChange={setFrameBlend}
        onLatitudeChange={setLatitudeDeg}
        onDeclinationChange={setDeclinationDeg}
        onHourAngleChange={handleHourAngleChange}
        onRightAscensionChange={setRightAscensionHours}
        azimuthOrigin={azimuthOrigin}
        onAzimuthOriginChange={setAzimuthOrigin}
        isPlaying={isPlaying}
        onTogglePlaying={() => setIsPlaying((p) => !p)}
        layers={layers}
        onToggleLayer={handleToggleLayer}
        onApplyStarPreset={handleApplyStarPreset}
        activeStepIndex={activeStepIndex}
        onSelectStep={handleSelectStep}
        onSelectCameraPreset={handleSelectCameraPreset}
        onResetAll={handleResetAll}
      />
    </div>
  );
}
