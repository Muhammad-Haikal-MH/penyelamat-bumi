import { create } from "zustand";
import {
  AccessibilitySettings,
  LocationSource,
  NavFocusTab,
  PanelContextKind,
  UserLocationScenario,
  UserMode,
} from "@/types/disaster";

export interface LayerVisibility {
  ashPlume: boolean;
  shakeMap: boolean;
  volcanoes: boolean;
  evacuationRoute: boolean;
}

interface PresenterState {
  isSpeaking: boolean;
  speechRate: number;
  currentSentenceIndex: number;
}

interface SuaraBumiState {
  userMode: UserMode;
  activeNavTab: NavFocusTab;
  isPanelOpen: boolean;
  panelContext: PanelContextKind;
  selectedLocationId: string | null;
  locationSource: LocationSource | null;
  customGpsScenario: UserLocationScenario | null;
  selectedVolcanoId: string;
  selectedQuakeId: string;
  forecastHourIndex: number;
  isTimelinePlaying: boolean;
  layers: LayerVisibility;
  presenter: PresenterState;
  accessibility: AccessibilitySettings;
  focusedMapTarget: [number, number] | null;
  mapPitchMode: "3d" | "2d";
  mapBearingResetTick: number;
  voiceCommandStatus: string | null;

  setUserMode: (mode: UserMode) => void;
  selectNavTab: (tab: NavFocusTab) => void;
  openPanelFor: (context: PanelContextKind) => void;
  closePanel: () => void;
  setSelectedLocationId: (id: string, openPanel?: boolean) => void;
  setCustomGpsScenario: (
    scenario: UserLocationScenario,
    source?: "gps" | "search"
  ) => void;
  clearLocation: () => void;
  setSelectedVolcanoId: (id: string, openPanel?: boolean) => void;
  setSelectedQuakeId: (id: string, openPanel?: boolean) => void;
  viewVolcanoOnMap: (id: string, coords: [number, number]) => void;
  simulateEruptionOnMap: (id: string, coords: [number, number]) => void;
  viewQuakeOnMap: (id: string, coords: [number, number]) => void;
  viewAshOnMap: (coords: [number, number], hourIndex?: number) => void;
  simulateAshTimeline: () => void;
  setForecastHourIndex: (idx: number) => void;
  toggleTimelinePlaying: () => void;
  toggleLayer: (key: keyof LayerVisibility) => void;
  setPresenterState: (partial: Partial<PresenterState>) => void;
  updateAccessibility: (partial: Partial<AccessibilitySettings>) => void;
  focusMapOn: (coords: [number, number]) => void;
  toggleMapPitchMode: () => void;
  triggerBearingReset: () => void;
  setVoiceCommandStatus: (msg: string | null) => void;
}

export const useSuaraBumiStore = create<SuaraBumiState>((set) => ({
  userMode: "citizen",
  activeNavTab: "map",
  isPanelOpen: false,
  panelContext: "location",
  selectedLocationId: null,
  locationSource: null,
  customGpsScenario: null,
  selectedVolcanoId: "anak-krakatau",
  selectedQuakeId: "eq-selat-sunda-2026",
  forecastHourIndex: 2,
  isTimelinePlaying: false,
  layers: {
    ashPlume: true,
    shakeMap: true,
    volcanoes: true,
    evacuationRoute: true,
  },
  presenter: {
    isSpeaking: false,
    speechRate: 1,
    currentSentenceIndex: 0,
  },
  accessibility: {
    fontSize: "normal",
    highContrast: false,
    dyslexiaFont: false,
    reducedMotion: false,
    autoReadAlerts: false,
    voiceGuidance: false,
    isOpen: false,
  },
  focusedMapTarget: null,
  mapPitchMode: "3d",
  mapBearingResetTick: 0,
  voiceCommandStatus: null,

  setUserMode: (userMode) => set({ userMode }),

  selectNavTab: (tab) =>
    set((state) => {
      if (tab === "map") {
        return {
          activeNavTab: "map",
          isPanelOpen: false,
        };
      }
      if (tab === "route") {
        return {
          activeNavTab: "route",
          panelContext: "route",
          isPanelOpen: true,
          layers: {
            ...state.layers,
            evacuationRoute: true,
          },
          presenter: { ...state.presenter, currentSentenceIndex: 0 },
        };
      }
      // Directory views (eruption, earthquake, ash) hide the map drawer so there is no overlap
      return {
        activeNavTab: tab,
        isPanelOpen: false,
        presenter: { ...state.presenter, currentSentenceIndex: 0 },
      };
    }),

  openPanelFor: (panelContext) =>
    set((state) => ({
      activeNavTab: panelContext === "route" ? "route" : "map",
      panelContext,
      isPanelOpen: true,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  closePanel: () =>
    set((state) => ({
      isPanelOpen: false,
      activeNavTab: state.activeNavTab === "route" ? "map" : state.activeNavTab,
    })),

  setSelectedLocationId: (selectedLocationId, openPanel = true) =>
    set((state) => ({
      selectedLocationId,
      locationSource: "simulation",
      customGpsScenario: null,
      activeNavTab: "map",
      panelContext: "location",
      isPanelOpen: openPanel,
      layers: { ...state.layers, evacuationRoute: true },
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  setCustomGpsScenario: (customGpsScenario, source = "gps") =>
    set((state) => ({
      customGpsScenario,
      selectedLocationId: "custom-gps",
      locationSource: source,
      activeNavTab: "map",
      panelContext: "location",
      isPanelOpen: true,
      layers: { ...state.layers, evacuationRoute: true },
      focusedMapTarget: customGpsScenario.coordinates,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  clearLocation: () =>
    set((state) => ({
      selectedLocationId: null,
      locationSource: null,
      customGpsScenario: null,
      isPanelOpen:
        state.panelContext === "location" || state.panelContext === "route"
          ? false
          : state.isPanelOpen,
      activeNavTab: state.activeNavTab === "route" ? "map" : state.activeNavTab,
      focusedMapTarget: null,
    })),

  setSelectedVolcanoId: (selectedVolcanoId, openPanel = true) =>
    set((state) => ({
      selectedVolcanoId,
      activeNavTab: "map",
      panelContext: "volcano-detail",
      isPanelOpen: openPanel,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  setSelectedQuakeId: (selectedQuakeId, openPanel = true) =>
    set((state) => ({
      selectedQuakeId,
      activeNavTab: "map",
      panelContext: "earthquake",
      isPanelOpen: openPanel,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  viewVolcanoOnMap: (selectedVolcanoId, coords) =>
    set((state) => ({
      selectedVolcanoId,
      activeNavTab: "map",
      panelContext: "volcano-detail",
      isPanelOpen: true,
      isTimelinePlaying: false,
      layers: { ...state.layers, volcanoes: true },
      focusedMapTarget: coords,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  simulateEruptionOnMap: (selectedVolcanoId, coords) =>
    set((state) => ({
      selectedVolcanoId,
      activeNavTab: "map",
      panelContext: "volcano-detail",
      isPanelOpen: true,
      mapPitchMode: "3d",
      forecastHourIndex: 0,
      isTimelinePlaying: true,
      layers: { ...state.layers, volcanoes: true, ashPlume: true },
      focusedMapTarget: coords,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  viewQuakeOnMap: (selectedQuakeId, coords) =>
    set((state) => ({
      selectedQuakeId,
      activeNavTab: "map",
      panelContext: "earthquake",
      isPanelOpen: true,
      layers: { ...state.layers, shakeMap: true },
      focusedMapTarget: coords,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  viewAshOnMap: (coords, hourIndex) =>
    set((state) => ({
      activeNavTab: "map",
      panelContext: "ash",
      isPanelOpen: true,
      isTimelinePlaying: false,
      forecastHourIndex:
        typeof hourIndex === "number" ? hourIndex : state.forecastHourIndex,
      layers: { ...state.layers, ashPlume: true },
      focusedMapTarget: coords,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  simulateAshTimeline: () =>
    set((state) => ({
      activeNavTab: "map",
      isPanelOpen: false,
      mapPitchMode: "3d",
      forecastHourIndex: 0,
      isTimelinePlaying: true,
      layers: { ...state.layers, ashPlume: true },
      focusedMapTarget: [106.05, -6.18],
    })),

  setForecastHourIndex: (forecastHourIndex) => set({ forecastHourIndex }),
  toggleTimelinePlaying: () =>
    set((state) => ({ isTimelinePlaying: !state.isTimelinePlaying })),
  toggleLayer: (key) =>
    set((state) => ({
      layers: { ...state.layers, [key]: !state.layers[key] },
    })),
  setPresenterState: (partial) =>
    set((state) => ({
      presenter: { ...state.presenter, ...partial },
    })),
  updateAccessibility: (partial) =>
    set((state) => ({
      accessibility: { ...state.accessibility, ...partial },
    })),
  focusMapOn: (focusedMapTarget) => set({ focusedMapTarget }),
  toggleMapPitchMode: () =>
    set((state) => ({
      mapPitchMode: state.mapPitchMode === "3d" ? "2d" : "3d",
    })),
  triggerBearingReset: () =>
    set((state) => ({ mapBearingResetTick: state.mapBearingResetTick + 1 })),
  setVoiceCommandStatus: (voiceCommandStatus) => set({ voiceCommandStatus }),
}));
