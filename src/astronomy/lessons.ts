export type CameraPresetId = 'isometric' | 'meridian-east' | 'earth-side' | 'zenith-top' | 'pole-axis';

export interface LayerFlags {
  showHorizontal: boolean;
  showEquatorial: boolean;
  showPzxTriangle: boolean;
  showDiurnalPath: boolean;
  showEcliptic: boolean;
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
  hourAngleHours: number;
  cameraPreset: CameraPresetId;
  layers: Partial<LayerFlags>;
}

export interface GlossaryItem {
  id: string;
  term: string;
  symbol: string;
  system: 'Temel' | 'Ufuksal' | 'Ekvatoryal' | 'Dönüşüm';
  definition: string;
  formula?: string;
}

export const GUIDED_STEPS: GuidedStep[] = [
  {
    id: 1,
    title: '1. Dünya Üzerindeki Gözlemci ve Teğet Ufuk',
    shortLabel: 'Dünya Üzeri',
    explanation:
      'Dünya’nın dönme ekseni dik dururken, φ enleminde duran gözlemcinin başucu (Zenit) doğrusu yerin merkezinden dışarı uzanır. Ayaklarının altındaki yerel ufuk düzlemi Dünya yüzeyine teğettir.',
    keyInsight:
      'Gözlemcinin Zenit doğrusu ile Ekvator düzlemi arasındaki açı tam olarak coğrafi enlem φ kadardır.',
    frameBlend: 0,
    latitudeDeg: 41,
    declinationDeg: 32,
    hourAngleHours: 21.8,
    cameraPreset: 'earth-side',
    layers: {
      showHorizontal: false,
      showEquatorial: true,
      showPzxTriangle: false,
      showDiurnalPath: false,
      showEcliptic: false,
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
    layers: {
      showHorizontal: false,
      showEquatorial: true,
      showPzxTriangle: false,
      showDiurnalPath: true,
      showEcliptic: false,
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
    layers: {
      showHorizontal: true,
      showEquatorial: false,
      showPzxTriangle: false,
      showDiurnalPath: true,
      showEcliptic: false,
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
    layers: {
      showHorizontal: false,
      showEquatorial: true,
      showPzxTriangle: false,
      showDiurnalPath: true,
      showEcliptic: true,
      showAngleProofs: false,
      showLabels: true,
    },
  },
  {
    id: 5,
    title: '5. İki Sistemin Köprüsü: PZX Gök Üçgeni ve Enlem',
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
    layers: {
      showHorizontal: true,
      showEquatorial: true,
      showPzxTriangle: true,
      showDiurnalPath: true,
      showEcliptic: false,
      showAngleProofs: true,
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
];
