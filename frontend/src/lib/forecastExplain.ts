/**
 * Plain-language wording for the experimental forecasts. Every sentence is built from the model's own
 * numbers; nothing here says an eruption will or will not happen, and none of it changes the official level.
 */

export type SeismicTrend = "sangat-sepi" | "lebih-ramai" | "sama" | "lebih-tenang";

export interface SeismicExplainInput {
  expected: number;
  low: number;
  high: number;
  mean7: number;
  lastDay: number;
  forecastDay: string;
  mae: number;
  persistenceMae: number;
  coverage: number;
}

export interface SeismicExplanation {
  trend: SeismicTrend;
  dayLabel: string;
  countText: string;
  rangeText: string;
  trendText: string;
  meaning: string;
  accuracy: string[];
}

const DAY_MS = 86_400_000;

export function formatCount(value: number): string {
  return Math.round(value).toLocaleString("id-ID");
}

export function dayLabel(forecastDay: string, today: Date = new Date()): string {
  const target = new Date(`${forecastDay}T00:00:00`);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((target.getTime() - start.getTime()) / DAY_MS);
  if (diff === 0) return "hari ini";
  if (diff === 1) return "besok";
  return target.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });
}

export function seismicTrend(expected: number, mean7: number): SeismicTrend {
  if (mean7 < 1 && expected < 1.5) return "sangat-sepi";
  const ratio = expected / Math.max(mean7, 0.5);
  if (ratio >= 1.25) return "lebih-ramai";
  if (ratio <= 0.8) return "lebih-tenang";
  return "sama";
}

const MEANING: Record<SeismicTrend, string> = {
  "sangat-sepi":
    "Getaran dari dalam gunung diperkirakan sangat sedikit, seperti beberapa hari terakhir. Tetap ikuti level dan larangan resmi dari PVMBG.",
  "lebih-ramai":
    "Getaran dari dalam gunung diperkirakan lebih sering dari biasanya. Ini belum berarti gunung akan meletus; ini tanda agar lebih sering memantau informasi resmi PVMBG dan BPBD, dan jangan mendekati radius yang dilarang.",
  sama:
    "Getaran dari dalam gunung diperkirakan seperti beberapa hari terakhir, tidak ada lonjakan yang diperkirakan model. Tetap patuhi level dan radius larangan resmi dari PVMBG.",
  "lebih-tenang":
    "Getaran dari dalam gunung diperkirakan lebih jarang dari biasanya. Namun status resmi tidak berubah karena prakiraan ini, jadi tetap patuhi level dan radius larangan dari PVMBG.",
};

export function explainSeismicForecast(input: SeismicExplainInput, today: Date = new Date()): SeismicExplanation {
  const trend = seismicTrend(input.expected, input.mean7);
  const countText = input.expected < 0.5 ? "hampir tidak ada" : `sekitar ${formatCount(input.expected)}`;
  const trendText: Record<SeismicTrend, string> = {
    "sangat-sepi": "Sangat sepi",
    "lebih-ramai": "Lebih ramai dari biasanya",
    sama: "Seperti biasanya",
    "lebih-tenang": "Lebih tenang dari biasanya",
  };
  const better = input.persistenceMae > 0 && input.mae < input.persistenceMae;
  const accuracy = [
    "Model diuji pada hari-hari yang disembunyikan darinya saat belajar, lalu dibandingkan dengan kejadian yang benar-benar tercatat.",
    `Rata-rata untuk semua gunung api yang diuji, tebakannya meleset sekitar ${input.mae.toFixed(1)} gempa per hari. Tebakan paling sederhana ("sama seperti kemarin") meleset sekitar ${input.persistenceMae.toFixed(1)}.`,
    better
      ? `Jadi model sekitar ${Math.round((1 - input.mae / input.persistenceMae) * 100)}% lebih tepat daripada menebak "sama seperti kemarin".`
      : `Pada uji ini model belum lebih tepat daripada menebak "sama seperti kemarin".`,
    `Rentang "antara ${formatCount(input.low)} dan ${formatCount(input.high)}" mencakup kejadian nyata pada sekitar ${Math.round(input.coverage * 100)}% hari uji. Artinya hasil nyata bisa saja di luar rentang itu.`,
    "Gunung yang sangat aktif cenderung meleset lebih besar dalam angka mutlak.",
  ];
  return {
    trend,
    dayLabel: dayLabel(input.forecastDay, today),
    countText,
    rangeText: `kemungkinan antara ${formatCount(input.low)} dan ${formatCount(input.high)}`,
    trendText: trendText[trend],
    meaning: MEANING[trend],
    accuracy,
  };
}

export interface ProbabilityWord {
  label: string;
  outOfTen: string;
}

export function probabilityWord(p: number): ProbabilityWord {
  const outOfTen = p >= 0.95 ? "hampir 10 dari 10" : p < 0.05 ? "kurang dari 1 dari 10" : `sekitar ${Math.round(p * 10)} dari 10`;
  if (p < 0.05) return { label: "Sangat kecil", outOfTen };
  if (p < 0.15) return { label: "Kecil", outOfTen };
  if (p < 0.35) return { label: "Ada kemungkinan", outOfTen };
  if (p < 0.65) return { label: "Cukup besar", outOfTen };
  if (p < 0.9) return { label: "Besar", outOfTen };
  return { label: "Hampir pasti", outOfTen };
}

/** Never prints 0% or 100% for an estimate; those read as certainty. */
export function percentText(p: number): string {
  if (p >= 0.995) return "lebih dari 99%";
  if (p < 0.005) return "kurang dari 1%";
  return `${Math.round(p * 100)}%`;
}

export type OutlookKind = "erupsi" | "awan_panas";

export const OUTLOOK_GLOSSARY: Record<OutlookKind, { title: string; meaning: string }> = {
  erupsi: {
    title: "Erupsi (letusan)",
    meaning: "Gunung menyemburkan abu, gas, atau material. Bisa kecil dan sering, bisa juga besar.",
  },
  awan_panas: {
    title: "Awan panas",
    meaning: "Luncuran campuran abu dan gas yang sangat panas menuruni lereng gunung. Berbahaya bagi kawasan dekat gunung.",
  },
};

/** Explains a very high probability for volcanoes that erupt almost every day, so it is not read as a new alarm. */
export function dailyHabitNote(kind: OutlookKind, ratePerDay: number | undefined): string | null {
  if (ratePerDay === undefined || !(ratePerDay >= 0.3)) return null;
  const noun = kind === "erupsi" ? "erupsi" : "awan panas";
  const pct = Math.round(ratePerDay * 100);
  return ratePerDay >= 0.8
    ? `Gunung ini hampir setiap hari tercatat ${noun} (sekitar ${pct}% hari). Jadi angka tinggi ini kondisi biasa baginya, bukan tanda baru.`
    : `Pada sekitar ${pct}% hari, gunung ini tercatat ${noun}. Jadi angka yang tampak besar belum tentu berarti ada perubahan.`;
}

export const HOW_TO_READ_PROBABILITY =
  'Peluang 70% artinya: dari 10 keadaan di masa lalu yang pola gempanya mirip sekarang, sekitar 7 diikuti kejadian itu dalam jangka waktu tersebut. Ini perkiraan statistik, bukan jaminan, dan bukan peringatan resmi.';

/** Turns the backend's technical refusal reasons into wording a resident can act on. */
export function friendlyForecastError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("tidak berurutan"))
    return "Perkiraan ditunda karena dalam dua minggu terakhir ada hari yang tidak punya laporan 24 jam lengkap dari PVMBG, sehingga hitungannya tidak sebanding. Ini bukan tanda gunung tenang atau berbahaya.";
  if (m.includes("terbaru belum tersedia"))
    return "Laporan harian terbaru dari MAGMA belum masuk. Perkiraan akan muncul setelah laporan tersedia.";
  if (m.includes("belum cukup"))
    return "Catatan harian gunung ini belum cukup untuk membuat perkiraan.";
  if (m.includes("tidak dapat dijangkau") || m.includes("failed to fetch") || m.includes("network"))
    return "Layanan perkiraan sedang tidak dapat dijangkau. Coba lagi beberapa saat.";
  return "Perkiraan belum bisa dibuat saat ini.";
}
