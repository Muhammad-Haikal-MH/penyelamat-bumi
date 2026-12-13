"use client";

import { useQuery } from "@tanstack/react-query";
import { TrendingUp } from "lucide-react";
import VolcanoForecastChart from "@/components/charts/VolcanoForecastChart";
import { explainSeismicForecast, formatCount, friendlyForecastError } from "@/lib/forecastExplain";
import { getForecastModelInfo, getVolcanoForecast } from "@/services/simulations";

function ComparisonBars({ rows }: { rows: { label: string; value: number; strong?: boolean }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="space-y-1.5" aria-label="Perbandingan jumlah gempa">
      {rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-2 text-[11px] text-slate-700">
          <span className={row.strong ? "font-bold text-[#141920]" : ""}>{row.label}</span>
          <span className="h-2.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden>
            <span className={`block h-full rounded-full ${row.strong ? "bg-[#c2410c]" : "bg-slate-500"}`} style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }} />
          </span>
          <span className={`text-right tabular-nums ${row.strong ? "font-extrabold text-[#141920]" : ""}`}>{formatCount(row.value)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function VolcanoForecastCard({ code }: { code: string }) {
  const model = useQuery({
    queryKey: ["suarabumi", "forecast-model"],
    queryFn: getForecastModelInfo,
    networkMode: "always",
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
  const covered = model.data ? model.data.volcanoes.includes(code) : model.isError;
  const { data, error, isLoading } = useQuery({
    queryKey: ["suarabumi", "forecast", code],
    queryFn: () => getVolcanoForecast(code),
    enabled: covered,
    networkMode: "always",
    staleTime: 10 * 60 * 1000,
    refetchOnReconnect: "always",
    retry: false,
  });
  const explained = data
    ? explainSeismicForecast({
        expected: data.forecast.expected_events,
        low: data.forecast.interval80[0],
        high: data.forecast.interval80[1],
        mean7: data.baselines.mean7,
        lastDay: data.baselines.persistence,
        forecastDay: data.forecast_day,
        mae: data.model_evaluation.lstm.mae,
        persistenceMae: data.model_evaluation.persistence.mae,
        coverage: data.model_evaluation.interval80_coverage,
      })
    : null;

  return (
    <section data-testid="volcano-forecast-card" className="bg-white rounded-xl p-3.5 space-y-3 border border-slate-200">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#141920]">
          <TrendingUp className="w-3.5 h-3.5 text-[#c2410c]" aria-hidden />
          Perkiraan Getaran Gunung
        </span>
        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">Eksperimen</span>
      </div>

      {model.data && !covered && (
        <p role="status" className="text-xs text-slate-700 bg-slate-50 rounded-lg p-2.5">
          Perkiraan belum tersedia untuk gunung api ini karena catatan harian yang dimiliki belum cukup untuk melatih model.
        </p>
      )}
      {covered && isLoading && <p className="text-xs text-slate-600">Menghitung perkiraan dari laporan harian MAGMA…</p>}
      {error && (
        <p role="status" className="text-xs text-amber-900 bg-amber-50 rounded-lg p-2.5">
          {friendlyForecastError((error as Error).message)} Data resmi MAGMA tetap berlaku.
        </p>
      )}

      {data && explained && (
        <>
          <div className="space-y-1.5">
            <p className="text-sm text-[#141920] leading-snug">
              Untuk <strong>{explained.dayLabel}</strong>, model memperkirakan <strong>{explained.countText} gempa</strong> dari dalam gunung
              <span className="text-slate-600"> ({explained.rangeText}).</span>
            </p>
            <p className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-800">{explained.trendText}</p>
          </div>

          <ComparisonBars
            rows={[
              { label: `Terakhir tercatat (${data.as_of_day.slice(5).split("-").reverse().join("/")})`, value: data.baselines.persistence },
              { label: "Rata-rata 7 hari", value: data.baselines.mean7 },
              { label: "Perkiraan", value: data.forecast.expected_events, strong: true },
            ]}
          />

          <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-800 leading-relaxed">
            <p className="font-extrabold text-[#141920]">Apa artinya?</p>
            <p className="mt-0.5">{explained.meaning}</p>
          </div>

          <div>
            <VolcanoForecastChart forecast={data} />
            <p className="mt-1 text-[11px] text-slate-500">
              Batang gelap: jumlah gempa yang tercatat tiap hari. Batang oranye: perkiraan model, garis tipis di atasnya menunjukkan rentang kemungkinan.
            </p>
          </div>

          <details className="text-xs text-slate-700">
            <summary className="cursor-pointer font-bold">Seberapa bisa dipercaya?</summary>
            <ul className="mt-1.5 list-disc pl-4 space-y-1 leading-relaxed">
              {explained.accuracy.map((line) => <li key={line}>{line}</li>)}
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">
              Detail teknis: diuji sejak {data.model_evaluation.test_start}; MAE {data.model_evaluation.lstm.mae.toFixed(2)} (kemarin {data.model_evaluation.persistence.mae.toFixed(2)}, rata-rata 7 hari {data.model_evaluation.mean7.mae.toFixed(2)}); Poisson Deviance {data.model_evaluation.lstm.poisson_deviance.toFixed(2)} (kemarin {data.model_evaluation.persistence.poisson_deviance.toFixed(2)}, rata-rata 7 hari {data.model_evaluation.mean7.poisson_deviance.toFixed(2)}); makin kecil makin baik.
            </p>
          </details>

          <details className="text-xs text-slate-700">
            <summary className="cursor-pointer font-bold">Arti istilah</summary>
            <dl className="mt-1.5 space-y-1.5 leading-relaxed">
              <div><dt className="font-bold">Gempa vulkanik</dt><dd>Getaran kecil dari dalam gunung api, misalnya karena gas atau cairan bergerak. Dicatat alat pemantau, biasanya tidak terasa oleh warga.</dd></div>
              <div><dt className="font-bold">Perkiraan model</dt><dd>Hitungan komputer dari pola jumlah gempa beberapa hari terakhir. Ini bukan ramalan letusan.</dd></div>
              <div><dt className="font-bold">Rentang kemungkinan</dt><dd>Batas bawah dan atas jumlah gempa yang masih dianggap wajar oleh model. Hasil nyata bisa di luar rentang.</dd></div>
            </dl>
          </details>

          <p className="text-[11px] text-amber-900 bg-amber-50 rounded-lg p-2 leading-relaxed">
            Ini perkiraan eksperimen, bukan status, tingkat aktivitas, atau peringatan resmi. Status resmi hanya dari MAGMA Indonesia, PVMBG.
          </p>
          <p className="text-[11px] text-slate-500">{data.source}. {data.disclaimer}</p>
        </>
      )}
    </section>
  );
}
