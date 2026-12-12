export type ExitStatus = "route" | "outside_zone" | "location_unreachable" | "no_route" | "data_unavailable";
export interface ExitZone { id: string; label: string; source: string; official_information_at: string; graph_updated_at: string; }
export interface ExitResult {
  status: ExitStatus;
  geometry: { type: "LineString"; coordinates: [number, number][] } | null;
  instructions: { text: string; distance_m: number }[];
  distance_m?: number | null;
  duration_s?: number | null;
  exit_point?: [number, number] | null;
  source: string;
  official_information_at: string | null;
  graph_updated_at: string | null;
  stale: boolean;
  disclaimer: string;
}
const base = process.env.NEXT_PUBLIC_SUARABUMI_API_BASE_URL ?? "http://localhost:8000";
export async function getExitZones(): Promise<ExitZone[]> {
  const response = await fetch(`${base}/api/routing/zones`, { cache: "no-store" });
  if (!response.ok) throw new Error("Daftar zona belum tersedia");
  return (await response.json()).zones;
}
export async function requestExitRoute(lat: number, lng: number, zone_id: string): Promise<ExitResult> {
  const response = await fetch(`${base}/api/routing/exit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lat, lng, zone_id }) });
  if (!response.ok) throw new Error("Permintaan jalur belum berhasil");
  return response.json();
}
