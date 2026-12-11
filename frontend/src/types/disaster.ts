export type VolcanoLevel = 1 | 2 | 3 | 4;

export type UserMode = "citizen" | "analyst";

export type NavFocusTab = "map" | "updates" | "directory" | "route";

export type LocationSource = "gps" | "search" | "simulation";

export type PanelContextKind =
  | "location"
  | "volcano-detail"
  | "earthquake"
  | "route";

export type ActiveSimulation =
  | { kind: "eruption"; volcanoId: string }
  | { kind: "earthquake"; quakeId: string }
  | null;

export type InaRiskTier = "tinggi" | "sedang" | "waspada" | "aman";

export interface VolcanoEruptionPotential {
  status: "Sedang Erupsi" | "Potensi Tinggi" | "Potensi Sedang" | "Stabil";
  simKind: "eruption" | "quake" | "none";
  linkedQuakeId?: string;
  willTriggerQuake: boolean;
  willEmitAsh: boolean;
  next24hSummary: string;
  windHeadingDeg: number;
  windHeadingLabel: string;
  predictedAshReachKm: number;
  predictedAffectedCities: string[];
}

export interface VolcanoRecord {
  id: string;
  name: string;
  province: string;
  coordinates: [number, number]; // [lng, lat]
  elevationM: number;
  level: VolcanoLevel;
  levelLabel: "Normal" | "Waspada" | "Siaga" | "Awas";
  aviationColor: "GREEN" | "YELLOW" | "ORANGE" | "RED";
  safeRadiusKm: number;
  ashColumnHeightM: number;
  lastUpdated: string;
  visualSummary: string;
  officialRecommendation: string;
  eruptionPotential: VolcanoEruptionPotential;
  broadcastScript: string[];
  lstmForecast: LstmPoint[];
  lstmMetrics: {
    mae: number;
    poissonDeviance: number;
    expectedNext24hTotal: number;
  };
}

export interface EarthquakeRecord {
  id: string;
  title: string;
  sourceType: "tektonik" | "vulkanik";
  sourceLabel: string;
  linkedVolcanoId?: string;
  timeWib: string;
  coordinates: [number, number]; // [lng, lat]
  magnitude: number;
  depthKm: number;
  mmiMax: string;
  nearestVolcano: string;
  tsunamiPotential: boolean;
  summary: string;
  broadcastScript: string[];
  shakeContours: {
    mmi: string;
    radiusKm: number;
    color: string;
    label: string;
  }[];
}

export interface InaRiskRegionZone {
  id: string;
  name: string;
  province: string;
  population: number;
  coordinates: [number, number];
  polygon: [number, number][];
  impacts: Record<
    string,
    {
      risk: InaRiskTier;
      label: string;
      detail: string;
    }
  >;
}

export interface DisasterFeedItem {
  id: string;
  timing: "ongoing" | "upcoming";
  category: "eruption" | "earthquake";
  severity: "tinggi" | "sedang" | "waspada";
  title: string;
  timeWindow: string;
  region: string;
  summary: string;
  targetSimulation:
    | { kind: "eruption"; volcanoId: string }
    | { kind: "earthquake"; quakeId: string };
}

export interface WindLayer {
  altitudeM: number;
  pressureHpa: number;
  speedKmh: number;
  directionDeg: number;
  directionCardinal: string;
}

export interface AshTrajectoryFrame {
  hourOffset: number; // 0..24
  label: string;
  plumeCenter: [number, number];
  spreadKm: number;
  lengthKm: number;
  bearingDeg: number;
  maxConcentrationUgM3: number;
  polygonCoords: [number, number][];
  innerCoreCoords: [number, number][];
  affectedDistrictCount: number;
  closedAirportCount: number;
  headline: string;
}

export interface AffectedDistrict {
  id: string;
  name: string;
  regency: string;
  province: string;
  coordinates: [number, number];
  ashIntensity: "Tebal" | "Sedang" | "Tipis";
  mmiScale: string;
  populationExposed: number;
  onsetHour: number;
}

export interface AffectedAirport {
  iata: string;
  name: string;
  city: string;
  coordinates: [number, number];
  status: "Ditutup Sementara" | "Pembatasan Sektor" | "Waspada Abu";
  impactedFlights: number;
  impactedPassengers: number;
}

export interface LstmPoint {
  hourLabel: string;
  hourIndex: number;
  observed: number | null;
  predicted: number | null;
  lowerBound: number | null;
  upperBound: number | null;
}

export interface TurnByTurnStep {
  instruction: string;
  distanceText: string;
  maneuver: "straight" | "left" | "right" | "arrive";
}

export interface RouteComparison {
  originLabel: string;
  shelterLabel: string;
  originCoords: [number, number];
  shelterCoords: [number, number];
  dijkstra: {
    label: string;
    distanceKm: number;
    durationMin: number;
    riskScore: number;
    coordinates: [number, number][];
    notes: string[];
    turnByTurn: TurnByTurnStep[];
  };
  shortestPath: {
    label: string;
    distanceKm: number;
    durationMin: number;
    riskScore: number;
    coordinates: [number, number][];
    hazardWarning: string;
  };
}

export interface UserLocationScenario {
  id: string;
  name: string;
  regionLabel: string;
  coordinates: [number, number];
  safetyStatus: "safe" | "caution" | "danger";
  safetyBadge: string;
  headline: string;
  citizenSummary: string;
  analystSummary: string;
  distanceFromVolcanoKm: number;
  mmiExpected: string;
  ashRiskLabel: string;
  mitigationSteps: {
    id: string;
    title: string;
    detail: string;
    priority: "urgent" | "recommended" | "info";
  }[];
  broadcastSentences: string[];
  route: RouteComparison;
}

export interface AccessibilitySettings {
  fontSize: "normal" | "large" | "xlarge";
  highContrast: boolean;
  dyslexiaFont: boolean;
  reducedMotion: boolean;
  autoReadAlerts: boolean;
  voiceGuidance: boolean;
  isOpen: boolean;
}
