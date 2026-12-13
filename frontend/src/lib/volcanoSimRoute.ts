import type { MagmaVolcano } from "@/services/magma";
import type { VolcanoSchematicRoute } from "@/services/simulations";

export function buildVolcanoSimulationRoute(volcano: MagmaVolcano): VolcanoSchematicRoute | null {
  const { ga_lon_gapi: lng, ga_lat_gapi: lat } = volcano;
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) >= 90) return null;

  const point = (east: number, north: number): [number, number] => [
    ((lng + east / (111.32 * Math.cos(lat * Math.PI / 180)) + 540) % 360) - 180,
    lat + north / 110.574,
  ];
  const start = point(-5, -4);
  const end = point(5, 4);

  return {
    kind: "volcano-schematic",
    simulation: true,
    label: `Skema latihan Gunung ${volcano.ga_nama_gapi}. Garis tidak mengikuti jaringan jalan atau batas KRB. Ini bukan jalur evakuasi; ikuti arahan PVMBG dan BPBD.`,
    scenario: { area_id: `volcano-${volcano.ga_code.toLowerCase()}` },
    routes: {
      shortest: { geometry: { type: "LineString", coordinates: [start, [lng, lat], end] } },
      risk_aware: { geometry: { type: "LineString", coordinates: [start, point(-5, 4), end] } },
    },
  };
}
