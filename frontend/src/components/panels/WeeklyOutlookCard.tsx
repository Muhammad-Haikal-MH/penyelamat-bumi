"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity, AudioWaveform, CalendarDays, Cloud, CloudRain, Flame, Mountain, Wind, type LucideIcon } from "lucide-react";
import { friendlyForecastError, HOW_TO_READ_PROBABILITY } from "@/lib/forecastExplain";
import { buildWeeklyTiles, weeklyHeadline, type TileIcon, type WeeklyTile } from "@/lib/weeklyOutlook";
import { getEruptionOutlook } from "@/services/simulations";

const ICONS: Record<TileIcon, LucideIcon> = {
  activity: Activity,
  flame: Flame,
  cloud: Cloud,
  mountain: Mountain,
  wind: Wind,
  wave: AudioWaveform,
  rain: CloudRain,
};

function tone(tile: WeeklyTile): { chip: string; bar: string } {
  if (tile.kind === "unavailable" || tile.level === 0) return { chip: "bg-slate-100 text-slate-500", bar: "bg-slate-300" };
  if (tile.level <= 2) return { chip: "bg-sky-100 text-sky-800", bar: "bg-sky-500" };
  if (tile.level === 3) return { chip: "bg-amber-100 text-amber-800", bar: "bg-amber-500" };
  return { chip: "bg-orange-100 text-orange-800", bar: "bg-orange-600" };
}

function Meter({ level, bar }: { level: number; bar: string }) {
  return (
    <span className="flex gap-1" role="img" aria-label={`Tingkat ${level} dari 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= level ? bar : "bg-slate-200"}`} />
      ))}
    </span>
  );
}

function Tile({ tile }: { tile: WeeklyTile }) {
  const Icon = ICONS[tile.icon];
  const colors = tone(tile);
  return (
    <li className="flex gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${colors.chip}`} aria-hidden>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{tile.title}</p>
          {tile.kind === "rule" && <span className="text-[10px] font-semibold text-slate-400">aturan umum</span>}
          {tile.kind === "observed" && <span className="text-[10px] font-semibold text-slate-400">catatan, bukan perkiraan</span>}
        </div>
        <p className="text-sm font-extrabold leading-tight text-[#141920]">{tile.word}</p>
        <Meter level={tile.level} bar={colors.bar} />
        <p className="text-[11px] leading-relaxed text-slate-700">{tile.detail}</p>
        <p className="text-[10px] leading-snug text-slate-400">{tile.what}</p>
      </div>
    </li>
  );
}

function dateRange(asOf: string): string {
  const day = (n: number) => {
    const d = new Date(`${asOf}T00:00:00`);
    d.setDate(d.getDate() + n);
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "long" });
  };
  return `${day(1)} sampai ${day(7)}`;
}

export default function WeeklyOutlookCard({ code }: { code: string }) {
  const { data, error, isLoading } = useQuery({
    queryKey: ["suarabumi", "eruption-outlook", code],
    queryFn: () => getEruptionOutlook(code),
    networkMode: "always",
    staleTime: 10 * 60 * 1000,
    refetchOnReconnect: "always",
    retry: false,
  });
  const weekly = data ? buildWeeklyTiles(data) : null;
  const evaluation = data?.seismic7?.evaluation;

  return (
    <section data-testid="weekly-outlook-card" className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#141920]">
          <CalendarDays className="h-3.5 w-3.5 text-[#c2410c]" aria-hidden />
          Prakiraan 7 Hari ke Depan
        </span>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">Eksperimen</span>
      </div>

      {isLoading && <p className="text-xs text-slate-600">Menyusun prakiraan seminggu dari arsip laporan harian MAGMA…</p>}
      {error && (
        <p role="status" className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
          {friendlyForecastError((error as Error).message)} Data resmi MAGMA tetap berlaku.
        </p>
      )}

      {data && weekly && (
        <>
          <div className="rounded-lg bg-slate-900 p-3 text-white">
            <p className="text-[11px] font-semibold text-slate-300">{dateRange(data.as_of_day)}</p>
            <p className="mt-0.5 text-sm font-bold leading-snug">{weeklyHeadline(weekly.tiles)}</p>
          </div>

          <ul className="space-y-2" aria-label="Prakiraan per jenis kejadian">
            {weekly.tiles.map((tile) => <Tile key={tile.key} tile={tile} />)}
          </ul>

          {weekly.unrecorded.length > 0 && (
            <p className="text-[11px] text-slate-500">
              Tidak tercatat di gunung ini dalam arsip kami: {weekly.unrecorded.join(", ")}.
            </p>
          )}

          <p className="text-[11px] leading-relaxed text-slate-500">
            Batang menunjukkan seberapa sering atau seberapa mungkin sesuatu terjadi menurut model. Ini bukan tingkat bahaya resmi.
          </p>

          <details className="text-xs text-slate-700">
            <summary className="cursor-pointer font-bold">Seberapa bisa dipercaya?</summary>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 leading-relaxed">
              <li>{HOW_TO_READ_PROBABILITY}</li>
              {evaluation && (
                <li>
                  Perkiraan gempa mingguan diuji pada {evaluation.volcanoes} gunung api dengan data sejak {evaluation.test_start}. Hasilnya lebih tepat daripada menebak
                  &quot;sama seperti 7 hari terakhir&quot; di {evaluation.volcanoes_won} gunung ({Math.round((evaluation.volcanoes_won / evaluation.volcanoes) * 100)}%).
                </li>
              )}
              <li>Angka hanya ditampilkan untuk jenis kejadian yang pada pengujian terbukti lebih baik daripada sekadar melihat kebiasaan gunung itu.</li>
              <li>Kejadian yang jarang bisa tetap terjadi di luar perkiraan. Selalu utamakan level dan arahan resmi PVMBG serta BPBD.</li>
            </ul>
          </details>

          <p className="rounded-lg bg-amber-50 p-2 text-[11px] leading-relaxed text-amber-900">
            Ini perkiraan statistik eksperimen, bukan status, tingkat aktivitas, atau peringatan resmi. Status resmi hanya dari MAGMA Indonesia, PVMBG.
          </p>
          <p className="text-[11px] text-slate-500">{data.source}. Data per {data.as_of_day}. {data.disclaimer}</p>
        </>
      )}
    </section>
  );
}
