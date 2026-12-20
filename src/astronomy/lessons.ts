import { CoordinateSystemId, NGP_DEC_DEG, NGP_RA_DEG, computeAstronomyState, normalizeHours } from './math';

export type CameraPresetId = 'isometric' | 'meridian-east' | 'earth-side' | 'zenith-top' | 'pole-axis';

export interface LayerFlags {
  showHorizontal: boolean;
  showEquatorial: boolean;
  showPzxTriangle: boolean;
  showDiurnalPath: boolean;
  showEcliptic: boolean;
  showGalactic: boolean;
  showAngleProofs: boolean;
  showLabels: boolean;
}

export interface GuidedStep {
  id: number;
  title: string;
  shortLabel: string;
  explanation: string;
  keyInsight: string;
  frameBlend: number; // 0 = Earth vertical, 1 = Horizon flat
  latitudeDeg: number;
  declinationDeg: number;
  rightAscensionHours?: number;
  hourAngleHours: number;
  cameraPreset: CameraPresetId;
  activeSystem: CoordinateSystemId;
  levelSystemPlane?: boolean;
  layers: Partial<LayerFlags>;
}

export interface GlossaryItem {
  id: string;
  term: string;
  symbol: string;
  system: 'Temel' | 'Ufuksal' | 'Ekvatoryal' | 'Ekliptik' | 'Galaktik' | 'Dönüşüm';
  definition: string;
  formula?: string;
}

export interface PracticeQuestion {
  id: string;
  badge: string;
  prompt: string;
  unit: string;
  expectedAnswer: number;
  tolerance: number;
  formulaHint: string;
  solutionText: string;
  sceneSetup: {
    latitudeDeg: number;
    declinationDeg: number;
    rightAscensionHours?: number;
    hourAngleHours: number;
    frameBlend: number;
    cameraPreset: CameraPresetId;
    activeSystem?: CoordinateSystemId;
    levelSystemPlane?: boolean;
    layers?: Partial<LayerFlags>;
  };
}

export const GUIDED_STEPS: GuidedStep[] = [
  {
    id: 1,
    title: '1. Dünya Üzerindeki Gözlemci ve Teğet Ufuk',
    shortLabel: 'Dünya Üzeri',
    explanation:
      'Dünya’nın dönme ekseni dik dururken, φ enleminde duran gözlemcinin başucu (Zenit) doğrusu yerin merkezinden dışarı uzanır. Ayaklarının altındaki yerel ufuk düzlemi Dünya yüzeyine teğettir.',
    keyInsight:
      'Dünya merkezinden gözlemciye çıkan Zenit doğrusu ile Dünya Ekvatoru arasındaki açı tam olarak coğrafi enlem φ kadardır.',
    frameBlend: 0,
    latitudeDeg: 41,
    declinationDeg: 32,
    hourAngleHours: 21.8,
    cameraPreset: 'earth-side',
    activeSystem: 'horizontal',
    levelSystemPlane: false,
    layers: {
      showHorizontal: false,
      showEquatorial: true,
      showPzxTriangle: false,
      showDiurnalPath: false,
      showEcliptic: false,
      showGalactic: false,
      showAngleProofs: true,
      showLabels: true,
    },
  },
  {
    id: 2,
    title: '2. Neden Eğilme Oluyor? (Ufku Yataylaştırma)',
    shortLabel: 'Neden Eğilir?',
    explanation:
      'Gökyüzüne bakarken kendimizi dik, ufkumuzu yatay hissederiz. Tüm sistemi (90° − φ) kadar döndürüp gözlemcinin ufkunu yatay yaptığımızda, Dünya ekseni (NCP) Kuzey ufkundan φ açısı kadar yükselir.',
    keyInsight:
      'Kuzey Gök Kutbu’nun ufuktan yüksekliği her zaman gözlemcinin enlemine eşittir (h_NCP = φ). Gök Ekvatoru ise ufukla (90° − φ) açısı yapar.',
    frameBlend: 1,
    latitudeDeg: 41,
    declinationDeg: 32,
    hourAngleHours: 21.8,
    cameraPreset: 'meridian-east',
    activeSystem: 'horizontal',
    levelSystemPlane: false,
    layers: {
      showHorizontal: false,
      showEquatorial: true,
      showPzxTriangle: false,
      showDiurnalPath: true,
      showEcliptic: false,
      showGalactic: false,
      showAngleProofs: true,
      showLabels: true,
    },
  },
  {
    id: 3,
    title: '3. Ufuksal Koordinat Sistemi (Azimut A ve Yükseklik h)',
    shortLabel: 'Ufuksal (A, h)',
    explanation:
      'Gözlemcinin yerel ufkuna bağlı sistemdir. Yıldızdan geçen düşey çember ufku bir noktada keser: Kuzeyden saat yönünde ölçülen yatay açı Azimut (A), ufuktan yıldıza ölçülen düşey açı Yükseklik (h) olur.',
    keyInsight:
      'Ufuksal koordinatlar gözlem yerine ve zamana bağlıdır; Dünya döndükçe aynı yıldızın A ve h değerleri sürekli değişir.',
    frameBlend: 1,
    latitudeDeg: 41,
    declinationDeg: 32,
    hourAngleHours: 21.5,
    cameraPreset: 'isometric',
    activeSystem: 'horizontal',
    levelSystemPlane: false,
    layers: {
      showHorizontal: true,
      showEquatorial: false,
      showPzxTriangle: false,
      showDiurnalPath: true,
      showEcliptic: false,
      showGalactic: false,
      showAngleProofs: false,
      showLabels: true,
    },
  },
  {
    id: 4,
    title: '4. Ekvatoryal Koordinat Sistemi (δ, H, α)',
    shortLabel: 'Ekvatoryal (δ, H)',
    explanation:
      'Referans düzlemi Gök Ekvatoru’dur. Yıldızın Gök Ekvatoru’ndan kuzey/güney yönündeki açısal uzaklığı Dik Açıklık (δ), gözlemci meridyeninden batıya olan açısı Saat Açısı (H), İlkbahar Noktası’ndan (Υ) doğuya açısı Sağ Açıklık (α) olur.',
    keyInsight:
      'Yıldız katalogları sabit olan (α, δ) değerlerini saklar. Günlük hareket sırasında yıldızlar Gök Ekvatoru’na paralel çemberler çizer.',
    frameBlend: 1,
    latitudeDeg: 41,
    declinationDeg: 32,
    hourAngleHours: 2.5,
    cameraPreset: 'isometric',
    activeSystem: 'equatorial',
    levelSystemPlane: false,
    layers: {
      showHorizontal: false,
      showEquatorial: true,
      showPzxTriangle: false,
      showDiurnalPath: true,
      showEcliptic: true,
      showGalactic: false,
      showAngleProofs: false,
      showLabels: true,
    },
  },
  {
    id: 5,
    title: '5. PZX Gök Üçgeni ve Enlem Dönüşümü',
    shortLabel: 'PZX Üçgeni',
    explanation:
      'Kuzey Gök Kutbu (P), Zenit (Z) ve Yıldız (X) noktaları gök küresi üzerinde PZX küresel üçgenini oluşturur. Kenarları (90°−φ), (90°−δ) ve (90°−h) olan bu üçgen, iki koordinat sistemi arasındaki dönüşümü sağlar.',
    keyInsight:
      'Enlem (φ) değiştikçe kutup yüksekliği değişir: Ekvator’da (0°) yıldızlar dik doğar, Kutupta (90°) ufka paralel dönerler.',
    frameBlend: 1,
    latitudeDeg: 41,
    declinationDeg: 38.8,
    hourAngleHours: 21.6,
    cameraPreset: 'isometric',
    activeSystem: 'horizontal',
    levelSystemPlane: false,
    layers: {
      showHorizontal: true,
      showEquatorial: true,
      showPzxTriangle: true,
      showDiurnalPath: true,
      showEcliptic: false,
      showGalactic: false,
      showAngleProofs: true,
      showLabels: true,
    },
  },
  {
    id: 6,
    title: '6. Ekliptik (Tutulum) Koordinat Sistemi (λ, β)',
    shortLabel: 'Ekliptik (λ, β)',
    explanation:
      'Temel düzlemi Dünya’nın Güneş çevresindeki yörünge düzlemi olan Tutulum (Ekliptik) çemberidir. Gök Ekvatoru ile ε = 23.44° açı yapar. Başlangıç noktası İlkbahar Ekinoksu (Υ) olup doğuya doğru Ekliptik Boylam (λ), kuzey/güney yönünde Ekliptik Enlem (β) ölçülür.',
    keyInsight:
      'Güneş yıl boyunca β = 0° üzerinde hareket eder; gezegenler ise daima küçük β değerleriyle Zodyak kuşağı içinde kalır. Kuzey Ekliptik Kutbu (NEP), NCP’den tam ε = 23.44° uzaktadır.',
    frameBlend: 1,
    latitudeDeg: 41,
    declinationDeg: 38.78,
    rightAscensionHours: 18.62,
    hourAngleHours: 22.0,
    cameraPreset: 'isometric',
    activeSystem: 'ecliptic',
    levelSystemPlane: true,
    layers: {
      showHorizontal: false,
      showEquatorial: true,
      showPzxTriangle: false,
      showDiurnalPath: false,
      showEcliptic: true,
      showGalactic: false,
      showAngleProofs: false,
      showLabels: true,
    },
  },
  {
    id: 7,
    title: '7. Galaktik Koordinat Sistemi (l, b)',
    shortLabel: 'Galaktik (l, b)',
    explanation:
      'Temel düzlemi Samanyolu Galaksisi’nin orta düzlemidir. Başlangıç yönü Yay (Sagittarius) takımyıldızındaki Galaktik Merkez (Sgr A*, l = 0°, b = 0°) olup Galaktik Boylam (l) Kuğu yönüne (l = 90°) doğru artar; Galaktik Enlem (b) ise düzlemden Kuzey Galaktik Kutbu’na (NGP) ölçülür.',
    keyInsight:
      'Samanyolu düzlemi Gök Ekvatoru’na i_G = 62.87° eğiktir (δ_NGP = +27.13°). Bu yüzden Samanyolu kuşağı gece gökyüzünde mevsimden mevsime farklı açılarla uzanır.',
    frameBlend: 1,
    latitudeDeg: 41,
    declinationDeg: 45.28,
    rightAscensionHours: 20.69,
    hourAngleHours: 22.0,
    cameraPreset: 'isometric',
    activeSystem: 'galactic',
    levelSystemPlane: true,
    layers: {
      showHorizontal: false,
      showEquatorial: true,
      showPzxTriangle: false,
      showDiurnalPath: false,
      showEcliptic: false,
      showGalactic: true,
      showAngleProofs: false,
      showLabels: true,
    },
  },
];

export const GLOSSARY_ITEMS: GlossaryItem[] = [
  {
    id: 'zenit',
    term: 'Zenit (Başucu) ve Nadir (Ayakucu)',
    symbol: 'Z / Z′',
    system: 'Temel',
    definition:
      'Dünya merkezinden gözlemciye çizilen doğrunun gök küresini yukarıda deldiği nokta Zenit (Z), tam karşıdaki alt nokta Nadir (Z′) olur.',
  },
  {
    id: 'ncp-scp',
    term: 'Kuzey ve Güney Gök Kutbu',
    symbol: 'NCP / SCP',
    system: 'Temel',
    definition:
      'Dünya’nın dönme ekseninin kuzey ve güney yönünde uzatılarak gök küresini deldiği noktalardır. Kuzey yarımkürede NCP’nin ufuktan yüksekliği daima enleme (φ) eşittir.',
    formula: 'h(NCP) = φ',
  },
  {
    id: 'celestial-equator',
    term: 'Gök Ekvatoru (Eşlek)',
    symbol: 'GE',
    system: 'Ekvatoryal',
    definition:
      'Dünya ekvator düzleminin uzayda gök küresini kestiği büyük çemberdir. Ufku tam Doğu (D) ve Batı (B) noktalarında keser; ufukla (90° − |φ|) açısı yapar.',
    formula: 'Eğim = 90° − |φ|',
  },
  {
    id: 'horizon',
    term: 'Ufuk Düzlemi ve Yerel Meridyen',
    symbol: 'K–D–G–B',
    system: 'Ufuksal',
    definition:
      'Ufuk düzlemi Zenit–Nadir eksenine dik büyük çemberdir. K–Z–G–Z′ ve kutuplardan geçen büyük çembere Yerel Meridyen (Öğlen Çemberi) denir.',
  },
  {
    id: 'azimuth',
    term: 'Azimut (Açıklık / Yatay Açı)',
    symbol: 'A',
    system: 'Ufuksal',
    definition:
      'Ufuk düzlemi üzerinde Kuzey (modern) veya Güney (klasik astronomi) noktasından saat yönünde yıldızın düşey çemberine kadar ölçülen 0°–360° arası açıdır.',
  },
  {
    id: 'altitude',
    term: 'Yükseklik ve Zenit Uzaklığı',
    symbol: 'h / z',
    system: 'Ufuksal',
    definition:
      'Yıldızın kendi düşey çemberi boyunca ufuktan açısal yüksekliğidir (−90° ile +90°). Zenit uzaklığı z = 90° − h bağıntısıyla verilir.',
    formula: 'z = 90° − h',
  },
  {
    id: 'declination',
    term: 'Dik Açıklık (Deklinasyon)',
    symbol: 'δ',
    system: 'Ekvatoryal',
    definition:
      'Coğrafi enlemin gökyüzündeki karşılığıdır. Gök Ekvatoru’ndan kuzeye (+) veya güneye (−) doğru −90° ile +90° arasında ölçülür.',
  },
  {
    id: 'hour-angle',
    term: 'Saat Açısı ve Sağ Açıklık',
    symbol: 'H / α',
    system: 'Ekvatoryal',
    definition:
      'Saat Açısı (H), yerel meridyenden batıya doğru ölçülür. Sağ Açıklık (α), İlkbahar Noktası’ndan (Υ) doğuya ölçülür ve H = LST − α ilişkisini sağlar.',
    formula: 'H = LST − α',
  },
  {
    id: 'pzx',
    term: 'PZX Gök Üçgeni',
    symbol: '△PZX',
    system: 'Dönüşüm',
    definition:
      'Gök Kutbu (P), Zenit (Z) ve Yıldız (X) köşelerinden oluşan küresel üçgendir. Ekvatoryal (δ, H) ve Ufuksal (A, h) koordinatları enlem (φ) aracılığıyla birbirine dönüştürür.',
    formula: 'sin h = sin φ sin δ + cos φ cos δ cos H',
  },
  {
    id: 'gun-gece-yayi',
    term: 'Gün Yayı ve Gece Yayı',
    symbol: '2H₀',
    system: 'Temel',
    definition:
      'Bir gökcisminin günlük çemberinin ufuk düzleminin üstünde kalan parçasına gün yayı, altında kalan parçasına gece yayı denir. Gök ekvatorundaki (δ = 0°) yıldızların gün ve gece yayları eşittir (12 saat).',
    formula: 'cos H₀ = −tan φ · tan δ',
  },
  {
    id: 'batmayan-yildiz',
    term: 'Batmayan ve Doğmayan Yıldızlar',
    symbol: 'h_U / h_L',
    system: 'Dönüşüm',
    definition:
      'Kuzey yarımkürede δ ≥ 90° − φ olan yıldızlar hiç batmaz (üst geçiş h_U ve alt geçiş h_L her ikisi de ufkun üstündedir); δ ≤ −(90° − φ) olan yıldızlar ise hiç doğmaz. Batmayan bir yıldızın kutup tarafındaki geçişlerinden φ = (h_U + h_L) / 2 bulunur.',
    formula: 'Batmayan: δ ≥ 90° − φ · Doğmayan: δ ≤ −90° + φ',
  },
  {
    id: 'ecliptic-plane',
    term: 'Ekliptik (Tutulum) ve Eksen Eğikliği',
    symbol: 'ε = 23.44°',
    system: 'Ekliptik',
    definition:
      'Dünya’nın Güneş çevresindeki yörünge düzleminin gök küresini kestiği büyük çemberdir. Gök Ekvatoru ile ε = 23° 26′ ≈ 23.44° açısı yapar; kesişim noktaları İlkbahar (Υ) ve Sonbahar (♎) ekinokslarıdır.',
    formula: 'ε = 23.44° · δ(NEP) = 90° − ε = +66.56°',
  },
  {
    id: 'ecliptic-coords',
    term: 'Ekliptik Boylam ve Enlem',
    symbol: 'λ / β',
    system: 'Ekliptik',
    definition:
      'Ekliptik Boylam (λ), İlkbahar Noktası’ndan (Υ) doğuya doğru Tutulum boyunca 0°–360° ölçülür. Ekliptik Enlem (β), Tutulum’dan Kuzey/Güney Ekliptik Kutbu’na doğru −90° ile +90° arasında ölçülür.',
    formula: 'sin β = sin δ cos ε − cos δ sin ε sin α',
  },
  {
    id: 'ecliptic-poles',
    term: 'Kuzey ve Güney Ekliptik Kutbu',
    symbol: 'NEP / SEP',
    system: 'Ekliptik',
    definition:
      'Tutulum düzlemine dik eksenin gök küresini deldiği noktalardır. NEP Ejderha (Draco) takımyıldızında (α = 18s, δ = +66.56°), SEP Kılıçbalığı (Dorado) takımyıldızındadır.',
    formula: '∠(NCP, NEP) = ε = 23.44°',
  },
  {
    id: 'galactic-plane',
    term: 'Galaktik Düzlem ve Galaktik Merkez',
    symbol: 'GC (Sgr A*)',
    system: 'Galaktik',
    definition:
      'Samanyolu Galaksisi’nin orta düzlemi temel alınır. Başlangıç yönü Yay (Sagittarius) takımyıldızındaki Galaktik Merkez’dir (l = 0°, b = 0°; α ≈ 17s 45d, δ ≈ −28.94°). Gök Ekvatoru’na 62.87° eğiktir.',
    formula: 'i_G = 90° − δ_NGP = 62.87°',
  },
  {
    id: 'galactic-coords',
    term: 'Galaktik Boylam ve Enlem',
    symbol: 'l / b',
    system: 'Galaktik',
    definition:
      'Galaktik Boylam (l), Galaktik Merkez’den (0°) Kuğu (90°), Antimerkez (180°) ve Yelken (270°) yönünde 0°–360° ölçülür. Galaktik Enlem (b), Samanyolu düzleminden Kuzey Galaktik Kutbu’na (NGP) doğru −90° ile +90° ölçülür.',
    formula: 'sin b = sin δ_NGP sin δ + cos δ_NGP cos δ cos(α − α_NGP)',
  },
  {
    id: 'galactic-poles',
    term: 'Kuzey ve Güney Galaktik Kutbu',
    symbol: 'NGP / SGP',
    system: 'Galaktik',
    definition:
      'IAU J2000 standardına göre NGP Berenis’in Saçı (Coma Berenices) takımyıldızında (α = 192.86°, δ = +27.13°), SGP ise Heykeltıraş (Sculptor) takımyıldızındadır.',
    formula: 'NGP: α = 12s 51d, δ = +27.13° · l(NCP) = 122.93°',
  },
];

export const CURRICULUM_QUESTIONS: PracticeQuestion[] = [
  {
    id: 'q-istanbul-solstice',
    badge: 'Meridyen Geçişi',
    prompt:
      'İstanbul’da (φ = 41° K), 21 Haziran günü dik açıklığı δ = +23.4° olan Güneş öğle vaktinde (H = 0°) ufuktan en fazla kaç derece (h_max) yükselir?',
    unit: '°',
    expectedAnswer: 72.4,
    tolerance: 0.3,
    formulaHint: 'h_max = 90° − |φ − δ|',
    solutionText:
      'Gök Ekvatoru güney ufkundan 90° − 41° = 49° yükselir. Güneş ekvatorun 23.4° kuzeyinde olduğu için h_max = 49° + 23.4° = 72.4° olur.',
    sceneSetup: {
      latitudeDeg: 41,
      declinationDeg: 23.44,
      hourAngleHours: 0,
      frameBlend: 1,
      cameraPreset: 'meridian-east',
      layers: { showHorizontal: true, showEquatorial: true, showAngleProofs: true, showDiurnalPath: true },
    },
  },
  {
    id: 'q-circumpolar-limit',
    badge: 'Batmayan Yıldız',
    prompt:
      'Ankara’da (φ = 40° K) bulunan bir gözlemci için, dik açıklığı (δ) en az kaç derece olan yıldızlar hiç batmayan (çevrimsel) yıldız olur?',
    unit: '°',
    expectedAnswer: 50,
    tolerance: 0.3,
    formulaHint: 'Batmayan yıldız sınırı: δ ≥ 90° − φ',
    solutionText:
      'Kuzey Gök Kutbu ufuktan 40° yüksektedir. Yıldızın günlük yörüngesinin kuzey ufkuna teğet olması için kutuptan uzaklığı 40°, yani dik açıklığı δ = 90° − 40° = +50° olmalıdır.',
    sceneSetup: {
      latitudeDeg: 40,
      declinationDeg: 50,
      hourAngleHours: 12,
      frameBlend: 1,
      cameraPreset: 'meridian-east',
      layers: { showHorizontal: false, showEquatorial: true, showAngleProofs: true, showDiurnalPath: true },
    },
  },
  {
    id: 'q-pdf-pole-height',
    badge: 'Ders Kitabı (Şekil 1.8)',
    prompt:
      'Kuzey kutbu tarafında gözlenen batmayan bir yıldızın üst geçiş yüksekliği h_U = 68°, alt geçiş yüksekliği h_L = 14° ölçülüyor. Gözlemcinin coğrafi enlemi (φ) kaç derecedir?',
    unit: '°',
    expectedAnswer: 41,
    tolerance: 0.3,
    formulaHint: 'φ = h(NCP) = (h_U + h_L) / 2',
    solutionText:
      'Yıldız kutup çevresinde simetrik döndüğü için Kuzey Gök Kutbu üst ve alt geçişin tam ortasındadır: φ = (68° + 14°) / 2 = 41° K.',
    sceneSetup: {
      latitudeDeg: 41,
      declinationDeg: 63,
      hourAngleHours: 0,
      frameBlend: 1,
      cameraPreset: 'meridian-east',
      layers: { showHorizontal: false, showEquatorial: true, showAngleProofs: true, showDiurnalPath: true },
    },
  },
  {
    id: 'q-equator-duration',
    badge: 'Ekvator (Dik Küre)',
    prompt:
      'Ekvator’da (φ = 0°) bulunan bir gözlemci için dik açıklığı δ = +35° olan bir yıldız bir günde kaç saat ufuk üstünde (gün yayı) kalır?',
    unit: ' saat',
    expectedAnswer: 12,
    tolerance: 0.2,
    formulaHint: 'cos H₀ = −tan(0°) · tan(δ) = 0 ⇒ H₀ = 90° = 6 saat',
    solutionText:
      'Ekvatorda dönme ekseni ufuk düzlemindedir; bu nedenle bütün yıldızların günlük çemberleri ufka diktir ve ufuk tarafından tam iki eş parçaya (12 saat gün yayı, 12 saat gece yayı) bölünür.',
    sceneSetup: {
      latitudeDeg: 0,
      declinationDeg: 35,
      hourAngleHours: 21,
      frameBlend: 1,
      cameraPreset: 'isometric',
      layers: { showHorizontal: true, showEquatorial: true, showAngleProofs: false, showDiurnalPath: true },
    },
  },
  {
    id: 'q-sydney-equator-tilt',
    badge: 'Güney Yarımküre',
    prompt:
      'Sidney’de (φ = −34° G) Gök Ekvatoru kuzey ufkundan en fazla kaç derece yükselir?',
    unit: '°',
    expectedAnswer: 56,
    tolerance: 0.3,
    formulaHint: 'Gök Ekvatoru ufuk eğimi = 90° − |φ|',
    solutionText:
      'Güney yarımkürede Güney Gök Kutbu (SCP) güney ufkundan 34° yükselir. Ona dik olan Gök Ekvatoru ise kuzey ufkundan 90° − 34° = 56° yükselir.',
    sceneSetup: {
      latitudeDeg: -34,
      declinationDeg: 0,
      hourAngleHours: 0,
      frameBlend: 1,
      cameraPreset: 'meridian-east',
      layers: { showHorizontal: false, showEquatorial: true, showAngleProofs: true, showDiurnalPath: true },
    },
  },
  {
    id: 'q-ecliptic-nep',
    badge: 'Ekliptik Sistemi',
    prompt:
      'Gök Ekvatoru ile Tutulum (Ekliptik) düzlemi arasındaki eğiklik ε = 23.44° olduğuna göre, Kuzey Ekliptik Kutbu’nun (NEP) dik açıklığı (δ) kaç derecedir?',
    unit: '°',
    expectedAnswer: 66.56,
    tolerance: 0.2,
    formulaHint: '∠(NCP, NEP) = ε ⇒ δ(NEP) = 90° − ε',
    solutionText:
      'İki düzlem arasındaki açı, onların normal eksenleri (NCP ve NEP) arasındaki açıya eşittir. Bu nedenle NEP, Kuzey Gök Kutbu’ndan 23.44° uzakta, yani δ = 90° − 23.44° = +66.56° dik açıklığındadır (α = 18s).',
    sceneSetup: {
      latitudeDeg: 41,
      declinationDeg: 66.56,
      rightAscensionHours: 18.0,
      hourAngleHours: 22.0,
      frameBlend: 1,
      cameraPreset: 'isometric',
      activeSystem: 'ecliptic',
      levelSystemPlane: true,
      layers: {
        showHorizontal: false,
        showEquatorial: true,
        showEcliptic: true,
        showGalactic: false,
        showDiurnalPath: false,
      },
    },
  },
  {
    id: 'q-galactic-inclination',
    badge: 'Galaktik Sistem (IAU J2000)',
    prompt:
      'IAU J2000 standardına göre Kuzey Galaktik Kutbu’nun (NGP) dik açıklığı δ_NGP = +27.13° olduğuna göre, Samanyolu Galaktik Düzlemi’nin Gök Ekvatoru ile yaptığı eğim açısı (i_G) kaç derecedir?',
    unit: '°',
    expectedAnswer: 62.87,
    tolerance: 0.2,
    formulaHint: 'i_G = ∠(NCP, NGP) = 90° − δ_NGP',
    solutionText:
      'Galaktik düzlemin normali NGP, Gök Ekvatoru’nun normali NCP’dir. İki düzlem arasındaki açı iki kutup arasındaki açıya eşit olduğundan i_G = 90° − 27.13° = 62.87° olur.',
    sceneSetup: {
      latitudeDeg: 41,
      declinationDeg: NGP_DEC_DEG,
      rightAscensionHours: NGP_RA_DEG / 15,
      hourAngleHours: 22.5,
      frameBlend: 1,
      cameraPreset: 'isometric',
      activeSystem: 'galactic',
      levelSystemPlane: true,
      layers: {
        showHorizontal: false,
        showEquatorial: true,
        showEcliptic: false,
        showGalactic: true,
        showDiurnalPath: false,
      },
    },
  },
];

/**
 * Generates a fresh, scientifically exact PZX altitude calculation question
 * directly verified by computeAstronomyState.
 */
export function generateDynamicPzxQuestion(seedCounter: number): PracticeQuestion {
  const latOptions = [36, 39, 41, 45, 52, -34];
  const decOptions = [-15, 0, 15, 25, 38, -20];
  const haOptions = [2, 3, 4, 20, 21, 22]; // hours

  const lat = latOptions[seedCounter % latOptions.length];
  const dec = decOptions[(seedCounter * 3 + 1) % decOptions.length];
  const haHours = haOptions[(seedCounter * 5 + 2) % haOptions.length];
  const haDeg = haHours * 15;

  const st = computeAstronomyState({
    latitudeDeg: lat,
    declinationDeg: dec,
    rightAscensionHours: 0,
    lstHours: normalizeHours(haHours),
    azimuthOrigin: 'N',
  });

  const latText = lat >= 0 ? `${lat}° K` : `${Math.abs(lat)}° G`;
  const decText = dec >= 0 ? `+${dec}°` : `${dec}°`;

  return {
    id: `q-dyn-${seedCounter}`,
    badge: 'Rastgele PZX Hesabı',
    prompt: `Enlemi φ = ${latText} olan bir gözlemci için dik açıklığı δ = ${decText} ve saat açısı H = ${haDeg}° (${haHours} saat) olan yıldızın ufuktan yüksekliği (h) kaç derecedir?`,
    unit: '°',
    expectedAnswer: Number(st.altitudeDeg.toFixed(1)),
    tolerance: 0.6,
    formulaHint: 'sin(h) = sin(φ)·sin(δ) + cos(φ)·cos(δ)·cos(H)',
    solutionText: `PZX kosinüs formülünden sin(h) = sin(${lat}°)·sin(${dec}°) + cos(${lat}°)·cos(${dec}°)·cos(${haDeg}°) hesaplanır. Buradan h = ${st.altitudeDeg.toFixed(1)}° ve Kuzey’den Azimut A = ${st.azimuthNorthDeg.toFixed(1)}° bulunur.`,
    sceneSetup: {
      latitudeDeg: lat,
      declinationDeg: dec,
      hourAngleHours: haHours,
      frameBlend: 1,
      cameraPreset: 'isometric',
      layers: {
        showHorizontal: true,
        showEquatorial: true,
        showPzxTriangle: true,
        showDiurnalPath: true,
      },
    },
  };
}
