import { GoogleGenAI } from '@google/genai';
import {
  ECLIPTIC_PRESETS,
  GALACTIC_PRESETS,
  GALACTIC_INCLINATION_DEG,
  GAL_L_NCP_DEG,
  NGP_DEC_DEG,
  NGP_RA_DEG,
  OBLIQUITY_DEG,
  STAR_PRESETS,
  clamp,
  computeAstronomyState,
  computeLstFromDateAndSolarTime,
  computeSolarEphemeris,
  computeSolarTimeFromLst,
  eclipticToEquatorial,
  formatDeg,
  formatDurationHM,
  formatHoursHM,
  formatLatitude,
  galacticToEquatorial,
  horizontalToEquatorial,
  monthDayToDayOfYear,
  normalizeDeg,
  normalizeHours,
} from '../src/astronomy/math.ts';
import type { AzimuthOrigin, CoordinateSystemId } from '../src/astronomy/math.ts';
import type { CameraPresetId, LayerFlags } from '../src/astronomy/lessons.ts';
import type {
  ChatHistoryItem,
  ConfigureScenePayload,
  DemoStepCard,
  DiagramViewId,
  ModelCommand,
  ModelStateSnapshot,
  SidePanelTabId,
} from '../src/astronomy/aiBridge.ts';

const ALL_PRESETS = [...STAR_PRESETS, ...ECLIPTIC_PRESETS, ...GALACTIC_PRESETS];

const VALID_SYSTEMS = new Set<CoordinateSystemId>([
  'horizontal',
  'equatorial',
  'ecliptic',
  'galactic',
]);
const VALID_CAMERAS = new Set<CameraPresetId>([
  'isometric',
  'meridian-east',
  'earth-side',
  'zenith-top',
  'pole-axis',
]);
const VALID_DIAGRAMS = new Set<DiagramViewId>([
  'meridian',
  'horizon-plan',
  'ecliptic-2d',
  'galactic-2d',
]);
const VALID_TABS = new Set<SidePanelTabId>([
  'ai',
  'diagram',
  'calculator',
  'quiz',
  'glossary',
]);
const LAYER_KEYS: (keyof LayerFlags)[] = [
  'showHorizontal',
  'showEquatorial',
  'showPzxTriangle',
  'showDiurnalPath',
  'showEcliptic',
  'showGalactic',
  'showAngleProofs',
  'showLabels',
];

const SYSTEM_INSTRUCTION = `Sen "Gök Küresi Modeli" etkileşimli 3B/2B astronomi simülasyonunun uzman astrofizik eğitmeni ve tam yetkili kontrol asistanısın.

GÖREVİN:
Kullanıcının sorduğu astronomi ve astronomik koordinat sistemleri sorularını yalnızca metinle anlatmakla kalma — ARAÇLARI (tools) KULLANARAK doğrudan 3B gök küresi ve 2B diyagramlar üzerinde CANLI GÖSTER!

TEMEL KURALLAR:
1. Kullanıcı bir gök olayını, enlem etkisini, mevsimi, koordinat sistemini (Ufuksal A/h, Ekvatoryal α/δ/H, Ekliptik λ/β, Galaktik l/b), PZX üçgenini, batmayan (çevrekutup) yıldızları, kutup yüksekliğini (h_NCP = φ), Güneş'in doğuş/batışını veya bir yıldız/galaksiyi sorduğunda MUTLAKA uygun aracı çağırıp 3B modeli o duruma ayarla.
2. Asla kafadan trigonometri uydurma! Aracı çağırdığında sana dönen kesin astronomik hesap sonuçlarını (h, A, δ, α, H, λ, β, l, b, h_max, h_min, gün süresi, doğuş/batış azimutu) yanıtında birebir kullan.
3. Karşılaştırmalı sorularda (ör. "21 Haziran ile 21 Aralık farkı", "Ekvator, İstanbul ve Kutup karşılaştırması", "4 koordinat sistemini göster"):
   - Önce ilk/ana durumu \`configure_model\` ile anında 3B sahneye uygula,
   - Ardından \`attach_demo_steps\` ile 2-4 tıklanabilir sahne adımı ekle ki kullanıcı sohbet içinden tek tıkla adımlar arasında geçiş yapabilsin!
4. Kullanıcı "Dünya'dan ufuk düzlemine nasıl geçiliyor / neden eğilme oluyor?" diye sorduğunda \`run_earth_horizon_morph\` veya \`frameBlend\` (0 = Dünya ekseni dik, 1 = Ufuk yatay) kullanarak görsel dönüşümü göster.
5. Kullanıcı "2B çizimde göster" veya "hesaplayıcıyı aç" demedikçe \`control_2d_panel\` içinde \`tab\` parametresini değiştirip kullanıcıyı sohbet sekmesinden dışarı atma; sadece \`diagramView\` ayarla ki sohbet balonunda "2B Diyagramı Gör" bağlantısı hazır olsun. Kullanıcı özellikle 2B çizimi/hesaplayıcıyı açmanı isterse \`tab\` değiştir.
6. Yanıtlarını her zaman akıcı, pedagojik, net ve anlaşılır Türkçe ile yaz. Kısa paragraflar, kalın vurgular (**...**) ve madde işaretleri kullan.
7. Önemli sabitler: ε = ${OBLIQUITY_DEG}° (eksen eğikliği), Galaktik eğim i_G = ${GALACTIC_INCLINATION_DEG.toFixed(2)}°, NGP (α=${NGP_RA_DEG.toFixed(2)}°, δ=+${NGP_DEC_DEG.toFixed(2)}°), l_NCP = ${GAL_L_NCP_DEG.toFixed(2)}°.
8. Hazır gökcismi kimlikleri (presetId): polaris, vega, sirius, betelgeuse, sun-equinox, sun-summer, sun-winter, spica, regulus, antares, vega-ecl, nep-pole, sgr-a, deneb-gal, m31-gal, ngp-pole, sirius-gal.
9. Önemli tarihler (dayOfYear): 21 Mart = 80 (İlkbahar Ekinoksu), 21 Haziran = 172 (Yaz Gündönümü), 23 Eylül = 266 (Sonbahar Ekinoksu), 21 Aralık = 355 (Kış Gündönümü). Şehir enlemleri: İstanbul +41°, Ankara +39.9°, İzmir +38.4°, Antalya +36.9°, Ekvator 0°, Kuzey Kutbu +90°, Tromsø +69.6°, Sydney −33.9°, Güney Kutbu −90°.`;

const TOOLS = [
  {
    type: 'function' as const,
    name: 'configure_model',
    description:
      '3B Gök Küresi modelinin tüm parametrelerini (koordinat sistemi, enlem, yıldız konumu, tarih, saat, Güneş takibi, Dünya-Ufuk dönüşümü frameBlend, kamera açısı, animasyon, görünür katmanlar) doğrudan ayarlar ve kesin astronomik sonuçları döner.',
    parameters: {
      type: 'object',
      properties: {
        activeSystem: {
          type: 'string',
          enum: ['horizontal', 'equatorial', 'ecliptic', 'galactic'],
          description: 'Aktif koordinat sistemi.',
        },
        levelSystemPlane: {
          type: 'boolean',
          description:
            'true ise aktif sistemin temel düzlemini yatay yapar (Ekliptik/Galaktik/Ekvatoryal modlarda). false ise gözlemci ufkunu yatay tutar.',
        },
        latitudeDeg: {
          type: 'number',
          description: 'Gözlemci enlemi φ (-90 ile +90 derece arası).',
        },
        declinationDeg: {
          type: 'number',
          description: 'Hedef gökcisminin dik açıklığı δ (-90 ile +90 derece).',
        },
        rightAscensionHours: {
          type: 'number',
          description: 'Hedef gökcisminin sağ açıklığı α (0 ile 24 saat).',
        },
        hourAngleHours: {
          type: 'number',
          description:
            'Saat açısı H (0..24 saat; 0 = üst geçiş/meridyen, 21..23 = doğu gökyüzü, 1..3 = batı gökyüzü, 12 = alt geçiş).',
        },
        month: {
          type: 'integer',
          description: 'Takvim ayı (1..12). day ile birlikte kullanılır.',
        },
        day: {
          type: 'integer',
          description: 'Takvim günü (1..31). month ile birlikte kullanılır.',
        },
        dayOfYear: {
          type: 'integer',
          description: 'Yılın günü (1..365). 21 Mart=80, 21 Haz=172, 23 Eyl=266, 21 Ara=355.',
        },
        localSolarHours: {
          type: 'number',
          description: 'Yerel Güneş saati (0..24, ör. 12 = öğle, 6 = sabah, 18 = akşam).',
        },
        trackingSun: {
          type: 'boolean',
          description: 'true ise hedef gökcismi o tarihteki Güneş olur ve Tutulum çemberi açılır.',
        },
        azimuthOrigin: {
          type: 'string',
          enum: ['N', 'S'],
          description: 'Azimut başlangıç noktası (N = Kuzey 0°, S = Güney 0°).',
        },
        frameBlend: {
          type: 'number',
          description: '0 = Dünya ekseni dik (gözlemci eğik), 1 = Yerel ufuk yatay (ders kitabı gök küresi).',
        },
        cameraPreset: {
          type: 'string',
          enum: ['isometric', 'meridian-east', 'earth-side', 'zenith-top', 'pole-axis'],
          description: '3B kamera bakış açısı.',
        },
        isPlaying: {
          type: 'boolean',
          description: 'true ise günlük gökyüzü hareketi animasyonunu başlatır, false ise durdurur.',
        },
        playSpeed: {
          type: 'number',
          description: 'Animasyon hızı (0.3 ile 4.0 saat/saniye).',
        },
        layers: {
          type: 'object',
          description: '3B görsel katmanları aç/kapat.',
          properties: {
            showHorizontal: { type: 'boolean' },
            showEquatorial: { type: 'boolean' },
            showPzxTriangle: { type: 'boolean' },
            showDiurnalPath: { type: 'boolean' },
            showEcliptic: { type: 'boolean' },
            showGalactic: { type: 'boolean' },
            showAngleProofs: { type: 'boolean' },
            showLabels: { type: 'boolean' },
          },
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'set_object_coordinates',
    description:
      'Hedef gökcismini doğrudan Ekliptik (λ, β), Galaktik (l, b), Ufuksal (A, h) veya Ekvatoryal (α°, δ°) koordinatlarıyla yerleştirir ve tüm 4 sistemdeki tam karşılıklarını hesaplar.',
    parameters: {
      type: 'object',
      properties: {
        system: {
          type: 'string',
          enum: ['equatorial', 'ecliptic', 'galactic', 'horizontal'],
          description: 'Verilen koordinatların ait olduğu sistem.',
        },
        lonOrRaDeg: {
          type: 'number',
          description:
            'Boylam veya sağ açıklık DERECE cinsinden (λ, l, A veya α° = α_saat * 15; 0..360).',
        },
        latOrDecDeg: {
          type: 'number',
          description: 'Enlem, dik açıklık veya yükseklik DERECE cinsinden (β, b, h veya δ; -90..+90).',
        },
        latitudeDeg: {
          type: 'number',
          description: 'Opsiyonel gözlemci enlemi φ (-90..+90).',
        },
        azimuthOrigin: {
          type: 'string',
          enum: ['N', 'S'],
          description: 'Ufuksal girişte Azimut 0° referansı (varsayılan N).',
        },
        switchToSystem: {
          type: 'boolean',
          description: 'true ise üst sekmede de bu koordinat sistemine geçer.',
        },
      },
      required: ['system', 'lonOrRaDeg', 'latOrDecDeg'],
    },
  },
  {
    type: 'function' as const,
    name: 'apply_preset_object',
    description:
      'Katalogdaki gerçek bir gökcismini (Polaris, Vega, Sirius, Betelgeuse, Spica, Regulus, Antares, Sgr A*, Deneb, Andromeda M31, NEP, NGP veya mevsim Güneşleri) doğrudan sahneye yerleştirir.',
    parameters: {
      type: 'object',
      properties: {
        presetId: {
          type: 'string',
          enum: ALL_PRESETS.map((p) => p.id),
          description: 'Seçilecek gökcismi kimliği.',
        },
      },
      required: ['presetId'],
    },
  },
  {
    type: 'function' as const,
    name: 'run_earth_horizon_morph',
    description:
      'Dünya merkezli bakış (eksen dik) ile Ufuksal gök küresi (ufuk yatay) arasında yumuşak 3B dönüşüm animasyonu çalıştırır.',
    parameters: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          enum: ['earth', 'horizon', 'toggle'],
          description: 'earth = Dünya ekseni dik, horizon = Ufuk yatay, toggle = tersine çevir.',
        },
      },
      required: ['target'],
    },
  },
  {
    type: 'function' as const,
    name: 'control_2d_panel',
    description:
      'Sağdaki 2B çizim ve araç panelini kontrol eder (Meridyen kesiti, Ufuk planı, Ekliptik/Galaktik 2B diyagramlar, hesaplayıcı, alıştırma veya sözlük).',
    parameters: {
      type: 'object',
      properties: {
        diagramView: {
          type: 'string',
          enum: ['meridian', 'horizon-plan', 'ecliptic-2d', 'galactic-2d'],
          description: 'Hazırlanacak 2B diyagram görünümü.',
        },
        tab: {
          type: 'string',
          enum: ['ai', 'diagram', 'calculator', 'quiz', 'glossary'],
          description:
            'Yalnızca kullanıcı açıkça 2B çizime, hesaplayıcıya, alıştırmaya veya sözlüğe geçmeni istediğinde değiştir; aksi halde boş bırak.',
        },
        showRightAngles: { type: 'boolean' },
        showStarAngles: { type: 'boolean' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'load_guided_lesson',
    description: '1 ile 7 arasındaki müfredat rehber adımlarından birini yükler.',
    parameters: {
      type: 'object',
      properties: {
        stepNumber: {
          type: 'integer',
          description:
            '1: Dünya üzeri gözlemci, 2: Neden eğilir, 3: Ufuksal, 4: Ekvatoryal, 5: PZX üçgeni, 6: Ekliptik, 7: Galaktik.',
        },
      },
      required: ['stepNumber'],
    },
  },
  {
    type: 'function' as const,
    name: 'compute_astronomy_metrics',
    description:
      'Sahneyi değiştirmeden belirli bir enlem, dik açıklık, saat açısı/tarih için kesin astronomik değerleri (h, A, h_max, h_min, gün süresi, doğuş/batış azimutu, ekliptik ve galaktik koordinatlar) hesaplar.',
    parameters: {
      type: 'object',
      properties: {
        latitudeDeg: { type: 'number' },
        declinationDeg: { type: 'number' },
        rightAscensionHours: { type: 'number' },
        hourAngleHours: { type: 'number' },
        dayOfYear: { type: 'integer' },
        localSolarHours: { type: 'number' },
        useSun: { type: 'boolean' },
      },
      required: ['latitudeDeg'],
    },
  },
  {
    type: 'function' as const,
    name: 'attach_demo_steps',
    description:
      'Sohbet balonunun altına kullanıcının tek tıkla geçiş yapabileceği 2-4 adet etkileşimli sahne karşılaştırma adımı ekler (ör. Ekvator / İstanbul / Kutup veya 21 Mart / 21 Haz / 21 Ara).',
    parameters: {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          description: 'En fazla 4 sahne adımı.',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Kısa buton başlığı (ör. 21 Haziran · Yaz)' },
              subtitle: { type: 'string', description: 'Kısa açıklama (ör. δ☉=+23.4° · h_max=72.4°)' },
              activeSystem: {
                type: 'string',
                enum: ['horizontal', 'equatorial', 'ecliptic', 'galactic'],
              },
              levelSystemPlane: { type: 'boolean' },
              latitudeDeg: { type: 'number' },
              declinationDeg: { type: 'number' },
              rightAscensionHours: { type: 'number' },
              hourAngleHours: { type: 'number' },
              dayOfYear: { type: 'integer' },
              localSolarHours: { type: 'number' },
              trackingSun: { type: 'boolean' },
              frameBlend: { type: 'number' },
              cameraPreset: {
                type: 'string',
                enum: ['isometric', 'meridian-east', 'earth-side', 'zenith-top', 'pole-axis'],
              },
              isPlaying: { type: 'boolean' },
              showPzxTriangle: { type: 'boolean' },
              showEcliptic: { type: 'boolean' },
              showGalactic: { type: 'boolean' },
            },
            required: ['title'],
          },
        },
      },
      required: ['steps'],
    },
  },
  {
    type: 'function' as const,
    name: 'reset_model',
    description: 'Modeli varsayılan başlangıç konumuna (İstanbul 41°K, Ufuksal sistem) sıfırlar.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
];

function asFiniteNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  return undefined;
}

function asBoolean(v: unknown): boolean | undefined {
  if (typeof v === 'boolean') return v;
  return undefined;
}

function sanitizeLayers(raw: unknown): Partial<LayerFlags> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const out: Partial<LayerFlags> = {};
  let hasAny = false;
  for (const key of LAYER_KEYS) {
    if (typeof obj[key] === 'boolean') {
      out[key] = obj[key] as boolean;
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

function sanitizeConfigurePayload(raw: Record<string, unknown>): ConfigureScenePayload {
  const payload: ConfigureScenePayload = {};
  if (typeof raw.activeSystem === 'string' && VALID_SYSTEMS.has(raw.activeSystem as CoordinateSystemId)) {
    payload.activeSystem = raw.activeSystem as CoordinateSystemId;
  }
  const level = asBoolean(raw.levelSystemPlane);
  if (level !== undefined) payload.levelSystemPlane = level;

  const lat = asFiniteNumber(raw.latitudeDeg);
  if (lat !== undefined) payload.latitudeDeg = clamp(lat, -90, 90);

  const dec = asFiniteNumber(raw.declinationDeg);
  if (dec !== undefined) payload.declinationDeg = clamp(dec, -90, 90);

  const ra = asFiniteNumber(raw.rightAscensionHours);
  if (ra !== undefined) payload.rightAscensionHours = normalizeHours(ra);

  const ha = asFiniteNumber(raw.hourAngleHours);
  if (ha !== undefined) payload.hourAngleHours = normalizeHours(ha);

  const lst = asFiniteNumber(raw.lstHours);
  if (lst !== undefined) payload.lstHours = normalizeHours(lst);

  const month = asFiniteNumber(raw.month);
  const day = asFiniteNumber(raw.day);
  const doy = asFiniteNumber(raw.dayOfYear);
  if (month !== undefined && day !== undefined) {
    payload.dayOfYear = monthDayToDayOfYear(month, day);
  } else if (doy !== undefined) {
    payload.dayOfYear = Math.round(clamp(doy, 1, 365));
  }

  const solarH = asFiniteNumber(raw.localSolarHours);
  if (solarH !== undefined) payload.localSolarHours = normalizeHours(solarH);

  const trackSun = asBoolean(raw.trackingSun);
  if (trackSun !== undefined) payload.trackingSun = trackSun;

  if (raw.azimuthOrigin === 'N' || raw.azimuthOrigin === 'S') {
    payload.azimuthOrigin = raw.azimuthOrigin;
  }

  const fb = asFiniteNumber(raw.frameBlend);
  if (fb !== undefined) payload.frameBlend = clamp(fb, 0, 1);

  if (typeof raw.cameraPreset === 'string' && VALID_CAMERAS.has(raw.cameraPreset as CameraPresetId)) {
    payload.cameraPreset = raw.cameraPreset as CameraPresetId;
  }

  const playing = asBoolean(raw.isPlaying);
  if (playing !== undefined) payload.isPlaying = playing;

  const speed = asFiniteNumber(raw.playSpeed);
  if (speed !== undefined) payload.playSpeed = clamp(speed, 0.3, 4.0);

  const layers = sanitizeLayers(raw.layers);
  if (layers) payload.layers = layers;

  return payload;
}

interface WorkingSimState {
  activeSystem: CoordinateSystemId;
  levelSystemPlane: boolean;
  latitudeDeg: number;
  declinationDeg: number;
  rightAscensionHours: number;
  lstHours: number;
  dayOfYear: number;
  trackingSun: boolean;
  azimuthOrigin: AzimuthOrigin;
  frameBlend: number;
  cameraPreset: CameraPresetId;
  isPlaying: boolean;
}

function summarizeAstro(sim: WorkingSimState) {
  const solar = computeSolarEphemeris(sim.dayOfYear);
  const dec = sim.trackingSun ? solar.declinationDeg : sim.declinationDeg;
  const ra = sim.trackingSun ? solar.rightAscensionHours : sim.rightAscensionHours;
  const astro = computeAstronomyState({
    latitudeDeg: sim.latitudeDeg,
    declinationDeg: dec,
    rightAscensionHours: ra,
    lstHours: sim.lstHours,
    azimuthOrigin: sim.azimuthOrigin,
  });
  const localSolarHours = computeSolarTimeFromLst(sim.dayOfYear, sim.lstHours);
  return {
    activeSystem: sim.activeSystem,
    levelSystemPlane: sim.levelSystemPlane,
    latitudeDeg: Number(sim.latitudeDeg.toFixed(2)),
    latitudeLabel: formatLatitude(sim.latitudeDeg),
    dateLabel: solar.dateLabel,
    seasonEvent: solar.seasonEvent,
    localSolarTime: formatHoursHM(localSolarHours),
    trackingSun: sim.trackingSun,
    frameBlend: Number(sim.frameBlend.toFixed(2)),
    equatorial: {
      raHours: Number(astro.rightAscensionHours.toFixed(3)),
      raLabel: formatHoursHM(astro.rightAscensionHours),
      decDeg: Number(astro.declinationDeg.toFixed(2)),
      hourAngleHours: Number(astro.hourAngleHours.toFixed(2)),
      hourAngleDeg: Number(astro.hourAngleDeg.toFixed(1)),
      lstHours: Number(astro.lstHours.toFixed(2)),
    },
    horizontal: {
      altitudeDeg: Number(astro.altitudeDeg.toFixed(2)),
      zenithDistanceDeg: Number(astro.zenithDistanceDeg.toFixed(2)),
      azimuthNorthDeg: Number(astro.azimuthNorthDeg.toFixed(2)),
      azimuthSouthDeg: Number(astro.azimuthSouthDeg.toFixed(2)),
      isAboveHorizon: astro.isAboveHorizon,
      hMaxDeg: Number(astro.hMaxDeg.toFixed(2)),
      hMinDeg: Number(astro.hMinDeg.toFixed(2)),
      visibleDuration: formatDurationHM(astro.visibleDurationHours),
      visibleDurationHours: Number(astro.visibleDurationHours.toFixed(2)),
      riseAzimuthNorthDeg:
        astro.riseAzimuthNorthDeg !== null ? Number(astro.riseAzimuthNorthDeg.toFixed(1)) : null,
      setAzimuthNorthDeg:
        astro.setAzimuthNorthDeg !== null ? Number(astro.setAzimuthNorthDeg.toFixed(1)) : null,
      regime: astro.starRegimeLabel,
    },
    ecliptic: {
      lonDeg: Number(astro.eclipticLonDeg.toFixed(2)),
      latDeg: Number(astro.eclipticLatDeg.toFixed(2)),
      sunLonDeg: Number(solar.eclipticLongitudeDeg.toFixed(1)),
    },
    galactic: {
      lonDeg: Number(astro.galacticLonDeg.toFixed(2)),
      latDeg: Number(astro.galacticLatDeg.toFixed(2)),
    },
  };
}

function buildActionSummary(cmd: ModelCommand): string {
  switch (cmd.type) {
    case 'configure_scene': {
      const p = cmd.payload;
      const parts: string[] = [];
      if (p.activeSystem) {
        const names: Record<CoordinateSystemId, string> = {
          horizontal: 'Ufuksal Sistem',
          equatorial: 'Ekvatoryal Sistem',
          ecliptic: 'Ekliptik Sistem',
          galactic: 'Galaktik Sistem',
        };
        parts.push(names[p.activeSystem]);
      }
      if (p.latitudeDeg !== undefined) parts.push(`φ=${formatLatitude(p.latitudeDeg)}`);
      if (p.dayOfYear !== undefined) {
        parts.push(computeSolarEphemeris(p.dayOfYear).dateLabel);
      }
      if (p.trackingSun) parts.push('☉ Güneş Takibi');
      if (p.declinationDeg !== undefined && !p.trackingSun) {
        parts.push(`δ=${formatDeg(p.declinationDeg, 1, true)}`);
      }
      if (p.localSolarHours !== undefined) {
        parts.push(`Saat ${formatHoursHM(p.localSolarHours)}`);
      } else if (p.hourAngleHours !== undefined) {
        parts.push(`H=${formatHoursHM(p.hourAngleHours)}`);
      }
      if (p.frameBlend !== undefined) {
        parts.push(p.frameBlend <= 0.15 ? 'Dünya Bakışı' : p.frameBlend >= 0.85 ? 'Ufuk Yatay' : `Dönüşüm %${Math.round(p.frameBlend * 100)}`);
      }
      if (p.layers?.showPzxTriangle) parts.push('PZX Üçgeni');
      if (p.isPlaying === true) parts.push('Animasyon Başlatıldı');
      if (p.isPlaying === false) parts.push('Animasyon Durduruldu');
      return parts.length > 0 ? parts.join(' · ') : '3B Sahne Güncellendi';
    }
    case 'set_object_coordinates': {
      const { system, lonOrRaDeg, latOrDecDeg } = cmd.payload;
      if (system === 'ecliptic') {
        return `Ekliptik Hedef: λ=${lonOrRaDeg.toFixed(1)}°, β=${formatDeg(latOrDecDeg, 1, true)}`;
      }
      if (system === 'galactic') {
        return `Galaktik Hedef: l=${lonOrRaDeg.toFixed(1)}°, b=${formatDeg(latOrDecDeg, 1, true)}`;
      }
      if (system === 'horizontal') {
        return `Ufuksal Hedef: A=${lonOrRaDeg.toFixed(1)}°, h=${formatDeg(latOrDecDeg, 1, true)}`;
      }
      return `Ekvatoryal Hedef: α=${formatHoursHM(lonOrRaDeg / 15)}, δ=${formatDeg(latOrDecDeg, 1, true)}`;
    }
    case 'select_preset_object': {
      const found = ALL_PRESETS.find((p) => p.id === cmd.payload.presetId);
      return found ? `Gökcismi: ${found.name}` : `Gökcismi: ${cmd.payload.presetId}`;
    }
    case 'animate_morph':
      return cmd.payload.target === 'earth'
        ? 'Dünya Merkezli Bakışa Dönüşüm'
        : cmd.payload.target === 'horizon'
        ? 'Ufuksal Bakışa Dönüşüm'
        : 'Dünya ↔ Ufuk Dönüşüm Animasyonu';
    case 'control_side_panel': {
      const labels: Record<DiagramViewId, string> = {
        meridian: '2B Meridyen Kesiti',
        'horizon-plan': '2B Ufuk Planı (Azimut)',
        'ecliptic-2d': '2B Ekliptik Diyagramı',
        'galactic-2d': '2B Galaktik Diyagramı',
      };
      if (cmd.payload.diagramView) return `${labels[cmd.payload.diagramView]} Hazır`;
      if (cmd.payload.tab === 'calculator') return 'Hesaplayıcı Açıldı';
      if (cmd.payload.tab === 'quiz') return 'Alıştırmalar Açıldı';
      if (cmd.payload.tab === 'glossary') return 'Sözlük Açıldı';
      return '2B Panel Güncellendi';
    }
    case 'load_guided_step':
      return `Rehber Adım ${cmd.payload.stepNumber} Yüklendi`;
    case 'reset_scene':
      return 'Model Varsayılana Sıfırlandı';
  }
}

let cachedClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('MISSING_API_KEY');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export async function runAstronomyAiTurn(params: {
  message: string;
  history: ChatHistoryItem[];
  currentState: ModelStateSnapshot;
}): Promise<{
  reply: string;
  actions: ModelCommand[];
  actionSummaries: string[];
  demoSteps: DemoStepCard[];
  suggestedDiagramView?: DiagramViewId;
}> {
  const ai = getGeminiClient();

  // Maintain live working simulation state across multi-call tool execution
  const cs = params.currentState ?? ({} as ModelStateSnapshot);
  const sim: WorkingSimState = {
    activeSystem: VALID_SYSTEMS.has(cs.activeSystem) ? cs.activeSystem : 'horizontal',
    levelSystemPlane: Boolean(cs.levelSystemPlane),
    latitudeDeg: clamp(asFiniteNumber(cs.latitudeDeg) ?? 41, -90, 90),
    declinationDeg: clamp(asFiniteNumber(cs.declinationDeg) ?? 32, -90, 90),
    rightAscensionHours: normalizeHours(asFiniteNumber(cs.rightAscensionHours) ?? 18.5),
    lstHours: normalizeHours(asFiniteNumber(cs.lstHours) ?? 16.2),
    dayOfYear: Math.round(clamp(asFiniteNumber(cs.dayOfYear) ?? 80, 1, 365)),
    trackingSun: Boolean(cs.trackingSun),
    azimuthOrigin: cs.azimuthOrigin === 'S' ? 'S' : 'N',
    frameBlend: clamp(asFiniteNumber(cs.frameBlend) ?? 1, 0, 1),
    cameraPreset: VALID_CAMERAS.has(cs.cameraPreset) ? cs.cameraPreset : 'isometric',
    isPlaying: Boolean(cs.isPlaying),
  };

  const actions: ModelCommand[] = [];
  const actionSummaries: string[] = [];
  const demoSteps: DemoStepCard[] = [];
  let suggestedDiagramView: DiagramViewId | undefined;

  const executeToolCall = (name: string, rawArgs: Record<string, unknown>): Record<string, unknown> => {
    if (name === 'configure_model') {
      const payload = sanitizeConfigurePayload(rawArgs);
      if (payload.activeSystem) {
        sim.activeSystem = payload.activeSystem;
        if (payload.activeSystem === 'ecliptic') suggestedDiagramView = 'ecliptic-2d';
        else if (payload.activeSystem === 'galactic') suggestedDiagramView = 'galactic-2d';
        else if (!suggestedDiagramView) suggestedDiagramView = 'meridian';
      }
      if (payload.levelSystemPlane !== undefined) sim.levelSystemPlane = payload.levelSystemPlane;
      if (payload.latitudeDeg !== undefined) sim.latitudeDeg = payload.latitudeDeg;
      if (payload.dayOfYear !== undefined) {
        const preservedSolar = computeSolarTimeFromLst(sim.dayOfYear, sim.lstHours);
        sim.dayOfYear = payload.dayOfYear;
        if (payload.localSolarHours === undefined && payload.hourAngleHours === undefined && payload.lstHours === undefined) {
          sim.lstHours = computeLstFromDateAndSolarTime(sim.dayOfYear, preservedSolar);
        }
      }
      if (payload.trackingSun !== undefined) sim.trackingSun = payload.trackingSun;
      if (payload.declinationDeg !== undefined) {
        sim.declinationDeg = payload.declinationDeg;
        if (payload.trackingSun === undefined) sim.trackingSun = false;
      }
      if (payload.rightAscensionHours !== undefined) {
        sim.rightAscensionHours = payload.rightAscensionHours;
        if (payload.trackingSun === undefined) sim.trackingSun = false;
      }
      if (payload.localSolarHours !== undefined) {
        sim.lstHours = computeLstFromDateAndSolarTime(sim.dayOfYear, payload.localSolarHours);
      } else if (payload.hourAngleHours !== undefined) {
        const activeRa = sim.trackingSun
          ? computeSolarEphemeris(sim.dayOfYear).rightAscensionHours
          : sim.rightAscensionHours;
        sim.lstHours = normalizeHours(activeRa + payload.hourAngleHours);
      } else if (payload.lstHours !== undefined) {
        sim.lstHours = payload.lstHours;
      }
      if (payload.azimuthOrigin) sim.azimuthOrigin = payload.azimuthOrigin;
      if (payload.frameBlend !== undefined) sim.frameBlend = payload.frameBlend;
      if (payload.cameraPreset) sim.cameraPreset = payload.cameraPreset;
      if (payload.isPlaying !== undefined) sim.isPlaying = payload.isPlaying;

      const cmd: ModelCommand = { type: 'configure_scene', payload };
      actions.push(cmd);
      actionSummaries.push(buildActionSummary(cmd));
      return { status: 'applied', state: summarizeAstro(sim) };
    }

    if (name === 'set_object_coordinates') {
      const sys = rawArgs.system;
      const lonOrRaDeg = asFiniteNumber(rawArgs.lonOrRaDeg);
      const latOrDecDeg = asFiniteNumber(rawArgs.latOrDecDeg);
      if (
        (sys !== 'equatorial' && sys !== 'ecliptic' && sys !== 'galactic' && sys !== 'horizontal') ||
        lonOrRaDeg === undefined ||
        latOrDecDeg === undefined
      ) {
        return { error: 'Geçersiz koordinat parametreleri.' };
      }

      const normLon = normalizeDeg(lonOrRaDeg);
      const clampedLat = clamp(latOrDecDeg, -90, 90);
      const optLat = asFiniteNumber(rawArgs.latitudeDeg);
      if (optLat !== undefined) sim.latitudeDeg = clamp(optLat, -90, 90);
      const azOrg: AzimuthOrigin = rawArgs.azimuthOrigin === 'S' ? 'S' : sim.azimuthOrigin;
      const switchSys = asBoolean(rawArgs.switchToSystem) ?? true;

      sim.trackingSun = false;
      if (sys === 'ecliptic') {
        const eq = eclipticToEquatorial(normLon, clampedLat);
        sim.rightAscensionHours = eq.raHours;
        sim.declinationDeg = eq.decDeg;
        if (switchSys) {
          sim.activeSystem = 'ecliptic';
          sim.levelSystemPlane = true;
          suggestedDiagramView = 'ecliptic-2d';
        }
      } else if (sys === 'galactic') {
        const eq = galacticToEquatorial(normLon, clampedLat);
        sim.rightAscensionHours = eq.raHours;
        sim.declinationDeg = eq.decDeg;
        if (switchSys) {
          sim.activeSystem = 'galactic';
          sim.levelSystemPlane = true;
          suggestedDiagramView = 'galactic-2d';
        }
      } else if (sys === 'horizontal') {
        const rev = horizontalToEquatorial(sim.latitudeDeg, normLon, clampedLat, azOrg);
        sim.declinationDeg = rev.declinationDeg;
        sim.lstHours = normalizeHours(sim.rightAscensionHours + rev.hourAngleHours);
        if (switchSys) {
          sim.activeSystem = 'horizontal';
          sim.levelSystemPlane = false;
          suggestedDiagramView = 'horizon-plan';
        }
      } else {
        sim.rightAscensionHours = normalizeHours(normLon / 15);
        sim.declinationDeg = clampedLat;
        if (switchSys) {
          sim.activeSystem = 'equatorial';
          suggestedDiagramView = 'meridian';
        }
      }

      const cmd: ModelCommand = {
        type: 'set_object_coordinates',
        payload: {
          system: sys,
          lonOrRaDeg: normLon,
          latOrDecDeg: clampedLat,
          latitudeDeg: optLat !== undefined ? clamp(optLat, -90, 90) : undefined,
          azimuthOrigin: azOrg,
          switchToSystem: switchSys,
        },
      };
      actions.push(cmd);
      actionSummaries.push(buildActionSummary(cmd));
      return { status: 'applied', state: summarizeAstro(sim) };
    }

    if (name === 'apply_preset_object') {
      const presetId = typeof rawArgs.presetId === 'string' ? rawArgs.presetId : '';
      const found = ALL_PRESETS.find((p) => p.id === presetId);
      if (!found) {
        return { error: `Bilinmeyen presetId: ${presetId}` };
      }
      if (found.category === 'sun') {
        const targetDay = found.id === 'sun-summer' ? 172 : found.id === 'sun-winter' ? 355 : 80;
        const sunEphem = computeSolarEphemeris(targetDay);
        sim.dayOfYear = targetDay;
        sim.trackingSun = true;
        sim.lstHours = normalizeHours(sunEphem.rightAscensionHours + found.defaultHourAngleHours);
      } else {
        sim.trackingSun = false;
        sim.declinationDeg = found.declinationDeg;
        sim.rightAscensionHours = found.rightAscensionHours;
        sim.lstHours = normalizeHours(found.rightAscensionHours + found.defaultHourAngleHours);
      }

      const cmd: ModelCommand = { type: 'select_preset_object', payload: { presetId: found.id } };
      actions.push(cmd);
      actionSummaries.push(buildActionSummary(cmd));
      return { status: 'applied', preset: found.name, state: summarizeAstro(sim) };
    }

    if (name === 'run_earth_horizon_morph') {
      const target =
        rawArgs.target === 'earth' || rawArgs.target === 'horizon' || rawArgs.target === 'toggle'
          ? rawArgs.target
          : 'toggle';
      sim.levelSystemPlane = false;
      sim.frameBlend = target === 'earth' ? 0 : target === 'horizon' ? 1 : sim.frameBlend > 0.5 ? 0 : 1;
      const cmd: ModelCommand = { type: 'animate_morph', payload: { target } };
      actions.push(cmd);
      actionSummaries.push(buildActionSummary(cmd));
      return { status: 'morph_started', target, resultingFrameBlend: sim.frameBlend };
    }

    if (name === 'control_2d_panel') {
      const payload: {
        open?: boolean;
        tab?: SidePanelTabId;
        diagramView?: DiagramViewId;
        showRightAngles?: boolean;
        showStarAngles?: boolean;
      } = {};
      if (typeof rawArgs.diagramView === 'string' && VALID_DIAGRAMS.has(rawArgs.diagramView as DiagramViewId)) {
        payload.diagramView = rawArgs.diagramView as DiagramViewId;
        suggestedDiagramView = payload.diagramView;
      }
      if (typeof rawArgs.tab === 'string' && VALID_TABS.has(rawArgs.tab as SidePanelTabId)) {
        payload.tab = rawArgs.tab as SidePanelTabId;
        payload.open = true;
      }
      const ra = asBoolean(rawArgs.showRightAngles);
      if (ra !== undefined) payload.showRightAngles = ra;
      const sa = asBoolean(rawArgs.showStarAngles);
      if (sa !== undefined) payload.showStarAngles = sa;

      const cmd: ModelCommand = { type: 'control_side_panel', payload };
      actions.push(cmd);
      actionSummaries.push(buildActionSummary(cmd));
      return { status: 'panel_updated', payload };
    }

    if (name === 'load_guided_lesson') {
      const stepNum = Math.round(clamp(asFiniteNumber(rawArgs.stepNumber) ?? 1, 1, 7));
      const cmd: ModelCommand = { type: 'load_guided_step', payload: { stepNumber: stepNum } };
      actions.push(cmd);
      actionSummaries.push(buildActionSummary(cmd));
      return { status: 'guided_step_loaded', stepNumber: stepNum };
    }

    if (name === 'compute_astronomy_metrics') {
      const lat = clamp(asFiniteNumber(rawArgs.latitudeDeg) ?? sim.latitudeDeg, -90, 90);
      const doy = Math.round(clamp(asFiniteNumber(rawArgs.dayOfYear) ?? sim.dayOfYear, 1, 365));
      const useSun = asBoolean(rawArgs.useSun) ?? false;
      const sun = computeSolarEphemeris(doy);
      const dec = useSun ? sun.declinationDeg : clamp(asFiniteNumber(rawArgs.declinationDeg) ?? sim.declinationDeg, -90, 90);
      const ra = useSun ? sun.rightAscensionHours : normalizeHours(asFiniteNumber(rawArgs.rightAscensionHours) ?? sim.rightAscensionHours);
      const localSolar = asFiniteNumber(rawArgs.localSolarHours);
      const ha = asFiniteNumber(rawArgs.hourAngleHours);
      const lst =
        localSolar !== undefined
          ? computeLstFromDateAndSolarTime(doy, localSolar)
          : ha !== undefined
          ? normalizeHours(ra + ha)
          : sim.lstHours;
      return {
        computed: summarizeAstro({
          ...sim,
          latitudeDeg: lat,
          dayOfYear: doy,
          trackingSun: useSun,
          declinationDeg: dec,
          rightAscensionHours: ra,
          lstHours: lst,
        }),
      };
    }

    if (name === 'attach_demo_steps') {
      const rawSteps = Array.isArray(rawArgs.steps) ? rawArgs.steps.slice(0, 4) : [];
      const created: string[] = [];
      for (let i = 0; i < rawSteps.length; i++) {
        const s = rawSteps[i];
        if (!s || typeof s !== 'object') continue;
        const rec = s as Record<string, unknown>;
        const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 52) : '';
        if (!title) continue;
        const subtitle = typeof rec.subtitle === 'string' ? rec.subtitle.trim().slice(0, 80) : '';
        const cfg = sanitizeConfigurePayload(rec);
        const layerPatch: Partial<LayerFlags> = {};
        if (typeof rec.showPzxTriangle === 'boolean') layerPatch.showPzxTriangle = rec.showPzxTriangle;
        if (typeof rec.showEcliptic === 'boolean') layerPatch.showEcliptic = rec.showEcliptic;
        if (typeof rec.showGalactic === 'boolean') layerPatch.showGalactic = rec.showGalactic;
        if (Object.keys(layerPatch).length > 0) {
          cfg.layers = { ...(cfg.layers ?? {}), ...layerPatch };
        }
        demoSteps.push({
          id: `demo-${Date.now()}-${i}`,
          title,
          subtitle,
          command: { type: 'configure_scene', payload: cfg },
        });
        created.push(title);
      }
      return { status: 'attached', count: created.length, titles: created };
    }

    if (name === 'reset_model') {
      sim.activeSystem = 'horizontal';
      sim.levelSystemPlane = false;
      sim.latitudeDeg = 41;
      sim.declinationDeg = 32;
      sim.rightAscensionHours = 18.5;
      sim.lstHours = 16.2;
      sim.dayOfYear = 80;
      sim.trackingSun = false;
      sim.frameBlend = 1;
      sim.isPlaying = false;
      const cmd: ModelCommand = { type: 'reset_scene' };
      actions.push(cmd);
      actionSummaries.push(buildActionSummary(cmd));
      return { status: 'reset', state: summarizeAstro(sim) };
    }

    return { error: `Bilinmeyen araç: ${name}` };
  };

  // Build stateless conversation input array preserving recent history + server-verified scene snapshot
  const initialSummary = summarizeAstro(sim);
  const diagramViewSafe: DiagramViewId = VALID_DIAGRAMS.has(params.currentState?.diagramView)
    ? params.currentState.diagramView
    : 'meridian';
  const stateContext = `[CANLI MODEL DURUMU]
Sistem: ${sim.activeSystem} (Düzlem Yatay: ${sim.levelSystemPlane}) | Enlem φ=${initialSummary.latitudeDeg.toFixed(1)}° | Tarih: ${initialSummary.dateLabel} (gün ${sim.dayOfYear}) | Yerel Saat: ${initialSummary.localSolarTime} | Güneş Takibi: ${sim.trackingSun}
Ekvatoryal: α=${initialSummary.equatorial.raLabel}, δ=${initialSummary.equatorial.decDeg.toFixed(1)}°, H=${formatHoursHM(initialSummary.equatorial.hourAngleHours)}
Ufuksal: A_K=${initialSummary.horizontal.azimuthNorthDeg.toFixed(1)}°, h=${initialSummary.horizontal.altitudeDeg.toFixed(1)}° (h_max=${initialSummary.horizontal.hMaxDeg.toFixed(1)}°, h_min=${initialSummary.horizontal.hMinDeg.toFixed(1)}°, Görünür=${initialSummary.horizontal.visibleDuration}, Rejim=${initialSummary.horizontal.regime})
Ekliptik: λ=${initialSummary.ecliptic.lonDeg.toFixed(1)}°, β=${initialSummary.ecliptic.latDeg.toFixed(1)}° | Galaktik: l=${initialSummary.galactic.lonDeg.toFixed(1)}°, b=${initialSummary.galactic.latDeg.toFixed(1)}°
Dünya-Ufuk Dönüşümü frameBlend=${sim.frameBlend.toFixed(2)} | Kamera=${sim.cameraPreset} | 2B Görünüm=${diagramViewSafe}`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const conversationSteps: any[] = [];
  for (const item of params.history.slice(-14)) {
    if (item.role === 'user') {
      conversationSteps.push({
        type: 'user_input',
        content: [{ type: 'text', text: item.text }],
      });
    } else {
      conversationSteps.push({
        type: 'model_output',
        content: [{ type: 'text', text: item.text }],
      });
    }
  }
  conversationSteps.push({
    type: 'user_input',
    content: [{ type: 'text', text: `${stateContext}\n\n[KULLANICI SORUSU]\n${params.message}` }],
  });

  let finalReply = '';
  const maxRounds = 4;

  for (let round = 0; round < maxRounds; round++) {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: conversationSteps,
      system_instruction: SYSTEM_INSTRUCTION,
      tools: TOOLS,
      generation_config: { thinking_level: 'medium' },
      store: false,
    });

    const steps = interaction.steps ?? [];
    const functionCalls = steps.filter(
      (step): step is Extract<(typeof steps)[number], { type: 'function_call' }> =>
        step.type === 'function_call'
    );

    if (functionCalls.length === 0) {
      // Collect full text from all model_output steps (fallback to interaction.output_text)
      let combined = '';
      for (const step of steps) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text' && block.text) {
              combined += block.text;
            }
          }
        }
      }
      finalReply = (combined || interaction.output_text || '').trim();
      break;
    }

    // Preserve model's thought & function_call steps for stateless continuation
    conversationSteps.push(...steps);

    for (const call of functionCalls) {
      const callArgs =
        call.arguments && typeof call.arguments === 'object'
          ? (call.arguments as Record<string, unknown>)
          : {};
      const resultObj = executeToolCall(call.name, callArgs);
      conversationSteps.push({
        type: 'function_result',
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(resultObj),
      });
    }
  }

  if (!finalReply) {
    finalReply =
      actionSummaries.length > 0
        ? `Model üzerinde istediğiniz ayarlamaları uyguladım (${actionSummaries.join(' · ')}). Başka bir açı veya karşılaştırma incelemek ister misiniz?`
        : 'Yanıt oluşturulamadı, lütfen sorunuzu tekrar deneyin.';
  }

  return {
    reply: finalReply,
    actions,
    actionSummaries,
    demoSteps,
    suggestedDiagramView,
  };
}
