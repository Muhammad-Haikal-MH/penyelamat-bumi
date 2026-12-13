/**
 * Builds the "next 7 days" tiles for a volcano from the backend outlook. Pure functions, no React.
 * It only restates model numbers and recorded facts in plain words; it never alters the official level.
 */

import { formatCount, probabilityWord, seismicTrend } from "./forecastExplain.ts";

export type TileIcon = "activity" | "flame" | "cloud" | "mountain" | "wind" | "wave" | "rain";
export type TileKind = "forecast" | "habit" | "observed" | "rule" | "unavailable";

export interface OutlookRowLike { days: number; probability: number | null; usable: boolean }
export interface OutlookTargetLike {
  covered: boolean;
  horizons?: OutlookRowLike[];
  historical_rate_per_day?: number;
  observed_30d?: number;
  observed_days_30?: number;
  rate_200d?: number;
}
export interface OutlookLike {
  targets: Partial<Record<EventKey, OutlookTargetLike>>;
  seismic7?: {
    usable: boolean;
    reason?: string;
    expected_per_day?: number;
    last7_per_day?: number;
    evaluation?: { volcanoes: number; volcanoes_won: number };
  };
  lahar: { material_available: boolean; eruptive_days_30: number; avalanche_days_30: number };
}

export type EventKey = "erupsi" | "awan_panas" | "guguran" | "hembusan" | "tremor" | "banjir";

export interface WeeklyTile {
  key: string;
  icon: TileIcon;
  title: string;
  what: string;
  kind: TileKind;
  word: string;
  level: 0 | 1 | 2 | 3 | 4 | 5;
  detail: string;
  probability?: number;
}

const EVENT_TILES: { key: EventKey; icon: TileIcon; title: string; what: string }[] = [
  { key: "erupsi", icon: "flame", title: "Erupsi (letusan)", what: "Gunung menyemburkan abu, gas, atau material." },
  { key: "awan_panas", icon: "cloud", title: "Awan panas", what: "Luncuran abu dan gas sangat panas menuruni lereng." },
  { key: "guguran", icon: "mountain", title: "Guguran", what: "Batu atau lava pijar longsor dari puncak atau lereng." },
  { key: "hembusan", icon: "wind", title: "Hembusan gas", what: "Semburan gas atau asap dari kawah." },
  { key: "tremor", icon: "wave", title: "Tremor", what: "Getaran menerus dari dalam gunung." },
  { key: "banjir", icon: "rain", title: "Lahar", what: "Aliran lumpur dan batu dari lereng saat hujan deras; alat mencatatnya sebagai getaran banjir." },
];

const clampLevel = (n: number): WeeklyTile["level"] => Math.max(0, Math.min(5, Math.round(n))) as WeeklyTile["level"];

function levelFromShare(share: number): WeeklyTile["level"] {
  if (share <= 0) return 0;
  if (share < 0.1) return 1;
  if (share < 0.3) return 2;
  if (share < 0.6) return 3;
  if (share < 0.85) return 4;
  return 5;
}

export function seismicTile(outlook: OutlookLike): WeeklyTile {
  const base = { key: "gempa", icon: "activity" as const, title: "Gempa vulkanik", what: "Getaran kecil dari dalam gunung api." };
  const week = outlook.seismic7;
  if (!week?.usable || week.expected_per_day === undefined || week.last7_per_day === undefined) {
    return { ...base, kind: "unavailable", word: "Belum bisa diperkirakan", level: 0,
      detail: week?.reason ?? "Catatan harian belum cukup untuk memperkirakan satu minggu ke depan." };
  }
  const trend = seismicTrend(week.expected_per_day, week.last7_per_day);
  const words = { "sangat-sepi": "Sangat sepi", "lebih-ramai": "Lebih ramai", sama: "Seperti biasa", "lebih-tenang": "Lebih tenang" } as const;
  const level = trend === "sangat-sepi" ? 1 : trend === "lebih-tenang" ? 2 : trend === "sama" ? 3 : week.expected_per_day / Math.max(week.last7_per_day, 0.5) >= 2 ? 5 : 4;
  const per = week.expected_per_day < 0.5 ? "hampir tidak ada gempa per hari" : `sekitar ${formatCount(week.expected_per_day)} gempa per hari`;
  return { ...base, kind: "forecast", word: words[trend], level: level as WeeklyTile["level"],
    detail: `Diperkirakan ${per} minggu ini (7 hari terakhir: ${formatCount(week.last7_per_day)}).` };
}

function eventTile(spec: (typeof EVENT_TILES)[number], target: OutlookTargetLike | undefined): WeeklyTile | null {
  const row = target?.horizons?.find((h) => h.days === 7);
  const p = row && row.usable && row.probability !== null ? row.probability : null;
  const observed = target?.observed_30d ?? 0;
  const observedDays = target?.observed_days_30 || 30;
  const recentShare = observed / observedDays;
  const longRate = target?.historical_rate_per_day ?? target?.rate_200d ?? 0;
  const noun = spec.title.split(" (")[0].toLowerCase();
  const base = { key: spec.key, icon: spec.icon, title: spec.title, what: spec.what };
  if (p !== null) {
    if (longRate >= 0.8) {
      const often = longRate >= 0.97 ? "hampir setiap hari" : `di sekitar ${Math.round(longRate * 100)}% hari`;
      return { ...base, kind: "habit", word: "Biasa terjadi", level: 5, probability: p,
        detail: `Tercatat ${often} di gunung ini, jadi ini kondisi biasa baginya, bukan tanda baru.` };
    }
    if (recentShare >= 0.85 && p >= 0.9) {
      if (longRate >= 0.5) {
        return { ...base, kind: "habit", word: "Sering terjadi", level: 4, probability: p,
          detail: `Tercatat di ${observed} dari ${observedDays} hari terakhir (biasanya sekitar ${Math.round(longRate * 100)}% hari) dan diperkirakan berlanjut.` };
      }
      return { ...base, kind: "habit", word: "Sedang sering terjadi", level: 5, probability: p,
        detail: `Tercatat di ${observed} dari ${observedDays} hari terakhir dan diperkirakan berlanjut. Biasanya ${noun} tidak sesering ini, jadi pantau info resmi.` };
    }
    const word = probabilityWord(p);
    const tail = observed > 0 ? ` Dalam 30 hari terakhir tercatat ${observed} hari.` : "";
    return { ...base, kind: "forecast", word: word.label, level: clampLevel(Math.max(1, Math.ceil(p * 5))), probability: p,
      detail: `${word.outOfTen[0].toUpperCase()}${word.outOfTen.slice(1)} kemungkinan dalam 7 hari ke depan.${tail}` };
  }
  if (observed > 0) {
    return { ...base, kind: "observed", word: "Sedang tercatat", level: levelFromShare(recentShare),
      detail: `Tercatat di ${observed} dari ${observedDays} hari terakhir. Peluang 7 hari ke depan belum bisa dihitung secara andal.` };
  }
  return null;
}

export function buildWeeklyTiles(outlook: OutlookLike): { tiles: WeeklyTile[]; unrecorded: string[] } {
  const tiles: WeeklyTile[] = [seismicTile(outlook)];
  const unrecorded: string[] = [];
  for (const spec of EVENT_TILES) {
    const tile = eventTile(spec, outlook.targets[spec.key]);
    if (tile) {
      tiles.push(tile);
    } else if (spec.key === "banjir") {
      const material = outlook.lahar.material_available;
      tiles.push({ key: spec.key, icon: spec.icon, title: spec.title, what: spec.what, kind: "rule",
        word: material ? "Waspada saat hujan deras" : "Hanya bila ada hujan deras", level: material ? 2 : 1,
        detail: material
          ? `Ada erupsi atau guguran dalam 30 hari terakhir, jadi material lepas bisa terbawa saat hujan deras. Ini peringatan umum, bukan perkiraan waktu.`
          : "Tidak ada kejadian baru 30 hari terakhir. Lahar tetap perlu diwaspadai bila ada endapan lama dan hujan deras." });
    } else {
      unrecorded.push(spec.title.split(" (")[0].toLowerCase());
    }
  }
  return { tiles, unrecorded };
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} dan ${items[items.length - 1]}`;
}

/** One to three short sentences answering "what is likely this week". */
export function weeklyHeadline(tiles: WeeklyTile[]): string {
  const parts: string[] = [];
  const seismic = tiles.find((t) => t.key === "gempa");
  if (seismic?.kind === "forecast") {
    parts.push(
      seismic.word === "Lebih ramai" ? "gempa dari dalam gunung diperkirakan lebih sering dari biasanya"
        : seismic.word === "Lebih tenang" ? "gempa dari dalam gunung diperkirakan lebih jarang dari biasanya"
        : seismic.word === "Sangat sepi" ? "gempa dari dalam gunung diperkirakan sangat sedikit"
        : "gempa dari dalam gunung diperkirakan seperti biasanya");
  }
  const events = tiles.filter((t) => t.key !== "gempa");
  const names = (list: WeeklyTile[]) => list.map((t) => t.title.split(" (")[0].toLowerCase());
  const usual = events.filter((t) => t.kind === "habit" && t.word === "Biasa terjadi");
  const rightNow = events.filter((t) => t.kind === "habit" && t.word !== "Biasa terjadi");
  if (usual.length) parts.push(`${joinList(names(usual))} memang biasa terjadi hampir tiap hari di gunung ini`);
  if (rightNow.length) parts.push(`${joinList(names(rightNow))} sedang sering tercatat`);
  const notable = events.filter((t) => t.kind === "forecast" && (t.probability ?? 0) >= 0.35)
    .map((t) => `peluang ${t.title.split(" (")[0].toLowerCase()} ${t.word.toLowerCase()}`);
  if (notable.length) parts.push(joinList(notable.slice(0, 2)));
  if (!parts.length) return "Tidak ada lonjakan kejadian yang diperkirakan model minggu ini. Tetap ikuti level dan arahan resmi PVMBG.";
  const text = parts.slice(0, 3).join("; ");
  return `Minggu ini: ${text}.`;
}
