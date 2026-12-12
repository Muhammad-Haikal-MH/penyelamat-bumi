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
}

export interface MagmaSuccessWrapper<T> {
  success?: boolean;
  data: T;
}

const apiBase = process.env.NEXT_PUBLIC_SUARABUMI_API_BASE_URL ?? "http://localhost:8000";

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
