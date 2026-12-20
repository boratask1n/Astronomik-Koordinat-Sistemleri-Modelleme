import type { AzimuthOrigin, CoordinateSystemId } from './math.ts';
import type { CameraPresetId, LayerFlags } from './lessons.ts';

export type DiagramViewId = 'meridian' | 'horizon-plan' | 'ecliptic-2d' | 'galactic-2d';
export type SidePanelTabId = 'ai' | 'diagram' | 'calculator' | 'quiz' | 'glossary';

export interface ModelStateSnapshot {
  activeSystem: CoordinateSystemId;
  levelSystemPlane: boolean;
  latitudeDeg: number;
  declinationDeg: number;
  rightAscensionHours: number;
  lstHours: number;
  hourAngleHours: number;
  dayOfYear: number;
  dateLabel: string;
  localSolarHours: number;
  trackingSun: boolean;
  azimuthOrigin: AzimuthOrigin;
  frameBlend: number;
  cameraPreset: CameraPresetId;
  isPlaying: boolean;
  playSpeed: number;
  layers: LayerFlags;
  sidePanelOpen: boolean;
  sidePanelTab: SidePanelTabId;
  diagramView: DiagramViewId;
  // Live computed readout
  altitudeDeg: number;
  azimuthNorthDeg: number;
  azimuthSouthDeg: number;
  eclipticLonDeg: number;
  eclipticLatDeg: number;
  galacticLonDeg: number;
  galacticLatDeg: number;
  hMaxDeg: number;
  hMinDeg: number;
  visibleDurationHours: number;
  starRegimeLabel: string;
}

export interface ConfigureScenePayload {
  activeSystem?: CoordinateSystemId;
  levelSystemPlane?: boolean;
  latitudeDeg?: number;
  declinationDeg?: number;
  rightAscensionHours?: number;
  hourAngleHours?: number;
  lstHours?: number;
  dayOfYear?: number;
  localSolarHours?: number;
  trackingSun?: boolean;
  azimuthOrigin?: AzimuthOrigin;
  frameBlend?: number;
  cameraPreset?: CameraPresetId;
  isPlaying?: boolean;
  playSpeed?: number;
  layers?: Partial<LayerFlags>;
}

export type ModelCommand =
  | { type: 'configure_scene'; payload: ConfigureScenePayload }
  | {
      type: 'set_object_coordinates';
      payload: {
        system: 'equatorial' | 'ecliptic' | 'galactic' | 'horizontal';
        lonOrRaDeg: number;
        latOrDecDeg: number;
        latitudeDeg?: number;
        azimuthOrigin?: AzimuthOrigin;
        switchToSystem?: boolean;
      };
    }
  | { type: 'select_preset_object'; payload: { presetId: string } }
  | { type: 'animate_morph'; payload: { target: 'earth' | 'horizon' | 'toggle' } }
  | {
      type: 'control_side_panel';
      payload: {
        open?: boolean;
        tab?: SidePanelTabId;
        diagramView?: DiagramViewId;
        showRightAngles?: boolean;
        showStarAngles?: boolean;
      };
    }
  | { type: 'load_guided_step'; payload: { stepNumber: number } }
  | { type: 'reset_scene' };

export interface DemoStepCard {
  id: string;
  title: string;
  subtitle: string;
  command: ModelCommand;
}

export interface ChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

export interface ChatApiRequest {
  message: string;
  history: ChatHistoryItem[];
  currentState: ModelStateSnapshot;
}

export interface ChatApiResponse {
  reply: string;
  actions: ModelCommand[];
  actionSummaries: string[];
  demoSteps: DemoStepCard[];
  suggestedDiagramView?: DiagramViewId;
  error?: string;
}
