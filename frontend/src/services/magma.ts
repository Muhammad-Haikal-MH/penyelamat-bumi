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
  ga_nama_gapi: string;
  ga_prov_gapi: string;
  ga_lat_gapi: number;
  ga_lon_gapi: number;
  ga_status: number;
  since?: { date?: string };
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
  gunung_api: { code: string; nama: string; status: number };
  laporan_terakhir: {
    tanggal?: string;
    visual?: { deskripsi?: string };
    gempa?: { deskripsi?: string[] };
    rekomendasi?: string;
  };
}

export interface MagmaVen {
  id: string;
  nama_gunung_api: string;
  iso_datetime?: string;
  tingkat_aktivitas?: string;
  rekomendasi?: string;
}

export interface MagmaVona {
  uuid: string;
  volcano: string;
  issued_utc?: string;
  cu_code?: string;
  vch_summit?: number;
  vch_asl?: number;
}

export interface MagmaEarthquake {
  id: string;
  judul: string;
  local_datetime?: string;
  magnitude?: number;
  kedalaman?: number;
  latitude?: number;
  longitude?: number;
  berpotensi_tsunami?: boolean;
}

export interface MagmaPage<T> {
  data: T[];
  meta?: { current_page?: number; total?: number };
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
export const getMagmaEruptions = () => getMagmaResource<MagmaPage<MagmaVen>>("eruptions?page=1");
export const getMagmaAviation = () => getMagmaResource<MagmaPage<MagmaVona>>("aviation?page=1");
export const getMagmaEarthquakes = () => getMagmaResource<MagmaPage<MagmaEarthquake>>("earthquakes?page=1");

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
