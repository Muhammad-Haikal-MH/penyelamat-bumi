import type { MagmaEarthquake, MagmaVarReport, MagmaVolcano } from "../services/magma.ts";

export type PresenterMood = "calm" | "attentive" | "serious" | "concerned";
export type WeatherKind = "clear" | "cloudy" | "fog" | "rain";

export interface SeismicKind {
  label: string;
  count: number;
}

export interface VolcanoScene {
  kind: "volcano";
  mood: PresenterMood;
  title: string;
  place: string;
  level: 1 | 2 | 3 | 4;
  levelLabel: string;
  color: string;
  plume: { minM: number; maxM: number } | null;
  plumeNotSeen: boolean;
  weather: WeatherKind | null;
  windToward: { label: string; bearing: number } | null;
  seismic: { total: number; kinds: SeismicKind[] } | null;
  reportDate: string | null;
}

export interface EarthquakeScene {
  kind: "earthquake";
  mood: PresenterMood;
  title: string;
  place: string;
  magnitude: number | null;
  depthKm: number | null;
  tsunami: boolean | null;
  when: string | null;
}

export interface RouteScene {
  kind: "route";
  mood: PresenterMood;
  title: string;
  from: string;
  to: string;
  distanceKm: number | null;
  minutes: number | null;
}

export interface InfoScene {
  kind: "info";
  mood: PresenterMood;
  title: string;
  place: string;
}

export type NewsScene = VolcanoScene | EarthquakeScene | RouteScene | InfoScene;

const LEVEL_NAMES = ["", "NORMAL", "WASPADA", "SIAGA", "AWAS"];
const LEVEL_COLORS = ["", "#16a34a", "#facc15", "#f97316", "#dc2626"];

const COMPASS: [RegExp, string, number][] = [
  [/barat\s*laut/i, "barat laut", 315],
  [/barat\s*daya/i, "barat daya", 225],
  [/timur\s*laut/i, "timur laut", 45],
  [/tenggara/i, "tenggara", 135],
  [/utara/i, "utara", 0],
  [/selatan/i, "selatan", 180],
  [/timur/i, "timur", 90],
  [/barat/i, "barat", 270],
];

function clean(value?: string | null): string {
  return (value ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

function toNumber(value: string): number {
  return Number(value.replace(",", "."));
}

export function parsePlume(visual: string): { plume: { minM: number; maxM: number } | null; notSeen: boolean } {
  const text = clean(visual);
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => /asap|kolom|abu|letusan|erupsi/i.test(s));
  let notSeen = false;
  for (const sentence of sentences) {
    if (/tidak\s+(?:teramati|terlihat|tampak)/i.test(sentence)) {
      notSeen = true;
      continue;
    }
    const match = sentence.match(
      /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|hingga|sampai|s\.d\.?)\s*(\d+(?:[.,]\d+)?))?\s*(meter|m|km)\b(?!\s*(?:di\s+atas\s+permukaan|dpl|mdpl))/i
    );
    if (!match) continue;
    const factor = match[3].toLowerCase() === "km" ? 1000 : 1;
    const low = toNumber(match[1]) * factor;
    const high = match[2] ? toNumber(match[2]) * factor : low;
    if (Number.isFinite(low) && Number.isFinite(high) && high > 0 && high <= 30000) {
      return { plume: { minM: Math.min(low, high), maxM: Math.max(low, high) }, notSeen: false };
    }
  }
  return { plume: null, notSeen };
}

export function parseWeather(climate: string, visual: string): WeatherKind | null {
  const text = `${clean(climate)} ${clean(visual)}`.toLowerCase();
  if (/hujan/.test(text)) return "rain";
  if (/kabut/.test(text)) return "fog";
  if (/mendung|berawan/.test(text)) return "cloudy";
  if (/cerah/.test(text)) return "clear";
  return null;
}

export function parseWindToward(climate: string): { label: string; bearing: number } | null {
  const match = clean(climate).match(/angin[^.]*?(?:ke\s+arah|menuju)\s+([^.;]+)/i);
  if (!match) return null;
  const first = match[1].split(/,|\bdan\b|\bhingga\b|\bsampai\b/i)[0];
  for (const [pattern, label, bearing] of COMPASS) {
    if (pattern.test(first)) return { label, bearing };
  }
  return null;
}

export function parseSeismic(lines?: string[] | null): { total: number; kinds: SeismicKind[] } | null {
  if (!Array.isArray(lines)) return null;
  const kinds = new Map<string, number>();
  let total = 0;
  for (const raw of lines) {
    const match = clean(raw).match(/^(\d+)\s*kali\s+gempa\s+(.+?)(?:\s+dengan|\s+dgn|[,.(]|$)/i);
    if (!match) continue;
    const label = match[2].trim();
    if (/tektonik|banjir/i.test(label)) continue;
    const count = Number(match[1]);
    kinds.set(label, (kinds.get(label) ?? 0) + count);
    total += count;
  }
  if (total === 0) return lines.length ? { total: 0, kinds: [] } : null;
  return {
    total,
    kinds: [...kinds.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([label, count]) => ({ label, count })),
  };
}

export function moodForVolcano(level: number, plume: boolean): PresenterMood {
  if (level >= 4) return "concerned";
  if (level === 3) return plume ? "concerned" : "serious";
  if (level === 2) return plume ? "serious" : "attentive";
  return "calm";
}

export function moodForQuake(magnitude: number | null, tsunami: boolean | null): PresenterMood {
  if (tsunami) return "concerned";
  if (magnitude === null) return "attentive";
  if (magnitude >= 6) return "concerned";
  if (magnitude >= 5) return "serious";
  if (magnitude >= 4) return "attentive";
  return "calm";
}

export function buildVolcanoScene(volcano: MagmaVolcano, report?: MagmaVarReport | null): VolcanoScene {
  const level = ([1, 2, 3, 4].includes(volcano.ga_status) ? volcano.ga_status : 1) as 1 | 2 | 3 | 4;
  const last = report?.laporan_terakhir;
  const visual = clean(last?.visual?.deskripsi);
  const climate = clean(last?.klimatologi?.deskripsi);
  const { plume, notSeen } = parsePlume(visual);
  return {
    kind: "volcano",
    mood: moodForVolcano(level, plume !== null),
    title: `G. ${volcano.ga_nama_gapi}`,
    place: volcano.ga_prov_gapi,
    level,
    levelLabel: LEVEL_NAMES[level],
    color: LEVEL_COLORS[level],
    plume,
    plumeNotSeen: notSeen,
    weather: parseWeather(climate, visual),
    windToward: parseWindToward(climate),
    seismic: parseSeismic(last?.gempa?.deskripsi),
    reportDate: last?.tanggal ?? null,
  };
}

export function buildQuakeScene(input: {
  title: string;
  place?: string | null;
  magnitude?: number | null;
  depthKm?: number | null;
  tsunami?: boolean | null;
  when?: string | null;
}): EarthquakeScene {
  const magnitude = Number.isFinite(input.magnitude as number) ? (input.magnitude as number) : null;
  const depthKm = Number.isFinite(input.depthKm as number) ? (input.depthKm as number) : null;
  const tsunami = typeof input.tsunami === "boolean" ? input.tsunami : null;
  return {
    kind: "earthquake",
    mood: moodForQuake(magnitude, tsunami),
    title: input.title,
    place: input.place ?? "",
    magnitude,
    depthKm,
    tsunami,
    when: input.when ?? null,
  };
}

export function buildOfficialQuakeScene(quake: MagmaEarthquake): EarthquakeScene {
  return buildQuakeScene({
    title: quake.judul,
    place: quake.kota_terdekat ?? quake.lokasi ?? null,
    magnitude: quake.magnitude ?? null,
    depthKm: quake.kedalaman ?? null,
    tsunami: quake.berpotensi_tsunami ?? null,
    when: quake.local_datetime ?? null,
  });
}

export function sentenceCuesGraphic(sentence: string): boolean {
  return /\b(peta|grafik|layar|lokasi|level|magnitudo|kedalaman|tinggi|setinggi|radius|kilometer|meter|arah|angin|status)\b|\d/i.test(sentence);
}
