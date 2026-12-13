import type {
  MagmaEarthquake,
  MagmaMyLocationData,
  MagmaVarReport,
  MagmaVolcano,
} from "../services/magma.ts";

export type VolcanoSimCapability = "eruption" | "quake" | "both" | "none";

const LEVEL_NAMES: Record<number, string> = {
  1: "Normal",
  2: "Waspada",
  3: "Siaga",
  4: "Awas",
};

const CODE_TO_DEMO_VOLCANO: Record<string, string> = {
  KRA: "anak-krakatau",
  MER: "merapi",
  LWK: "lewotobi",
  LEW: "lewotobi",
  SMR: "semeru",
  MAR: "marapi",
  TKP: "tangkuban-parahu",
};

const CODE_TO_DEMO_QUAKE: Record<string, string> = {
  KRA: "eq-vulkanik-krakatau",
  MER: "eq-vulkanik-merapi",
};

const HTML_ENTITY_MAP: Record<string, string> = {
  "&nbsp;": " ",
  "&emsp;": " ",
  "&ensp;": " ",
  "&ndash;": "–",
  "&mdash;": "—",
  "&deg;": "°",
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&rsquo;": "’",
  "&lsquo;": "‘",
  "&rdquo;": "”",
  "&ldquo;": "“",
};

/**
 * Mengubah markup HTML dari deskripsi/siaran pers MAGMA menjadi teks bersih yang aman.
 */
export function stripHtmlToText(html?: string | null): string {
  if (!html) return "";
  let text = html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  for (const [entity, char] of Object.entries(HTML_ENTITY_MAP)) {
    text = text.replaceAll(entity, char);
  }
  text = text.replace(/&#(\d+);/g, (_m, code: string) => {
    const num = Number(code);
    return Number.isFinite(num) ? String.fromCharCode(num) : "";
  });

  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
}

export function formatWibDateTime(value?: string | null): string {
  if (!value || Number.isNaN(Date.parse(value))) return "Waktu tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

export type WibPeriodKey = "00:00-06:00" | "06:00-12:00" | "12:00-18:00" | "18:00-24:00" | "unknown";

export const WIB_PERIOD_OPTIONS: { key: Exclude<WibPeriodKey, "unknown">; label: string }[] = [
  { key: "00:00-06:00", label: "00:00–06:00 WIB" },
  { key: "06:00-12:00", label: "06:00–12:00 WIB" },
  { key: "12:00-18:00", label: "12:00–18:00 WIB" },
  { key: "18:00-24:00", label: "18:00–24:00 WIB" },
];

export function extractReportDateAndWibPeriod(value?: string | null): {
  dateKey: string;
  dateLabel: string;
  periodKey: WibPeriodKey;
  periodLabel: string;
  timeLabel: string;
} {
  const trimmed = value?.trim();
  if (!trimmed) {
    return {
      dateKey: "unknown",
      dateLabel: "Tanggal tidak tersedia",
      periodKey: "unknown",
      periodLabel: "Waktu tidak tersedia",
      timeLabel: "Waktu tidak tersedia",
    };
  }

  // Handle date-only strings like "2026-12-11" cleanly in WIB without UTC shift
  const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const [y, m, d] = dateOnlyMatch[1].split("-").map(Number);
    const utcNoon = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
    return {
      dateKey: dateOnlyMatch[1],
      dateLabel: new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(utcNoon),
      periodKey: "00:00-06:00",
      periodLabel: "00:00–06:00 WIB",
      timeLabel: `${dateOnlyMatch[1]} (WIB)`,
    };
  }

  // Normalize "YYYY-MM-DD HH:MM:SS" (MAGMA WIB) to ISO+07:00 if no timezone specified
  const spaceWibMatch = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)$/.exec(trimmed);
  const parsedDate = spaceWibMatch
    ? new Date(`${spaceWibMatch[1]}T${spaceWibMatch[2]}+07:00`)
    : new Date(trimmed);

  if (Number.isNaN(parsedDate.getTime())) {
    return {
      dateKey: "unknown",
      dateLabel: "Tanggal tidak tersedia",
      periodKey: "unknown",
      periodLabel: "Waktu tidak tersedia",
      timeLabel: trimmed,
    };
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(parsedDate);

  const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const dateKey = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
  const hour = Number(getPart("hour")) % 24;

  let periodKey: Exclude<WibPeriodKey, "unknown"> = "00:00-06:00";
  let periodLabel = "00:00–06:00 WIB";
  if (hour >= 6 && hour < 12) {
    periodKey = "06:00-12:00";
    periodLabel = "06:00–12:00 WIB";
  } else if (hour >= 12 && hour < 18) {
    periodKey = "12:00-18:00";
    periodLabel = "12:00–18:00 WIB";
  } else if (hour >= 18) {
    periodKey = "18:00-24:00";
    periodLabel = "18:00–24:00 WIB";
  }

  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(parsedDate);

  const timeLabel = `${getPart("hour")}:${getPart("minute")}:${getPart("second")} WIB`;

  return { dateKey, dateLabel, periodKey, periodLabel, timeLabel };
}

export function getLevelLabel(level: number): string {
  return LEVEL_NAMES[level] ?? "Tidak diketahui";
}

/**
 * Menentukan tombol simulasi demo yang paling relevan berdasarkan rekaman aktivitas aktual gunung api,
 * tanpa menafsirkan status resmi MAGMA sebagai ramalan masa depan.
 */
export function deriveVolcanoSimCapability(
  volcano: MagmaVolcano,
  report?: MagmaVarReport | null
): {
  capability: VolcanoSimCapability;
  reason: string;
  matchedDemoVolcanoId: string | null;
  matchedDemoQuakeId: string | null;
} {
  const quakeLines = report?.laporan_terakhir?.gempa?.deskripsi ?? [];
  const joinedQuakes = quakeLines.join(" ").toLowerCase();
  const visualDesc = (report?.laporan_terakhir?.visual?.deskripsi ?? "").toLowerCase();

  const hasEruptionSignal =
    Boolean(volcano.has_vona) ||
    /letusan|erupsi|hembusan|abu|lontaran|awan panas/.test(joinedQuakes) ||
    /kelabu|hitam|erupsi|abu/.test(visualDesc);

  const hasVolcanicQuakeSignal =
    /vulkanik|tremor|hybrid|low frequency|tornillo|guguran/.test(joinedQuakes);

  const matchedDemoVolcanoId = CODE_TO_DEMO_VOLCANO[volcano.ga_code] ?? null;
  const matchedDemoQuakeId = CODE_TO_DEMO_QUAKE[volcano.ga_code] ?? null;

  if (volcano.ga_status <= 1 && !hasEruptionSignal && !hasVolcanicQuakeSignal) {
    return {
      capability: "none",
      reason: "Laporan resmi menunjukkan status Level I Normal tanpa letusan atau kegempaan vulkanik aktif.",
      matchedDemoVolcanoId,
      matchedDemoQuakeId,
    };
  }

  if (hasEruptionSignal && hasVolcanicQuakeSignal && volcano.ga_status >= 3) {
    return {
      capability: "both",
      reason: "Tercatat aktivitas erupsi/hembusan sekaligus kegempaan vulkanik pada laporan resmi.",
      matchedDemoVolcanoId,
      matchedDemoQuakeId,
    };
  }

  if (hasEruptionSignal || volcano.ga_status >= 3) {
    return {
      capability: "eruption",
      reason: "Tercatat aktivitas erupsi, hembusan asap, atau informasi penerbangan (VONA).",
      matchedDemoVolcanoId,
      matchedDemoQuakeId,
    };
  }

  if (hasVolcanicQuakeSignal || volcano.ga_status === 2) {
    return {
      capability: "quake",
      reason: "Tercatat peningkatan kegempaan vulkanik tanpa peringatan abu penerbangan (VONA).",
      matchedDemoVolcanoId,
      matchedDemoQuakeId,
    };
  }

  return {
    capability: "none",
    reason: "Aktivitas terpantau stabil.",
    matchedDemoVolcanoId,
    matchedDemoQuakeId,
  };
}

export function buildOfficialVolcanoBroadcast(
  volcano: MagmaVolcano,
  report?: MagmaVarReport | null
): string[] {
  const levelName = getLevelLabel(volcano.ga_status);
  const lines: string[] = [
    `Laporan resmi MAGMA Indonesia PVMBG untuk Gunung ${volcano.ga_nama_gapi} di ${volcano.ga_prov_gapi}.`,
    `Status aktivitas saat ini berada pada Level ${volcano.ga_status} ${levelName}.`,
  ];

  const visual = stripHtmlToText(report?.laporan_terakhir?.visual?.deskripsi);
  if (visual) {
    lines.push(visual.split("\n")[0]);
  }

  const climate = stripHtmlToText(report?.laporan_terakhir?.klimatologi?.deskripsi);
  if (climate) {
    lines.push(climate.split("\n")[0]);
  }

  const rec = stripHtmlToText(report?.laporan_terakhir?.rekomendasi);
  if (rec) {
    lines.push(`Rekomendasi resmi: ${rec.split("\n")[0]}`);
  } else {
    lines.push("SuaraBumi menyajikan informasi peringatan sebagai rujukan. Ikuti arahan resmi PVMBG dan BPBD setempat.");
  }

  return lines;
}

export function buildOfficialQuakeBroadcast(quake: MagmaEarthquake): string[] {
  const magText = Number.isFinite(quake.magnitude)
    ? `magnitudo ${quake.magnitude?.toFixed(1)}`
    : "magnitudo belum tercantum";
  const depthText = Number.isFinite(quake.kedalaman)
    ? `pada kedalaman ${quake.kedalaman} kilometer`
    : "";
  const tsunamiText = quake.berpotensi_tsunami
    ? "Kajian mencatat adanya potensi tsunami, harap waspada dan ikuti arahan resmi."
    : "Kajian resmi mencatat gempa ini tidak berpotensi tsunami.";

  const lines = [
    `Informasi kajian gempa bumi MAGMA Indonesia PVMBG: ${quake.judul}.`,
    `Gempa tercatat ${magText} ${depthText} di sekitar ${quake.kota_terdekat ?? quake.lokasi ?? "wilayah Indonesia"}.`.trim(),
    tsunamiText,
  ];

  const rec = stripHtmlToText(quake.rekomendasi);
  if (rec) {
    lines.push(rec.split("\n")[0]);
  }
  return lines;
}

export function buildOfficialLocationBroadcast(
  locationName: string,
  awareness: MagmaMyLocationData
): string[] {
  const area = [awareness.kab_kota, awareness.provinsi].filter(Boolean).join(", ");
  const lines: string[] = [
    `Hasil pemeriksaan kerawanan geologi PVMBG untuk ${locationName}${area ? ` di wilayah ${area}` : ""}.`,
  ];

  if (awareness.volcano?.namobj) {
    lines.push(
      `Lokasi ini berada dekat kawasan rawan gunung api ${awareness.volcano.namobj}${awareness.volcano.remark ? `: ${awareness.volcano.remark}` : ""}.`
    );
  }
  if (awareness.earthquake?.kelas || awareness.earthquake?.namobj) {
    lines.push(
      `Zona gempa bumi: ${awareness.earthquake.kelas ?? "terdata"}${awareness.earthquake.namobj ? `. ${awareness.earthquake.namobj}` : ""}`
    );
  }
  if (awareness.ground_movement?.unsur) {
    lines.push(`Tingkat kerentanan gerakan tanah terdata ${awareness.ground_movement.unsur}.`);
  }
  if (awareness.tsunami?.kelas || awareness.tsunami?.namobj) {
    lines.push(`Zona bahaya tsunami terdata: ${awareness.tsunami.kelas ?? awareness.tsunami.namobj}.`);
  }
  if (lines.length === 1) {
    lines.push("Tidak ada zona rawan gunung api atau tsunami khusus yang tercatat pada titik ini, tetap pantau info resmi PVMBG.");
  }

  return lines;
}
