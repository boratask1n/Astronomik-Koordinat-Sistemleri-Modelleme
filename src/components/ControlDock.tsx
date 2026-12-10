import React from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  AstronomyState,
  AzimuthOrigin,
  LATITUDE_PRESETS,
  STAR_PRESETS,
  StarPreset,
  formatDeg,
  formatHoursHM,
  formatLatitude,
} from '../astronomy/math';
import {
  CameraPresetId,
  GUIDED_STEPS,
  LayerFlags,
} from '../astronomy/lessons';

export type DockTab = 'transform' | 'star' | 'layers' | 'guide';

interface ControlDockProps {
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  astro: AstronomyState;
  frameBlend: number;
  onFrameBlendChange: (val: number) => void;
  onLatitudeChange: (lat: number) => void;
  onDeclinationChange: (dec: number) => void;
  onHourAngleChange: (haHours: number) => void;
  onRightAscensionChange: (raHours: number) => void;
  azimuthOrigin: AzimuthOrigin;
  onAzimuthOriginChange: (origin: AzimuthOrigin) => void;
  isPlaying: boolean;
  onTogglePlaying: () => void;
  layers: LayerFlags;
  onToggleLayer: (key: keyof LayerFlags) => void;
  onApplyStarPreset: (preset: StarPreset) => void;
  activeStepIndex: number;
  onSelectStep: (idx: number) => void;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
  onResetAll: () => void;
}

export const ControlDock: React.FC<ControlDockProps> = ({
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapsed,
  astro,
  frameBlend,
  onFrameBlendChange,
  onLatitudeChange,
  onDeclinationChange,
  onHourAngleChange,
  onRightAscensionChange,
  azimuthOrigin,
  onAzimuthOriginChange,
  isPlaying,
  onTogglePlaying,
  layers,
  onToggleLayer,
  onApplyStarPreset,
  activeStepIndex,
  onSelectStep,
  onSelectCameraPreset,
  onResetAll,
}) => {
  const currentStep = GUIDED_STEPS[activeStepIndex] ?? GUIDED_STEPS[0];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(960px,95vw)] pointer-events-none flex flex-col items-center">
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
        className={`pointer-events-auto w-full rounded-xl bg-[#0a0f1d]/94 border border-slate-700/80 shadow-2xl transition-all duration-200 origin-bottom ${
          collapsed
            ? 'opacity-0 translate-y-6 pointer-events-none h-0 overflow-hidden border-0'
            : 'opacity-100 translate-y-0'
        }`}
      >
        {/* Top Row: Segmented Tabs + Quick Diurnal Play & Camera Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800/90">
          <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-800">
            {(
              [
                { id: 'transform', label: 'Dünya ↔ Ufuk & Enlem' },
                { id: 'star', label: 'Yıldız & Koordinatlar' },
                { id: 'layers', label: 'Katmanlar' },
                { id: 'guide', label: 'Çizim Rehberi (5 Adım)' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onTogglePlaying}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                isPlaying
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Hareketi Duraklat' : 'Günlük Hareketi Oynat'}</span>
            </button>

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
        <div className="px-4 py-3.5">
          {/* TAB 1: EARTH <-> HORIZON MORPH & LATITUDE */}
          {activeTab === 'transform' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              {/* Morph Slider */}
              <div className="md:col-span-6 space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="morph-slider" className="text-xs font-medium text-slate-200">
                    Çizim Dönüşümü (Dünya → Ufuksal Gök Küresi)
                  </label>
                  <span className="text-xs font-mono tabular-nums text-emerald-300">
                    %{Math.round(frameBlend * 100)}
                  </span>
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
                    Dünya Üzerinde (Eksen Dik)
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
                    Ufuksal Çizim (Ufuk Yatay)
                  </button>
                </div>
              </div>

              {/* Latitude Slider */}
              <div className="md:col-span-6 space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="lat-slider" className="text-xs font-medium text-slate-200">
                    Gözlemci Enlemi (φ) · Kutup Yüksekliği = |φ|
                  </label>
                  <span className="text-xs font-mono tabular-nums text-amber-300">
                    {formatLatitude(astro.latitudeDeg)}
                  </span>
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
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {LATITUDE_PRESETS.map((preset) => {
                    const active = Math.abs(astro.latitudeDeg - preset.latitudeDeg) < 0.6;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onLatitudeChange(preset.latitudeDeg)}
                        className={`px-2 py-1 text-[11px] rounded-md border transition-colors whitespace-nowrap ${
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

          {/* TAB 2: STAR POSITION & COORDINATES */}
          {activeTab === 'star' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Declination δ */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="dec-slider" className="text-slate-300">
                      Dik Açıklık (δ)
                    </label>
                    <span className="font-mono tabular-nums text-amber-300">
                      {formatDeg(astro.declinationDeg, 1, true)}
                    </span>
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
                  <div className="flex justify-between text-xs">
                    <label htmlFor="ha-slider" className="text-slate-300">
                      Saat Açısı (H)
                    </label>
                    <span className="font-mono tabular-nums text-amber-300">
                      {formatHoursHM(astro.hourAngleHours)} ({formatDeg(astro.hourAngleDeg, 0)})
                    </span>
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
                </div>

                {/* Right Ascension α */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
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

              {/* Bottom row: Star Presets + Azimuth Convention Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 mr-1">Örnek Yıldızlar:</span>
                  {STAR_PRESETS.map((star) => (
                    <button
                      key={star.id}
                      type="button"
                      onClick={() => onApplyStarPreset(star)}
                      className="px-2 py-1 text-[11px] rounded-md bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600 transition-colors whitespace-nowrap"
                    >
                      {star.name} ({formatDeg(star.declinationDeg, 0, true)})
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 text-[11px]">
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
                    desc: 'Dik açıklık (δ), Saat açısı (H), Saat çemberi',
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
                    desc: '23.4° eğik Güneş yolu ve Sağ Açıklık (α)',
                    accent: 'border-violet-500/60 bg-violet-500/12 text-violet-200',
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
                    className={`text-left px-3 py-2 rounded-lg border transition-colors ${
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
            <div className="space-y-3">
              {/* Step selector bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {GUIDED_STEPS.map((step, idx) => (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => onSelectStep(idx)}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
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

              {/* Concise 2-line geometric insight */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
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
        </div>
      </div>
    </div>
  );
};
