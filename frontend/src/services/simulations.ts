import { getApiBase } from "@/lib/apiBase";

const apiBase = getApiBase();

export interface VolcanoForecast {
  simulation: true;
  label: string;
  volcano_code: string;
  as_of_day: string;
  forecast_day: string;
  forecast: { expected_events: number; interval80: [number, number]; definition: string };
  history: { day: string; total_volcanic: number }[];
  baselines: { persistence: number; mean7: number };
  model_evaluation: {
    lstm: { mae: number; poisson_deviance: number; n: number };
    persistence: { mae: number; poisson_deviance: number };
    mean7: { mae: number; poisson_deviance: number };
    interval80_coverage: number;
    dispersion?: number;
    test_start: string;
  };
  source: string;
  disclaimer: string;
}

export interface RiskRouteLine {
  geometry: { type: "LineString"; coordinates: [number, number][] };
  length_m: number;
  exposure_index: number;
  mean_mmi: number | null;
  max_mmi: number | null;
  km_mmi_ge_7: number;
  bridges_or_tunnels: number;
  segments: number;
}

export interface RiskRouteResult {
  simulation: true;
  label: string;
  scenario: {
    area_id: string;
    event: { event_id: string; title: string | null; magnitude: number | null; event_time: string | null; source: string; source_url: string | null };
    road_data: string;
  };
  parameters: { beta: number; mode: string; mmi_floor: number; mmi_ceiling: number };
  routes: { shortest: RiskRouteLine; risk_aware: RiskRouteLine };
  comparison: { exposure_reduction_pct: number | null; km_mmi_ge_7_reduction: number; length_increase_pct: number | null };
  source: string;
  disclaimer: string;
}

export interface RiskExitResult {
  simulation: true;
  label: string;
  scenario: RiskRouteResult["scenario"];
  parameters: { beta: number; mode: string; hazard_threshold_mmi: number };
  route: RiskRouteLine;
  exit_point: [number, number];
  source: string;
  disclaimer: string;
}

export interface VolcanoSchematicRoute {
  kind: "volcano-schematic";
  simulation: true;
  label: string;
  scenario: { area_id: string };
  routes: Record<"shortest" | "risk_aware", Pick<RiskRouteLine, "geometry">>;
}

export type RiskRouteView = RiskRouteResult | RiskExitResult | VolcanoSchematicRoute;

export interface RiskRouteRequest {
  area_id: string;
  event_id: string;
  origin: { lat: number; lng: number };
  destination?: { lat: number; lng: number };
  beta: number;
  mode: "vehicle" | "walk";
  route_kind?: "compare" | "exit";
  hazard_threshold_mmi?: number;
}

export interface RiskScenarios {
  label: string;
  areas: { area_id: string; bbox: [number, number, number, number]; segments: number }[];
  events: { event_id: string; title: string | null; magnitude: number | null; event_time: string | null; source_url: string | null }[];
}

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    return typeof body?.detail === "string" ? body.detail : `Permintaan gagal (${response.status})`;
  } catch {
    return `Permintaan gagal (${response.status})`;
  }
}

export interface EruptionOutlookRow {
  days: number;
  until: string;
  probability: number | null;
  usable: boolean;
  skill_vs_climatology: number | null;
  auc: number | null;
}

export type OutlookKey = "erupsi" | "awan_panas" | "guguran" | "hembusan" | "tremor" | "banjir";

export interface EruptionTarget {
  definition: string;
  covered: boolean;
  reason?: string;
  horizons?: EruptionOutlookRow[];
  window50?: { from_day: number; to_day: number; from_date: string; to_date: string } | null;
  historical_rate_per_day?: number;
  observed_30d?: number;
  observed_days_30?: number;
  rate_200d?: number;
}

export interface SeismicWeek {
  usable: boolean;
  reason?: string;
  expected_per_day?: number;
  last7_per_day?: number;
  from_date?: string;
  to_date?: string;
  evaluation?: {
    n: number;
    volcanoes: number;
    volcanoes_won: number;
    model: { mae: number; poisson_deviance: number };
    mean7: { mae: number; poisson_deviance: number };
    test_start: string;
  };
}

export interface EruptionOutlook {
  label: string;
  volcano_code: string;
  as_of_day: string;
  targets: Record<OutlookKey, EruptionTarget>;
  seismic7?: SeismicWeek;
  lahar: { eruptive_days_30: number; avalanche_days_30: number; material_available: boolean };
  notes: string[];
  source: string;
  disclaimer: string;
}

export async function getEruptionOutlook(code: string): Promise<EruptionOutlook> {
  const response = await fetch(`${apiBase}/api/forecast/eruption-outlook?code=${encodeURIComponent(code)}`, { cache: "no-store" });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function getVolcanoForecast(code: string): Promise<VolcanoForecast> {
  const response = await fetch(`${apiBase}/api/forecast/volcanic-seismicity?code=${encodeURIComponent(code)}`, { cache: "no-store" });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function getRiskScenarios(): Promise<RiskScenarios> {
  const response = await fetch(`${apiBase}/api/routing/risk-demo/scenarios`, { cache: "no-store" });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function requestRiskRoute(body: RiskRouteRequest & { route_kind: "exit" }): Promise<RiskExitResult>;
export async function requestRiskRoute(body: RiskRouteRequest): Promise<RiskRouteResult>;
export async function requestRiskRoute(body: RiskRouteRequest): Promise<RiskRouteView> {
  const response = await fetch(`${apiBase}/api/routing/risk-demo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export interface ForecastModelInfo {
  label: string;
  trained_at: string;
  window_days: number;
  split: { val_start: string; test_start: string };
  sizes: { train: number; val: number; test: number };
  volcanoes: string[];
  test: {
    lstm: { mae: number; poisson_deviance: number; n: number };
    persistence: { mae: number; poisson_deviance: number };
    mean7: { mae: number; poisson_deviance: number };
    interval80_coverage: number;
  };
  disclaimer: string;
}

export async function getForecastModelInfo(): Promise<ForecastModelInfo> {
  const response = await fetch(`${apiBase}/api/forecast/model-info`, { cache: "no-store" });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export interface TtsStatus {
  available: boolean;
  engine: string | null;
  detail: string | null;
}

export async function getTtsStatus(): Promise<TtsStatus> {
  const response = await fetch(`${apiBase}/api/tts/status`, { cache: "no-store" });
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function fetchNarrationAudio(text: string, signal?: AbortSignal): Promise<string> {
  const response = await fetch(`${apiBase}/api/tts/narrate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  });
  if (!response.ok) throw new Error(await readError(response));
  return URL.createObjectURL(await response.blob());
}
