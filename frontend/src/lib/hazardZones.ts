/**
 * Builds map zones (red = strongest, yellow = affected) from numbers that the official
 * sources already publish. Nothing here estimates a new hazard area:
 *  - volcano: radii and sector distances written in the PVMBG recommendation text;
 *  - earthquake: closed ShakeMap MMI contours.
 */

export type ZoneLevel = "red" | "yellow";

export interface ZoneFeature {
  type: "Feature";
  properties: { zone: ZoneLevel; label: string };
  geometry: { type: "Polygon"; coordinates: number[][][] };
}

export interface ZoneCollection {
  type: "FeatureCollection";
  features: ZoneFeature[];
}

export interface VolcanoZones {
  collection: ZoneCollection;
  summary: string[];
}

const EARTH_KM_PER_DEG = 111.32;
const DIRECTIONS: Array<[RegExp, number, string]> = [
  [/timur\s*laut/i, 45, "timur laut"],
  [/tenggara/i, 135, "tenggara"],
  [/barat\s*daya/i, 225, "barat daya"],
  [/barat\s*laut/i, 315, "barat laut"],
  [/utara/i, 0, "utara"],
  [/timur/i, 90, "timur"],
  [/selatan/i, 180, "selatan"],
  [/barat/i, 270, "barat"],
];

function destination(lon: number, lat: number, bearingDeg: number, km: number): [number, number] {
  const rad = (bearingDeg * Math.PI) / 180;
  return [
    lon + (Math.sin(rad) * km) / (EARTH_KM_PER_DEG * Math.cos((lat * Math.PI) / 180)),
    lat + (Math.cos(rad) * km) / EARTH_KM_PER_DEG,
  ];
}

export function circleRing(lon: number, lat: number, km: number, steps = 64): number[][] {
  const ring = Array.from({ length: steps }, (_, i) => destination(lon, lat, (360 * i) / steps, km));
  return [...ring, ring[0]];
}

export function wedgeRing(lon: number, lat: number, bearing: number, km: number, halfAngle = 25, steps = 12): number[][] {
  const arc = Array.from({ length: steps + 1 }, (_, i) => destination(lon, lat, bearing - halfAngle + (2 * halfAngle * i) / steps, km));
  return [[lon, lat], ...arc, [lon, lat]];
}

const toKm = (raw: string) => Number.parseFloat(raw.replace(",", "."));

export function volcanoZonesFromRecommendation(text: string, lon: number, lat: number): VolcanoZones | null {
  const clean = text.replace(/\s+/g, " ");
  const radii = [...clean.matchAll(/radius\s+(\d+(?:[.,]\d+)?)\s*km/gi)].map((m) => toKm(m[1])).filter((v) => v > 0 && v < 100);
  const coreKm = radii.length ? Math.max(...radii) : 0;
  const features: ZoneFeature[] = [];
  const summary: string[] = [];

  if (coreKm > 0) {
    features.push({ type: "Feature", properties: { zone: "red", label: `Radius ${coreKm} km` }, geometry: { type: "Polygon", coordinates: [circleRing(lon, lat, coreKm)] } });
    summary.push(`Merah: radius ${coreKm} km dari kawah sesuai rekomendasi resmi.`);
  }

  const seen = new Set<string>();
  for (const sentence of clean.split(/(?<=[.;])\s+|\s(?=\d\.\s)/)) {
    const distance = /(?:sejauh|berjarak|hingga(?: jarak)?|sepanjang[^.]{0,60}?(?:sejauh)?)\s+(\d+(?:[.,]\d+)?)\s*km/i.exec(sentence);
    if (!distance) continue;
    const km = toKm(distance[1]);
    if (!(km > coreKm && km < 100)) continue;
    const direction = DIRECTIONS.find(([pattern]) => pattern.test(sentence));
    if (!direction) continue;
    const key = `${direction[2]}-${km}`;
    if (seen.has(key)) continue;
    seen.add(key);
    features.push({ type: "Feature", properties: { zone: "yellow", label: `Sektor ${direction[2]} ${km} km` }, geometry: { type: "Polygon", coordinates: [wedgeRing(lon, lat, direction[1], km)] } });
    summary.push(`Kuning: sektor ${direction[2]} hingga ${km} km sesuai rekomendasi resmi.`);
  }

  return features.length ? { collection: { type: "FeatureCollection", features }, summary } : null;
}

interface ContourFeature {
  properties?: { value?: number };
  geometry: { type: string; coordinates: unknown };
}

/** Closed MMI rings become filled zones: MMI >= 7 red, MMI 5 to < 7 yellow. Open contour lines are skipped. */
export function quakeZonesFromContours(features: ContourFeature[]): ZoneCollection {
  const out: ZoneFeature[] = [];
  for (const feature of features) {
    const value = feature.properties?.value;
    if (typeof value !== "number" || value < 5) continue;
    const lines = feature.geometry.type === "LineString" ? [feature.geometry.coordinates as number[][]] : feature.geometry.type === "MultiLineString" ? (feature.geometry.coordinates as number[][][]) : [];
    for (const line of lines) {
      const first = line[0];
      const last = line[line.length - 1];
      if (line.length < 4 || first[0] !== last[0] || first[1] !== last[1]) continue;
      out.push({ type: "Feature", properties: { zone: value >= 7 ? "red" : "yellow", label: `MMI ${value}` }, geometry: { type: "Polygon", coordinates: [line] } });
    }
  }
  out.sort((a, b) => (a.properties.zone === b.properties.zone ? 0 : a.properties.zone === "yellow" ? -1 : 1));
  return { type: "FeatureCollection", features: out };
}

export function zoneBounds(collection: ZoneCollection): [[number, number], [number, number]] | null {
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  for (const feature of collection.features) {
    for (const [lon, lat] of feature.geometry.coordinates[0]) {
      minLon = Math.min(minLon, lon); maxLon = Math.max(maxLon, lon);
      minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
    }
  }
  return Number.isFinite(minLon) ? [[minLon, minLat], [maxLon, maxLat]] : null;
}

/**
 * Builds concentric yellow (outer) and red (inner) hazard zones for all volcanoes
 * with activity status above Normal (ga_status >= 2).
 */
export function allVolcanoHazardZones(
  volcanoes: Array<{ ga_nama_gapi: string; ga_status: number; ga_lon_gapi: number; ga_lat_gapi: number }>,
): ZoneCollection {
  const yellowFeatures: ZoneFeature[] = [];
  const redFeatures: ZoneFeature[] = [];
  for (const v of volcanoes) {
    if (v.ga_status < 2 || !Number.isFinite(v.ga_lon_gapi) || !Number.isFinite(v.ga_lat_gapi)) continue;
    const redKm = v.ga_status >= 4 ? 5.0 : v.ga_status === 3 ? 4.0 : 2.5;
    const yellowKm = v.ga_status >= 4 ? 8.0 : v.ga_status === 3 ? 6.5 : 5.0;
    yellowFeatures.push({
      type: "Feature",
      properties: { zone: "yellow", label: `${v.ga_nama_gapi} · Yellow Zone (${yellowKm} km)` },
      geometry: { type: "Polygon", coordinates: [circleRing(v.ga_lon_gapi, v.ga_lat_gapi, yellowKm, 40)] },
    });
    redFeatures.push({
      type: "Feature",
      properties: { zone: "red", label: `${v.ga_nama_gapi} · Red Zone (${redKm} km)` },
      geometry: { type: "Polygon", coordinates: [circleRing(v.ga_lon_gapi, v.ga_lat_gapi, redKm, 40)] },
    });
  }
  return { type: "FeatureCollection", features: [...yellowFeatures, ...redFeatures] };
}
