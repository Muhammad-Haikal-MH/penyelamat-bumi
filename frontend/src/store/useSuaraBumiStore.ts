import { create } from "zustand";
import { EARTHQUAKES, VOLCANOES } from "@/data/mockGeohazard";
import type { MagmaEnvelope, MagmaMyLocationData } from "@/services/magma";
import type { ExitResult } from "@/services/exitRoute";
import {
  AccessibilitySettings,
  ActiveSimulation,
  LocationSource,
  NavFocusTab,
  PanelContextKind,
  UserLocationScenario,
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
  activeNavTab: NavFocusTab;
  isPanelOpen: boolean;
  panelContext: PanelContextKind;
  activeSimulation: ActiveSimulation;
  selectedLocationId: string | null;
  locationSource: LocationSource | null;
  customGpsScenario: UserLocationScenario | null;
  officialLocationAwareness: MagmaEnvelope<MagmaMyLocationData> | null;
  liveExitRoute: ExitResult | null;
  setLiveExitRoute: (route: ExitResult | null) => void;
  selectedOfficialVolcanoCode: string | null;
  selectedOfficialQuakeId: string | null;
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

  selectNavTab: (tab: NavFocusTab) => void;
  openPanelFor: (context: PanelContextKind) => void;
  closePanel: () => void;
  setSelectedLocationId: (id: string, openPanel?: boolean) => void;
  setCustomGpsScenario: (
    scenario: UserLocationScenario,
    source?: "gps" | "search"
  ) => void;
  setOfficialLocationAwareness: (
    data: MagmaEnvelope<MagmaMyLocationData> | null
  ) => void;
  clearLocation: () => void;
  selectOfficialVolcano: (
    code: string,
    coords?: [number, number],
    openPanel?: boolean
  ) => void;
  selectOfficialQuake: (
    id: string,
    coords?: [number, number],
    openPanel?: boolean
  ) => void;
  setSelectedVolcanoId: (id: string, openPanel?: boolean) => void;
  setSelectedQuakeId: (id: string, openPanel?: boolean) => void;
  viewVolcanoOnMap: (id: string, coords: [number, number]) => void;
  viewQuakeOnMap: (id: string, coords: [number, number]) => void;
  startEruptionSimulation: (volcanoId: string) => void;
  startEarthquakeSimulation: (quakeId: string) => void;
  stopSimulation: () => void;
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
  activeNavTab: "map",
  isPanelOpen: false,
  panelContext: "volcano-detail",
  activeSimulation: null,
  selectedLocationId: null,
  locationSource: null,
  customGpsScenario: null,
  officialLocationAwareness: null,
  liveExitRoute: null,
  setLiveExitRoute: (liveExitRoute) => set({ liveExitRoute }),
  selectedOfficialVolcanoCode: null,
  selectedOfficialQuakeId: null,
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
      // updates & directory overlays unmount side panel so only one VirtualPresenter3D exists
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
      officialLocationAwareness: null,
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

  setOfficialLocationAwareness: (officialLocationAwareness) =>
    set({ officialLocationAwareness }),

  clearLocation: () =>
    set((state) => ({
      selectedLocationId: null,
      locationSource: null,
      customGpsScenario: null,
      officialLocationAwareness: null,
      isPanelOpen:
        state.panelContext === "location" || state.panelContext === "route"
          ? false
          : state.isPanelOpen,
      activeNavTab: state.activeNavTab === "route" ? "map" : state.activeNavTab,
      focusedMapTarget: null,
    })),

  selectOfficialVolcano: (code, coords, openPanel = true) =>
    set((state) => ({
      selectedOfficialVolcanoCode: code,
      selectedOfficialQuakeId: null,
      activeNavTab: "map",
      panelContext: "volcano-detail",
      isPanelOpen: openPanel,
      layers: { ...state.layers, volcanoes: true },
      focusedMapTarget: coords ?? state.focusedMapTarget,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  selectOfficialQuake: (id, coords, openPanel = true) =>
    set((state) => ({
      selectedOfficialQuakeId: id,
      selectedOfficialVolcanoCode: null,
      activeNavTab: "map",
      panelContext: "earthquake",
      isPanelOpen: openPanel,
      layers: { ...state.layers, shakeMap: true },
      focusedMapTarget: coords ?? state.focusedMapTarget,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  setSelectedVolcanoId: (selectedVolcanoId, openPanel = true) =>
    set((state) => ({
      selectedVolcanoId,
      selectedOfficialVolcanoCode: null,
      activeNavTab: "map",
      panelContext: "volcano-detail",
      isPanelOpen: openPanel,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  setSelectedQuakeId: (selectedQuakeId, openPanel = true) =>
    set((state) => ({
      selectedQuakeId,
      selectedOfficialQuakeId: null,
      activeNavTab: "map",
      panelContext: "earthquake",
      isPanelOpen: openPanel,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  viewVolcanoOnMap: (selectedVolcanoId, coords) =>
    set((state) => ({
      selectedVolcanoId,
      selectedOfficialVolcanoCode: null,
      activeNavTab: "map",
      panelContext: "volcano-detail",
      isPanelOpen: true,
      layers: { ...state.layers, volcanoes: true },
      focusedMapTarget: coords,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  viewQuakeOnMap: (selectedQuakeId, coords) =>
    set((state) => ({
      selectedQuakeId,
      selectedOfficialQuakeId: null,
      activeNavTab: "map",
      panelContext: "earthquake",
      isPanelOpen: true,
      layers: { ...state.layers, shakeMap: true },
      focusedMapTarget: coords,
      presenter: { ...state.presenter, currentSentenceIndex: 0 },
    })),

  startEruptionSimulation: (volcanoId) =>
    set((state) => {
      const v = VOLCANOES.find((item) => item.id === volcanoId) ?? VOLCANOES[0];
      return {
        activeNavTab: "map",
        activeSimulation: { kind: "eruption", volcanoId: v.id },
        selectedVolcanoId: v.id,
        panelContext: "volcano-detail",
        isPanelOpen: true,
        mapPitchMode: "3d",
        forecastHourIndex: v.id === "anak-krakatau" ? 2 : 0,
        isTimelinePlaying: v.id === "anak-krakatau",
        layers: { ...state.layers, volcanoes: true, ashPlume: true },
        focusedMapTarget: v.coordinates,
        presenter: { ...state.presenter, currentSentenceIndex: 0 },
      };
    }),

  startEarthquakeSimulation: (quakeId) =>
    set((state) => {
      const q = EARTHQUAKES.find((item) => item.id === quakeId) ?? EARTHQUAKES[0];
      return {
        activeNavTab: "map",
        activeSimulation: { kind: "earthquake", quakeId: q.id },
        selectedQuakeId: q.id,
        panelContext: "earthquake",
        isPanelOpen: true,
        isTimelinePlaying: false,
        layers: { ...state.layers, shakeMap: true },
        focusedMapTarget: q.coordinates,
        presenter: { ...state.presenter, currentSentenceIndex: 0 },
      };
    }),

  stopSimulation: () =>
    set((state) => ({
      activeSimulation: null,
      isTimelinePlaying: false,
      isPanelOpen:
        state.panelContext === "location" || state.panelContext === "route"
          ? state.isPanelOpen
          : false,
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
