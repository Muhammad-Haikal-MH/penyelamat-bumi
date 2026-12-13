export interface MagmaCapEntry {
  id: string | null;
  title: string | null;
  updated_at: string | null;
  summary: string | null;
  url: string | null;
}

export interface MagmaCapFeed {
  source: string;
  fetched_at: string;
  stale: boolean;
  disclaimer: string;
  data: {
    updated_at: string | null;
    entries: MagmaCapEntry[];
  };
}

export interface MagmaCapEruption {
  source: string;
  fetched_at: string;
  stale: boolean;
  active: boolean;
  disclaimer: string;
  data: {
    id: string | null;
    sent_at: string | null;
    status: string | null;
    expires_at: string | null;
    headline: string | null;
    description: string | null;
    recommendation: string | null;
    url: string | null;
    parameters: Record<string, string | null>;
  };
}

export interface MagmaEnvelope<T> {
  source: string;
  fetched_at: string;
  stale: boolean;
  archive_kind?: "seismic_daily";
  disclaimer: string;
  data: T;
}

export interface MagmaVolcano {
  ga_code: string;
  smithsonian_id?: number;
  ga_nama_gapi: string;
  ga_kab_gapi?: string;
  ga_prov_gapi: string;
  ga_elev_gapi?: number;
  ga_lat_gapi: number;
  ga_lon_gapi: number;
  ga_status: number;
  has_vona?: boolean;
  url?: string;
  since?: { date?: string; timezone?: string };
}

export interface MagmaStatusLevel {
  level: number;
  status: string;
  jumlah: number;
  daftar_gunungapi: { name: string; date: string }[];
}

export interface MagmaStatusLevels {
  url: string;
  latest: MagmaStatusLevel[];
}

export interface MagmaVarReport {
  gunung_api: {
    code: string;
    nama: string;
    deskripsi?: string;
    status: number;
    elevation?: number;
  };
  laporan_terakhir: {
    noticenumber?: string;
    tanggal?: string;
    dibuat_oleh?: string;
    visual?: { deskripsi?: string; lainnya?: string; foto?: string | null };
    klimatologi?: { deskripsi?: string };
    gempa?: { deskripsi?: string[]; grafik?: string };
    rekomendasi?: string;
  };
  share?: { url?: string; description?: string; photo?: string | null };
}

export interface MagmaVen {
  id: string;
  code_ga?: string;
  nama_gunung_api: string;
  latitude?: number;
  longitude?: number;
  elevation?: number;
  local_datetime?: string;
  time_zone?: string;
  iso_datetime?: string;
  foto?: string | null;
  tingkat_aktivitas?: string;
  rekomendasi?: string;
  deskripsi?: { visual?: string; instrumental?: string } | string;
  pelapor?: string;
  share?: { url?: string; description?: string; photo?: string | null };
}

export interface MagmaVona {
  uuid: string;
  noticenumber?: string;
  issued?: string;
  issued_utc?: string;
  code_id?: string;
  volcano: string;
  cu_code?: string;
  prev_code?: string;
  vas?: string;
  vch_summit?: number;
  vch_asl?: number;
  vch_other?: string;
  description?: string;
  share?: { url?: string; description?: string };
}

export interface MagmaEarthquake {
  id: string;
  judul: string;
  deskripsi?: string;
  rekomendasi?: string;
  local_datetime?: string;
  time_zone?: string;
  magnitude?: number;
  kedalaman?: number;
  latitude?: number;
  longitude?: number;
  lokasi?: string;
  kota_terdekat?: string;
  intensitas?: string | null;
  berpotensi_tsunami?: boolean;
  thumbnail?: string | null;
  share?: { url?: string; description?: string };
}

export interface MagmaPressReleaseItem {
  id: string;
  title: string;
  route: string;
  letter_number?: string;
  date?: string;
  author?: string;
  volcano?: { code?: string; name?: string } | null;
  thumbnail?: string | null;
  detail_url?: string;
}

export interface MagmaPressReleaseDetail {
  id: string;
  title: string;
  route: string;
  letter_number?: string;
  content?: string;
  date?: string;
  author?: string;
  volcano?: { code?: string; name?: string } | null;
  thumbnail?: string | null;
  detail_url?: string;
}

export interface MagmaVisualItem {
  id: string;
  volcano_code: string;
  volcano_name: string;
  station: string;
  sensor: string;
  captured_at?: string;
  urls?: string[];
}

export interface MagmaHelicorderItem {
  id: number;
  volcano_code: string;
  volcano_name: string;
  scnl: string;
  station: string;
  preview?: { url?: string | null; original_file_name?: string | null };
}

export interface MagmaStatistics {
  var?: number;
  ven?: number;
  vona?: number;
}

export interface MagmaMyLocationData {
  provinsi?: string | null;
  kab_kota?: string | null;
  volcano?: {
    namobj?: string;
    remark?: string;
    indga?: number;
  } | null;
  volcano_advisory?: Record<string, unknown> | null;
  ground_movement?: {
    unsur?: string;
    keterangan?: string;
    wilayah?: string;
    zona?: string;
  } | null;
  earthquake?: {
    kelas?: string;
    namobj?: string;
    krbid?: string;
  } | null;
  tsunami?: {
    kelas?: string;
    namobj?: string;
    keterangan?: string;
  } | null;
}

export interface MagmaPage<T> {
  data: T[];
  meta?: { current_page?: number; total?: number; last_page?: number };
  current_page?: number;
  last_page?: number;
  total?: number;
}

export interface VolcanicWind {
  source: string;
  fetched_at: string;
  stale: boolean;
  disclaimer: string;
  data: {
    elevation_m: number | null;
    hourly: { time: string; levels: { altitude_m: number; speed_kmh: number; direction_deg: number; direction: string }[] }[];
  };
}

export interface BmkgFeltEarthquake {
  id: string;
  date: string | null;
  time: string | null;
  datetime: string | null;
  latitude: number;
  longitude: number;
  magnitude: number;
  depth_km: number;
  region: string | null;
  potential: string | null;
  felt_mmi: string | null;
  shakemap: string | null;
  shakemap_url: string | null;
}

export interface BmkgFeltFeed {
  source: string;
  fetched_at: string;
  stale: boolean;
  disclaimer: string;
  data: BmkgFeltEarthquake[];
}

export interface BmkgFeltRegions {
  source: string;
  fetched_at: string;
  stale: boolean;
  event_time: string | null;
  event_id: string;
  felt_original: string | null;
  regions: { name: string; mmi: string; mmi_min: number; mmi_max: number; latitude: number; longitude: number; admin_name: string }[];
  unmatched: string[];
  disclaimer: string;
}

export interface EruptionTrajectory {
  source: string;
  fetched_at: string;
  computed_at: string;
  stale: boolean;
  event_time_utc: string;
  altitude_m_asl: number;
  disclaimer: string;
  method: string;
  trajectory: { type: "Feature"; properties: Record<string, string>; geometry: { type: "LineString"; coordinates: number[][] } };
  samples: { time_utc: string; latitude: number; longitude: number; wind?: { wind_speed_kmh: number; wind_direction_toward_deg: number } }[];
}

export interface UsgsContours {
  source: string;
  fetched_at: string;
  stale: boolean;
  disclaimer: string;
  data: { event_id: string; product_version: string | number | null; product_source: string | null; product_updated_at: string | null; geojson: { type: "FeatureCollection"; features: GeoJSONFeature[] } };
  match?: { event_id: string; time_difference_seconds: number; distance_km: number; magnitude_difference: number };
}

export interface GeoJSONFeature { type: "Feature"; properties: { value: number; [key: string]: unknown }; geometry: { type: "LineString" | "MultiLineString"; coordinates: number[][] | number[][][] } }

export interface UsgsHistoryFeed {
  source: string;
  fetched_at: string;
  stale: boolean;
  disclaimer: string;
  data: {
    year: number;
    radius_km: number;
    limit: number;
    count_returned: number;
    page: number;
    events: {
      id: string;
      time: string | null;
      magnitude: number | null;
      depth_km: number;
      latitude: number;
      longitude: number;
      place: string | null;
      has_shakemap: boolean;
    }[];
  };
}

export interface MagmaSuccessWrapper<T> {
  success?: boolean;
  data: T;
}

import { getApiBase } from "@/lib/apiBase";

const apiBase = getApiBase();

async function getMagmaResource<T>(path: string): Promise<MagmaEnvelope<T>> {
  const response = await fetch(`${apiBase}/api/magma/${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error("Data resmi MAGMA belum tersedia");
  return response.json() as Promise<MagmaEnvelope<T>>;
}

export const getMagmaVolcanoes = () => getMagmaResource<MagmaVolcano[]>("volcanoes");
export const getMagmaStatusLevels = () => getMagmaResource<MagmaStatusLevels>("status-levels");
export const getMagmaReports = () => getMagmaResource<MagmaVarReport[]>("reports");
export const getMagmaVolcanoReportsByCode = (code: string) =>
  getMagmaResource<MagmaPage<MagmaVarReport>>(`volcanoes/${encodeURIComponent(code)}/reports`);
export const getMagmaEruptions = () => getMagmaResource<MagmaPage<MagmaVen>>("eruptions?page=1");
export const getMagmaAviation = () => getMagmaResource<MagmaPage<MagmaVona>>("aviation?page=1");
export const getMagmaEarthquakes = () => getMagmaResource<MagmaPage<MagmaEarthquake>>("earthquakes?page=1");

export function getMagmaVolcanoHistory<T extends MagmaVarReport | MagmaVen>(
  kind: "reports" | "eruptions",
  code: string,
  startDate: string,
  endDate: string,
  page = 1,
) {
  const query = new URLSearchParams({ code, start_date: startDate, end_date: endDate, page: String(page) });
  return getMagmaResource<MagmaPage<T> | T[]>(`${kind}/filter?${query}`);
}

export function getMagmaReportsFilter(params: {
  code: string;
  startDate: string;
  endDate: string;
  page?: number;
}) {
  return getMagmaVolcanoHistory<MagmaVarReport>(
    "reports",
    params.code,
    params.startDate,
    params.endDate,
    params.page ?? 1
  );
}

export function getMagmaEruptionsFilter(params: {
  code: string;
  startDate: string;
  endDate: string;
  page?: number;
}) {
  return getMagmaVolcanoHistory<MagmaVen>(
    "eruptions",
    params.code,
    params.startDate,
    params.endDate,
    params.page ?? 1
  );
}

export function getMagmaEarthquakesFilter(params: {
  startDate: string;
  endDate: string;
  search?: string;
  page?: number;
}) {
  const qs = new URLSearchParams({
    start_date: params.startDate,
    end_date: params.endDate,
    page: String(params.page ?? 1),
  });
  if (params.search?.trim()) qs.set("search", params.search.trim());
  return getMagmaResource<MagmaPage<MagmaEarthquake> | MagmaEarthquake[]>(`earthquakes/filter?${qs}`);
}

export function getMagmaPressReleases(params?: {
  page?: number;
  limit?: number;
  volcode?: string;
  search?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.volcode) qs.set("volcode", params.volcode);
  if (params?.search) qs.set("search", params.search);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return getMagmaResource<MagmaPage<MagmaPressReleaseItem>>(`press-releases${suffix}`);
}

export const getMagmaPressReleaseDetail = (route: string) =>
  getMagmaResource<MagmaSuccessWrapper<MagmaPressReleaseDetail>>(
    `press-releases/${encodeURIComponent(route)}`
  );

export const getMagmaVisuals = () =>
  getMagmaResource<MagmaSuccessWrapper<{ total?: number; data: MagmaVisualItem[] }>>("visuals");

export const getMagmaHelicorders = () =>
  getMagmaResource<MagmaSuccessWrapper<{ total?: number; data: MagmaHelicorderItem[] }>>("helicorders");

export const getMagmaStatistics = (period = 7) =>
  getMagmaResource<MagmaStatistics>(`statistics?period=${encodeURIComponent(String(period))}`);

export const getMagmaMyLocation = (lat: number, lng: number) =>
  getMagmaResource<MagmaMyLocationData>(
    `my-location?lat=${encodeURIComponent(lat.toFixed(5))}&lng=${encodeURIComponent(lng.toFixed(5))}`
  );

export async function getMagmaCapFeed(): Promise<MagmaCapFeed> {
  const response = await fetch(`${apiBase}/api/magma/cap-feed`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Feed MAGMA belum tersedia");
  return response.json() as Promise<MagmaCapFeed>;
}

export async function getMagmaCapEruption(identifier: string): Promise<MagmaCapEruption> {
  const response = await fetch(`${apiBase}/api/magma/cap-eruptions/${encodeURIComponent(identifier)}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Laporan erupsi MAGMA belum tersedia");
  return response.json() as Promise<MagmaCapEruption>;
}

export async function getVolcanicWind(lat: number, lng: number): Promise<VolcanicWind> {
  const query = new URLSearchParams({ lat: String(lat), lng: String(lng) });
  const response = await fetch(`${apiBase}/api/weather/volcanic-wind?${query}`, { cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = typeof body?.detail === "string" ? body.detail : `Backend merespons HTTP ${response.status}`;
    throw new Error(detail);
  }
  return response.json() as Promise<VolcanicWind>;
}

export async function getBmkgFeltEarthquakes(): Promise<BmkgFeltFeed> {
  const response = await fetch(`${apiBase}/api/bmkg/earthquakes/felt`, { cache: "no-store" });
  if (!response.ok) throw new Error("Data gempa dirasakan BMKG belum tersedia");
  return response.json() as Promise<BmkgFeltFeed>;
}

export async function getBmkgFeltRegions(eventId: string): Promise<BmkgFeltRegions> {
  const response = await fetch(`${apiBase}/api/impact/bmkg-felt-regions?${new URLSearchParams({ event_id: eventId })}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Wilayah MMI BMKG belum tersedia (HTTP ${response.status})`);
  return response.json() as Promise<BmkgFeltRegions>;
}

export async function getEruptionTrajectory(event: { latitude: number; longitude: number; elevationM: number; plumeHeightM: number; time: string }): Promise<EruptionTrajectory> {
  const params = new URLSearchParams({ lat: String(event.latitude), lon: String(event.longitude), elevation_m: String(event.elevationM), plume_height_m: String(event.plumeHeightM), event_time: event.time });
  const response = await fetch(`${apiBase}/api/weather/eruption-trajectory?${params}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Angin historis untuk erupsi ini belum tersedia (HTTP ${response.status})`);
  return response.json() as Promise<EruptionTrajectory>;
}

export async function getUsgsContours(eventId: string): Promise<UsgsContours> {
  const response = await fetch(`${apiBase}/api/impact/usgs-contours/${encodeURIComponent(eventId)}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Kontur ShakeMap tidak tersedia (HTTP ${response.status})`);
  return response.json() as Promise<UsgsContours>;
}

export async function getMatchedUsgsContours(event: { latitude: number; longitude: number; magnitude: number; time: string }): Promise<UsgsContours> {
  const params = new URLSearchParams({ lat: String(event.latitude), lon: String(event.longitude), magnitude: String(event.magnitude), event_time: event.time });
  const response = await fetch(`${apiBase}/api/impact/matched-usgs-contours?${params}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Tidak ada kontur USGS yang cocok (HTTP ${response.status})`);
  return response.json() as Promise<UsgsContours>;
}

export async function getBmkgLatestEarthquake(): Promise<BmkgFeltFeed> {
  const response = await fetch(`${apiBase}/api/bmkg/earthquakes/latest`, { cache: "no-store" });
  if (!response.ok) throw new Error("Data gempa terbaru BMKG belum tersedia");
  return response.json() as Promise<BmkgFeltFeed>;
}

export async function getBmkgRecentEarthquakes(): Promise<BmkgFeltFeed> {
  const response = await fetch(`${apiBase}/api/bmkg/earthquakes/recent`, { cache: "no-store" });
  if (!response.ok) throw new Error("Data gempa terkini BMKG belum tersedia");
  return response.json() as Promise<BmkgFeltFeed>;
}

export async function getUsgsNearbyHistory(lat: number, lon: number, year: number, shakemapOnly = false, page = 1): Promise<UsgsHistoryFeed> {
  const query = new URLSearchParams({ lat: String(lat), lon: String(lon), year: String(year), radius_km: "100", shakemap_only: String(shakemapOnly), page: String(page) });
  const response = await fetch(`${apiBase}/api/usgs/earthquakes/history?${query}`, { cache: "no-store" });
  if (!response.ok) throw new Error("Katalog historis USGS belum tersedia");
  return response.json() as Promise<UsgsHistoryFeed>;
}
