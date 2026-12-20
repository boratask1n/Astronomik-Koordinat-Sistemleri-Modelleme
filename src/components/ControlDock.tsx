import React from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Sun,
} from 'lucide-react';
import {
  AstronomyState,
  AzimuthOrigin,
  CoordinateSystemId,
  ECLIPTIC_PRESETS,
  GALACTIC_PRESETS,
  LATITUDE_PRESETS,
  SEASON_DATE_PRESETS,
  STAR_PRESETS,
  SolarEphemeris,
  StarPreset,
  clamp,
  formatDeg,
  formatDurationHM,
  formatHoursHM,
  monthDayToDayOfYear,
  normalizeDeg,
  normalizeHours,
} from '../astronomy/math';
import {
  CameraPresetId,
  GUIDED_STEPS,
  LayerFlags,
} from '../astronomy/lessons';

export type DockTab = 'transform' | 'date' | 'star' | 'layers' | 'guide';

interface ControlDockProps {
  activeSystem: CoordinateSystemId;
  levelSystemPlane: boolean;
  onToggleLevelSystemPlane: (leveled: boolean) => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  astro: AstronomyState;
  solar: SolarEphemeris;
  dayOfYear: number;
  localSolarHours: number;
  trackingSun: boolean;
  onDayOfYearChange: (dayOfYear: number, activateSunAndEcliptic?: boolean) => void;
  onLocalSolarHoursChange: (hours: number) => void;
  onToggleTrackingSun: (trackSun: boolean) => void;
  frameBlend: number;
  isMorphAnimating: boolean;
  onFrameBlendChange: (val: number) => void;
  onAnimateMorphToggle: () => void;
  onLatitudeChange: (lat: number) => void;
  onDeclinationChange: (dec: number) => void;
  onHourAngleChange: (haHours: number) => void;
  onRightAscensionChange: (raHours: number) => void;
  onEclipticChange: (lonDeg: number, latDeg: number) => void;
  onGalacticChange: (lonDeg: number, latDeg: number) => void;
  azimuthOrigin: AzimuthOrigin;
  onAzimuthOriginChange: (origin: AzimuthOrigin) => void;
  isPlaying: boolean;
  onTogglePlaying: () => void;
  playSpeed: number;
  onPlaySpeedChange: (speed: number) => void;
  layers: LayerFlags;
  onToggleLayer: (key: keyof LayerFlags) => void;
  onApplyStarPreset: (preset: StarPreset) => void;
  activeStepIndex: number;
  onSelectStep: (idx: number) => void;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
  onResetAll: () => void;
}

export const ControlDock: React.FC<ControlDockProps> = ({
  activeSystem,
  levelSystemPlane,
  onToggleLevelSystemPlane,
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapsed,
  astro,
  solar,
  dayOfYear,
  localSolarHours,
  trackingSun,
  onDayOfYearChange,
  onLocalSolarHoursChange,
  onToggleTrackingSun,
  frameBlend,
  isMorphAnimating,
  onFrameBlendChange,
  onAnimateMorphToggle,
  onLatitudeChange,
  onDeclinationChange,
  onHourAngleChange,
  onRightAscensionChange,
  onEclipticChange,
  onGalacticChange,
  azimuthOrigin,
  onAzimuthOriginChange,
  isPlaying,
  onTogglePlaying,
  playSpeed,
  onPlaySpeedChange,
  layers,
  onToggleLayer,
  onApplyStarPreset,
  activeStepIndex,
  onSelectStep,
  onSelectCameraPreset,
  onResetAll,
}) => {
  const currentStep = GUIDED_STEPS[activeStepIndex] ?? GUIDED_STEPS[0];

  const handleNumericInput = (
    raw: string,
    min: number,
    max: number,
    onValid: (n: number) => void,
    wrapMod?: number
  ) => {
    const num = parseFloat(raw);
    if (!Number.isFinite(num)) return;
    if (wrapMod) {
      onValid(normalizeHours(num));
    } else {
      onValid(clamp(num, min, max));
    }
  };

  return (
    <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 w-[min(900px,95%)] pointer-events-none flex flex-col items-center">
      {/* Collapse / Expand Handle attached cleanly to top edge of dock */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#0a0f1d]/95 border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 transition-colors whitespace-nowrap"
        title="Kontrol panelini gizle / göster (H)"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
            <span>Kontrolleri Göster</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            <span>Kontrolleri Gizle</span>
          </>
        )}
      </button>

      {/* Main Collapsible Dock Container (solid/rgba surface — no backdrop-blur over WebGL) */}
      <div
        className={`pointer-events-auto w-full rounded-xl bg-[#0a0f1d]/95 border border-slate-700/80 shadow-2xl transition-all duration-200 origin-bottom ${
          collapsed
            ? 'opacity-0 translate-y-6 pointer-events-none h-0 overflow-hidden border-0'
            : 'opacity-100 translate-y-0'
        }`}
      >
        {/* Top Row: Segmented Tabs + Quick Diurnal Play & Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-800/90">
          <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-800 overflow-x-auto max-w-full">
            {(
              [
                { id: 'transform', label: 'Dünya ↔ Ufuk' },
                { id: 'date', label: 'Tarih & Mevsim' },
                {
                  id: 'star',
                  label:
                    activeSystem === 'ecliptic'
                      ? 'Ekliptik (λ, β)'
                      : activeSystem === 'galactic'
                      ? 'Galaktik (l, b)'
                      : 'Yıldız & Açılar',
                },
                { id: 'layers', label: 'Katmanlar' },
                { id: 'guide', label: 'Rehber' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onTogglePlaying}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                isPlaying
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Duraklat' : 'Günlük Hareket'}</span>
            </button>

            <div
              className="hidden sm:inline-flex items-center rounded-lg bg-slate-900 p-0.5 border border-slate-800 text-[10.5px] font-mono"
              aria-label="Oynatma hızı"
            >
              {(
                [
                  { label: '0.5×', val: 0.7 },
                  { label: '1×', val: 1.6 },
                  { label: '3×', val: 4.2 },
                ] as const
              ).map((sp) => (
                <button
                  key={sp.label}
                  type="button"
                  onClick={() => onPlaySpeedChange(sp.val)}
                  className={`px-1.5 py-1 rounded transition-colors ${
                    Math.abs(playSpeed - sp.val) < 0.1
                      ? 'bg-slate-800 text-cyan-300 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onResetAll}
              title="Varsayılan değerlere sıfırla"
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-700/80 text-slate-400 hover:text-slate-100 hover:border-slate-500 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Tab Panel Body */}
        <div className="px-4 py-3">
          {/* TAB 1: EARTH <-> HORIZON MORPH & LATITUDE */}
          {activeTab === 'transform' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Morph Slider + 1-click Animation */}
              <div className="lg:col-span-6 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="morph-slider" className="text-xs font-medium text-slate-200">
                    Dönüşüm (Dünya → Ufuksal Çizim)
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono tabular-nums text-emerald-300">
                      %{Math.round(frameBlend * 100)}
                    </span>
                    <button
                      type="button"
                      onClick={onAnimateMorphToggle}
                      disabled={isMorphAnimating}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{frameBlend > 0.5 ? 'Dünya’ya Dön' : 'Ufka Dönüştür'}</span>
                    </button>
                  </div>
                </div>
                <input
                  id="morph-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={frameBlend}
                  onChange={(e) => onFrameBlendChange(parseFloat(e.target.value))}
                  className="w-full astro-slider astro-slider-emerald"
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <button
                    type="button"
                    onClick={() => {
                      onFrameBlendChange(0);
                      onSelectCameraPreset('earth-side');
                    }}
                    className={`hover:text-emerald-300 transition-colors ${
                      frameBlend < 0.15 ? 'text-emerald-300 font-medium' : ''
                    }`}
                  >
                    0% Dünya Üzerinde
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onFrameBlendChange(1);
                      onSelectCameraPreset('isometric');
                    }}
                    className={`hover:text-cyan-300 transition-colors ${
                      frameBlend > 0.85 ? 'text-cyan-300 font-medium' : ''
                    }`}
                  >
                    100% Ufuksal Gök Küresi
                  </button>
                </div>
              </div>

              {/* Latitude Slider + Editable Numeric Field + Presets */}
              <div className="lg:col-span-6 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="lat-slider" className="text-xs font-medium text-slate-200">
                    Gözlemci Enlemi (φ)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      aria-label="Enlem derece değeri"
                      min={-90}
                      max={90}
                      step={0.5}
                      value={Number(astro.latitudeDeg.toFixed(1))}
                      onChange={(e) => handleNumericInput(e.target.value, -90, 90, onLatitudeChange)}
                      className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-xs tabular-nums text-right text-amber-300 focus:outline-none focus:border-cyan-400"
                    />
                    <span className="text-xs font-mono text-slate-400">°</span>
                  </div>
                </div>
                <input
                  id="lat-slider"
                  type="range"
                  min={-90}
                  max={90}
                  step={0.5}
                  value={astro.latitudeDeg}
                  onChange={(e) => onLatitudeChange(parseFloat(e.target.value))}
                  className="w-full astro-slider astro-slider-amber"
                />
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {LATITUDE_PRESETS.map((preset) => {
                    const active = Math.abs(astro.latitudeDeg - preset.latitudeDeg) < 0.6;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onLatitudeChange(preset.latitudeDeg)}
                        className={`px-2 py-0.5 text-[11px] rounded border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                            : 'bg-slate-900/90 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                        }`}
                      >
                        {preset.name} ({preset.latitudeDeg > 0 ? `+${preset.latitudeDeg}°` : `${preset.latitudeDeg}°`})
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CALENDAR DATE, EQUINOX/SOLSTICE & LOCAL SOLAR TIME */}
          {activeTab === 'date' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Calendar Date Slider + Native Date Input + 4 Seasonal Presets */}
              <div className="lg:col-span-7 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="date-slider" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200">
                    <Calendar className="w-3.5 h-3.5 text-amber-400" />
                    <span>Tarih & Yıllık Konum</span>
                    <span className="font-mono text-yellow-200 ml-1">
                      {solar.dateLabel}
                    </span>
                    {solar.seasonEvent && (
                      <span className="text-[11px] text-amber-300/90">
                        ({solar.seasonEvent})
                      </span>
                    )}
                  </label>
                  <input
                    type="date"
                    aria-label="Takvim tarihi seç"
                    min="2023-01-01"
                    max="2023-12-31"
                    value={solar.isoDate}
                    onChange={(e) => {
                      const parts = e.target.value.split('-');
                      if (parts.length === 3) {
                        const m = parseInt(parts[1], 10);
                        const d = parseInt(parts[2], 10);
                        if (Number.isFinite(m) && Number.isFinite(d)) {
                          onDayOfYearChange(monthDayToDayOfYear(m, d), true);
                        }
                      }
                    }}
                    className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px] text-slate-200 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <input
                  id="date-slider"
                  type="range"
                  min={1}
                  max={365}
                  step={1}
                  value={dayOfYear}
                  onChange={(e) => onDayOfYearChange(parseInt(e.target.value, 10), true)}
                  className="w-full astro-slider astro-slider-amber"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {SEASON_DATE_PRESETS.map((preset) => {
                      const active = Math.abs(dayOfYear - preset.dayOfYear) <= 1;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onDayOfYearChange(preset.dayOfYear, true)}
                          className={`px-2 py-0.5 text-[11px] rounded border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-amber-500/20 border-amber-400/70 text-yellow-200 font-medium'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'
                          }`}
                        >
                          {preset.label} ({preset.title.split(' ')[0]})
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                    δ☉={formatDeg(solar.declinationDeg, 1, true)} · λ☉={solar.eclipticLongitudeDeg.toFixed(0)}° · α☉={formatHoursHM(solar.rightAscensionHours)}
                  </div>
                </div>
              </div>

              {/* Local Solar Time + Sun vs Star Target Mode */}
              <div className="lg:col-span-5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="solar-time-slider" className="text-xs font-medium text-slate-200">
                    Yerel Güneş Saati
                  </label>
                  <span className="font-mono text-xs tabular-nums text-cyan-300">
                    {formatHoursHM(localSolarHours)}{' '}
                    <span className="text-slate-500 text-[10.5px]">(LST {formatHoursHM(astro.lstHours)})</span>
                  </span>
                </div>

                <input
                  id="solar-time-slider"
                  type="range"
                  min={0}
                  max={23.95}
                  step={0.05}
                  value={localSolarHours}
                  onChange={(e) => onLocalSolarHoursChange(parseFloat(e.target.value))}
                  className="w-full astro-slider astro-slider-cyan"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1 text-[10.5px] font-mono">
                    {[
                      { label: '06:00', h: 6 },
                      { label: '12:00 Öğle', h: 12 },
                      { label: '18:00', h: 18 },
                      { label: '00:00', h: 0 },
                    ].map((t) => (
                      <button
                        key={t.label}
                        type="button"
                        onClick={() => onLocalSolarHoursChange(t.h)}
                        className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600 whitespace-nowrap"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex rounded-md bg-slate-900 p-0.5 border border-slate-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onToggleTrackingSun(true)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                        trackingSun
                          ? 'bg-amber-500/20 text-yellow-200 font-medium'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Sun className="w-3 h-3" />
                      <span>Güneş</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleTrackingSun(false)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                        !trackingSun
                          ? 'bg-cyan-500/20 text-cyan-200 font-medium'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Star className="w-3 h-3" />
                      <span>Yıldız</span>
                    </button>
                  </div>
                </div>

                {trackingSun && (
                  <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                    Gündüz: <span className="text-yellow-200">{formatDurationHM(astro.visibleDurationHours)}</span> · Öğle h_max:{' '}
                    <span className="text-cyan-300">{formatDeg(astro.hMaxDeg, 1, true)}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: ADAPTIVE COORDINATE CONTROLS (Equatorial/Horizontal, Ecliptic λ/β, or Galactic l/b) */}
          {activeTab === 'star' && (
            <div className="space-y-2.5">
              {/* Plane Orientation Switcher for Equatorial / Ecliptic / Galactic */}
              {activeSystem !== 'horizontal' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80 text-[11px]">
                  <span className="text-slate-300 font-medium">
                    {activeSystem === 'ecliptic'
                      ? 'Ekliptik Referans Düzlemi (ε = 23.44°)'
                      : activeSystem === 'galactic'
                      ? 'Galaktik Referans Düzlemi (i_G = 62.87°)'
                      : 'Ekvatoryal Referans Düzlemi'}
                  </span>
                  <div className="inline-flex rounded-md bg-slate-900 p-0.5 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => onToggleLevelSystemPlane(true)}
                      className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                        levelSystemPlane
                          ? activeSystem === 'ecliptic'
                            ? 'bg-violet-500/25 text-violet-200 font-medium'
                            : activeSystem === 'galactic'
                            ? 'bg-pink-500/25 text-pink-200 font-medium'
                            : 'bg-amber-500/25 text-amber-200 font-medium'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Temel Düzlem Yatay
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLevelSystemPlane(false)}
                      className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                        !levelSystemPlane
                          ? 'bg-cyan-500/20 text-cyan-200 font-medium'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Gözlemci Göğünde (φ={astro.latitudeDeg.toFixed(0)}°)
                    </button>
                  </div>
                </div>
              )}

              {/* ECLIPTIC CONTROLS (λ, β) */}
              {activeSystem === 'ecliptic' && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="ecl-lon-slider" className="text-slate-300">
                          Ekliptik Boylam (λ · Υ’den doğuya)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            aria-label="Ekliptik boylam derece"
                            min={0}
                            max={360}
                            step={0.5}
                            value={Number(astro.eclipticLonDeg.toFixed(1))}
                            onChange={(e) => {
                              const n = parseFloat(e.target.value);
                              if (Number.isFinite(n)) {
                                onEclipticChange(normalizeDeg(n), astro.eclipticLatDeg);
                              }
                            }}
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-xs tabular-nums text-right text-violet-300 focus:outline-none focus:border-violet-400"
                          />
                          <span className="text-[11px] font-mono text-slate-400">°</span>
                        </div>
                      </div>
                      <input
                        id="ecl-lon-slider"
                        type="range"
                        min={0}
                        max={359.5}
                        step={0.5}
                        value={astro.eclipticLonDeg}
                        onChange={(e) =>
                          onEclipticChange(parseFloat(e.target.value), astro.eclipticLatDeg)
                        }
                        className="w-full astro-slider astro-slider-cyan"
                      />
                      <div className="flex items-center gap-1 text-[10.5px] font-mono">
                        {[
                          { label: '0° Υ', val: 0 },
                          { label: '90° Yaz', val: 90 },
                          { label: '180° Güz', val: 180 },
                          { label: '270° Kış', val: 270 },
                        ].map((b) => (
                          <button
                            key={b.label}
                            type="button"
                            onClick={() => onEclipticChange(b.val, astro.eclipticLatDeg)}
                            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-violet-200 hover:border-violet-500/60"
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="ecl-lat-slider" className="text-slate-300">
                          Ekliptik Enlem (β · Tutulum’dan)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            aria-label="Ekliptik enlem derece"
                            min={-89.5}
                            max={89.5}
                            step={0.5}
                            value={Number(astro.eclipticLatDeg.toFixed(1))}
                            onChange={(e) =>
                              handleNumericInput(e.target.value, -89.5, 89.5, (v) =>
                                onEclipticChange(astro.eclipticLonDeg, v)
                              )
                            }
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-xs tabular-nums text-right text-violet-200 focus:outline-none focus:border-violet-400"
                          />
                          <span className="text-[11px] font-mono text-slate-400">°</span>
                        </div>
                      </div>
                      <input
                        id="ecl-lat-slider"
                        type="range"
                        min={-89.5}
                        max={89.5}
                        step={0.5}
                        value={astro.eclipticLatDeg}
                        onChange={(e) =>
                          onEclipticChange(astro.eclipticLonDeg, parseFloat(e.target.value))
                        }
                        className="w-full astro-slider astro-slider-amber"
                      />
                      <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-400">
                        <button
                          type="button"
                          onClick={() => onEclipticChange(astro.eclipticLonDeg, 0)}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-violet-200 hover:border-violet-500/60"
                        >
                          β=0° (Tutulum Üzeri)
                        </button>
                        <span>
                          α={formatHoursHM(astro.rightAscensionHours)} · δ={formatDeg(astro.declinationDeg, 1, true)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t border-slate-800/80">
                    {ECLIPTIC_PRESETS.map((obj) => (
                      <button
                        key={obj.id}
                        type="button"
                        onClick={() => onApplyStarPreset(obj)}
                        className="px-2 py-0.5 text-[11px] rounded border bg-violet-500/10 border-violet-500/35 text-violet-200 hover:border-violet-400 transition-colors whitespace-nowrap"
                      >
                        {obj.name} · {obj.constellation}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* GALACTIC CONTROLS (l, b) */}
              {activeSystem === 'galactic' && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="gal-lon-slider" className="text-slate-300">
                          Galaktik Boylam (l · Merkez’den)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            aria-label="Galaktik boylam derece"
                            min={0}
                            max={360}
                            step={0.5}
                            value={Number(astro.galacticLonDeg.toFixed(1))}
                            onChange={(e) => {
                              const n = parseFloat(e.target.value);
                              if (Number.isFinite(n)) {
                                onGalacticChange(normalizeDeg(n), astro.galacticLatDeg);
                              }
                            }}
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-xs tabular-nums text-right text-pink-300 focus:outline-none focus:border-pink-400"
                          />
                          <span className="text-[11px] font-mono text-slate-400">°</span>
                        </div>
                      </div>
                      <input
                        id="gal-lon-slider"
                        type="range"
                        min={0}
                        max={359.5}
                        step={0.5}
                        value={astro.galacticLonDeg}
                        onChange={(e) =>
                          onGalacticChange(parseFloat(e.target.value), astro.galacticLatDeg)
                        }
                        className="w-full astro-slider astro-slider-cyan"
                      />
                      <div className="flex items-center gap-1 text-[10.5px] font-mono">
                        {[
                          { label: '0° GC', val: 0 },
                          { label: '90° Kuğu', val: 90 },
                          { label: '180° Anti', val: 180 },
                          { label: '270° Yelken', val: 270 },
                        ].map((b) => (
                          <button
                            key={b.label}
                            type="button"
                            onClick={() => onGalacticChange(b.val, astro.galacticLatDeg)}
                            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-pink-200 hover:border-pink-500/60"
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="gal-lat-slider" className="text-slate-300">
                          Galaktik Enlem (b · Samanyolu’ndan)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            aria-label="Galaktik enlem derece"
                            min={-89.5}
                            max={89.5}
                            step={0.5}
                            value={Number(astro.galacticLatDeg.toFixed(1))}
                            onChange={(e) =>
                              handleNumericInput(e.target.value, -89.5, 89.5, (v) =>
                                onGalacticChange(astro.galacticLonDeg, v)
                              )
                            }
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-xs tabular-nums text-right text-pink-200 focus:outline-none focus:border-pink-400"
                          />
                          <span className="text-[11px] font-mono text-slate-400">°</span>
                        </div>
                      </div>
                      <input
                        id="gal-lat-slider"
                        type="range"
                        min={-89.5}
                        max={89.5}
                        step={0.5}
                        value={astro.galacticLatDeg}
                        onChange={(e) =>
                          onGalacticChange(astro.galacticLonDeg, parseFloat(e.target.value))
                        }
                        className="w-full astro-slider astro-slider-amber"
                      />
                      <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-400">
                        <button
                          type="button"
                          onClick={() => onGalacticChange(astro.galacticLonDeg, 0)}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-pink-200 hover:border-pink-500/60"
                        >
                          b=0° (Samanyolu Düzlemi)
                        </button>
                        <span>
                          α={formatHoursHM(astro.rightAscensionHours)} · δ={formatDeg(astro.declinationDeg, 1, true)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t border-slate-800/80">
                    {GALACTIC_PRESETS.map((obj) => (
                      <button
                        key={obj.id}
                        type="button"
                        onClick={() => onApplyStarPreset(obj)}
                        className="px-2 py-0.5 text-[11px] rounded border bg-pink-500/10 border-pink-500/35 text-pink-200 hover:border-pink-400 transition-colors whitespace-nowrap"
                      >
                        {obj.name} · {obj.constellation}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* HORIZONTAL / EQUATORIAL CONTROLS (δ, H, α) */}
              {(activeSystem === 'horizontal' || activeSystem === 'equatorial') && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {/* Declination δ */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="dec-slider" className="text-slate-300">
                          Dik Açıklık (δ)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            aria-label="Dik açıklık derece"
                            min={-89}
                            max={89}
                            step={0.5}
                            value={Number(astro.declinationDeg.toFixed(1))}
                            onChange={(e) =>
                              handleNumericInput(e.target.value, -89, 89, onDeclinationChange)
                            }
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-xs tabular-nums text-right text-amber-300 focus:outline-none focus:border-cyan-400"
                          />
                          <span className="text-[11px] font-mono text-slate-400">°</span>
                        </div>
                      </div>
                      <input
                        id="dec-slider"
                        type="range"
                        min={-89}
                        max={89}
                        step={0.5}
                        value={astro.declinationDeg}
                        onChange={(e) => onDeclinationChange(parseFloat(e.target.value))}
                        className="w-full astro-slider astro-slider-amber"
                      />
                    </div>

                    {/* Hour Angle H */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="ha-slider" className="text-slate-300">
                          Saat Açısı (H)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            aria-label="Saat açısı saat"
                            min={0}
                            max={23.95}
                            step={0.1}
                            value={Number(astro.hourAngleHours.toFixed(2))}
                            onChange={(e) =>
                              handleNumericInput(e.target.value, 0, 24, onHourAngleChange, 24)
                            }
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-xs tabular-nums text-right text-amber-200 focus:outline-none focus:border-cyan-400"
                          />
                          <span className="text-[11px] font-mono text-slate-400">s</span>
                        </div>
                      </div>
                      <input
                        id="ha-slider"
                        type="range"
                        min={0}
                        max={23.95}
                        step={0.05}
                        value={astro.hourAngleHours}
                        onChange={(e) => onHourAngleChange(parseFloat(e.target.value))}
                        className="w-full astro-slider astro-slider-amber"
                      />
                      <div className="flex items-center justify-between gap-1 text-[10.5px] font-mono">
                        <button
                          type="button"
                          onClick={() => onHourAngleChange(normalizeHours(astro.hourAngleHours - 1))}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600"
                        >
                          −1s
                        </button>
                        <button
                          type="button"
                          onClick={() => onHourAngleChange(0)}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-amber-200 hover:border-amber-500/60"
                        >
                          Üst Geçiş (H=0)
                        </button>
                        <button
                          type="button"
                          onClick={() => onHourAngleChange(12)}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600"
                        >
                          Alt (12s)
                        </button>
                        <button
                          type="button"
                          onClick={() => onHourAngleChange(normalizeHours(astro.hourAngleHours + 1))}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600"
                        >
                          +1s
                        </button>
                      </div>
                    </div>

                    {/* Right Ascension α */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="ra-slider" className="text-slate-300">
                          Sağ Açıklık (α)
                        </label>
                        <span className="font-mono tabular-nums text-violet-300">
                          {formatHoursHM(astro.rightAscensionHours)}
                        </span>
                      </div>
                      <input
                        id="ra-slider"
                        type="range"
                        min={0}
                        max={23.95}
                        step={0.05}
                        value={astro.rightAscensionHours}
                        onChange={(e) => onRightAscensionChange(parseFloat(e.target.value))}
                        className="w-full astro-slider astro-slider-cyan"
                      />
                    </div>
                  </div>

                  {/* Bottom row: Sun & Star Presets + Azimuth Convention Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
                    <div className="flex flex-wrap items-center gap-1">
                      {STAR_PRESETS.map((star) => (
                        <button
                          key={star.id}
                          type="button"
                          onClick={() => onApplyStarPreset(star)}
                          className={`px-2 py-0.5 text-[11px] rounded border transition-colors whitespace-nowrap ${
                            star.category === 'sun'
                              ? 'bg-amber-500/10 border-amber-500/35 text-amber-200 hover:border-amber-400'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'
                          }`}
                        >
                          {star.name} ({formatDeg(star.declinationDeg, 0, true)})
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] shrink-0">
                      <span className="text-slate-400">Azimut 0°:</span>
                      <div className="inline-flex rounded-md bg-slate-900 p-0.5 border border-slate-800">
                        <button
                          type="button"
                          onClick={() => onAzimuthOriginChange('N')}
                          className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                            azimuthOrigin === 'N'
                              ? 'bg-cyan-500/20 text-cyan-200 font-medium'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Kuzey (K)
                        </button>
                        <button
                          type="button"
                          onClick={() => onAzimuthOriginChange('S')}
                          className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                            azimuthOrigin === 'S'
                              ? 'bg-cyan-500/20 text-cyan-200 font-medium'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Güney (G)
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: LAYER VISIBILITY TOGGLES */}
          {activeTab === 'layers' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  {
                    key: 'showHorizontal',
                    title: 'Ufuksal Sistem',
                    desc: 'Azimut (A), Yükseklik (h), Düşey çember',
                    accent: 'border-cyan-500/60 bg-cyan-500/12 text-cyan-200',
                  },
                  {
                    key: 'showEquatorial',
                    title: 'Ekvatoryal Sistem',
                    desc: 'Dik açıklık (δ), Saat açısı (H), Sağ açıklık (α)',
                    accent: 'border-amber-500/60 bg-amber-500/12 text-amber-200',
                  },
                  {
                    key: 'showAngleProofs',
                    title: 'Enlem Açı İspatları',
                    desc: 'φ = h(NCP) ve 90°−φ dilimleri',
                    accent: 'border-emerald-500/60 bg-emerald-500/12 text-emerald-200',
                  },
                  {
                    key: 'showPzxTriangle',
                    title: 'PZX Gök Üçgeni',
                    desc: 'Kutup–Zenit–Yıldız küresel üçgeni',
                    accent: 'border-rose-500/60 bg-rose-500/12 text-rose-200',
                  },
                  {
                    key: 'showDiurnalPath',
                    title: 'Günlük Yörünge',
                    desc: 'Yıldızın 24 saatlik görünür çemberi',
                    accent: 'border-sky-500/60 bg-sky-500/12 text-sky-200',
                  },
                  {
                    key: 'showEcliptic',
                    title: 'Tutulum (Ekliptik)',
                    desc: '23.4° eğik Güneş yolu, NEP ve Υ',
                    accent: 'border-violet-500/60 bg-violet-500/12 text-violet-200',
                  },
                  {
                    key: 'showGalactic',
                    title: 'Galaktik (Samanyolu)',
                    desc: '62.9° eğik Samanyolu düzlemi, Sgr A*',
                    accent: 'border-pink-500/60 bg-pink-500/12 text-pink-200',
                  },
                  {
                    key: 'showLabels',
                    title: '3B Etiketler',
                    desc: 'Nokta ve açı adlarını göster',
                    accent: 'border-slate-500/70 bg-slate-800 text-slate-100',
                  },
                ] as { key: keyof LayerFlags; title: string; desc: string; accent: string }[]
              ).map((item) => {
                const active = layers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onToggleLayer(item.key)}
                    className={`text-left px-2.5 py-2 rounded-lg border transition-colors ${
                      active
                        ? item.accent
                        : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-tight">{item.title}</div>
                    <div className="text-[10.5px] opacity-80 mt-0.5 leading-snug">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          )}

          {/* TAB 4: 5-STEP GUIDED PEDAGOGICAL STORY */}
          {activeTab === 'guide' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {GUIDED_STEPS.map((step, idx) => (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => onSelectStep(idx)}
                      className={`px-2 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
                        idx === activeStepIndex
                          ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200 font-medium'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {step.id}. {step.shortLabel}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeStepIndex === 0}
                    onClick={() => onSelectStep(Math.max(0, activeStepIndex - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md bg-slate-900 border border-slate-700 text-slate-200 disabled:opacity-35 hover:border-slate-500 transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Önceki</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeStepIndex === GUIDED_STEPS.length - 1}
                    onClick={() =>
                      onSelectStep(Math.min(GUIDED_STEPS.length - 1, activeStepIndex + 1))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md bg-cyan-600 text-white disabled:opacity-35 hover:bg-cyan-500 transition-colors"
                  >
                    <span>Sonraki</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-0.5">
                <div className="md:col-span-7">
                  <div className="text-xs font-semibold text-slate-100">{currentStep.title}</div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {currentStep.explanation}
                  </p>
                </div>
                <div className="md:col-span-5 rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2">
                  <div className="text-[11px] font-medium text-emerald-300">Temel Mantık</div>
                  <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                    {currentStep.keyInsight}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Subtle keyboard & orbit whisper row */}
          <div className="hidden sm:flex items-center justify-between pt-2 mt-2 border-t border-slate-800/70 text-[10.5px] text-slate-500">
            <span>Sürükle: 3B Döndür · Tekerlek: Yaklaş/Uzaklaş</span>
            <span>Boşluk: Günlük Hareket · H: Paneli Gizle</span>
          </div>
        </div>
      </div>
    </div>
  );
};
