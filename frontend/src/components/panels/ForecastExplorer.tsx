"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import VolcanoForecastCard from "@/components/panels/VolcanoForecastCard";
import { getForecastModelInfo } from "@/services/simulations";

export default function ForecastExplorer({ volcanoNames }: { volcanoNames: Record<string, string> }) {
  const { data, error, isLoading } = useQuery({
    queryKey: ["suarabumi", "forecast-model"],
    queryFn: getForecastModelInfo,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
  const [picked, setPicked] = useState<string | null>(null);

  if (isLoading) return <p className="text-xs text-slate-600">Memuat informasi model…</p>;
  if (error || !data) {
    return <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Model prakiraan belum tersedia: {(error as Error | null)?.message ?? "tidak ada data"}.</p>;
  }

  const code = picked && data.volcanoes.includes(picked) ? picked : data.volcanoes[0];
  const t = data.test;
  const better = (mine: number, ...others: number[]) => (mine < Math.min(...others) ? "text-emerald-700" : "text-slate-700");

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div>
          <h2 className="text-sm font-extrabold text-[#141920]">Prakiraan jumlah gempa vulkanik harian (LSTM)</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Dilatih dari laporan VAR harian MAGMA ({data.volcanoes.length} gunung api, {data.sizes.train.toLocaleString("id-ID")} jendela latih). Diuji pada {data.sizes.test.toLocaleString("id-ID")} jendela sejak {data.split.test_start} yang tidak dipakai saat pelatihan.
          </p>
        </div>
        <table className="w-full border-collapse text-left text-xs">
          <thead><tr className="text-[11px] text-slate-500"><th className="py-1 font-semibold">Metode</th><th className="font-semibold">MAE</th><th className="font-semibold">Poisson Deviance</th></tr></thead>
          <tbody className="[&_td]:py-1 [&_tr]:border-t [&_tr]:border-slate-100">
            <tr className="font-bold"><td>LSTM</td><td className={better(t.lstm.mae, t.persistence.mae, t.mean7.mae)}>{t.lstm.mae.toFixed(2)}</td><td className={better(t.lstm.poisson_deviance, t.persistence.poisson_deviance, t.mean7.poisson_deviance)}>{t.lstm.poisson_deviance.toFixed(2)}</td></tr>
            <tr><td>Sama seperti kemarin</td><td>{t.persistence.mae.toFixed(2)}</td><td>{t.persistence.poisson_deviance.toFixed(2)}</td></tr>
            <tr><td>Rata-rata 7 hari</td><td>{t.mean7.mae.toFixed(2)}</td><td>{t.mean7.poisson_deviance.toFixed(2)}</td></tr>
          </tbody>
        </table>
        <p className="text-[11px] text-slate-500">Angka lebih kecil lebih baik. Rentang 80% mencakup {(t.interval80_coverage * 100).toFixed(0)}% kejadian nyata pada data uji.</p>
        <p className="rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-900">{data.label}</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <p className="text-xs font-extrabold text-slate-700">Pilih gunung api</p>
        <div className="flex flex-wrap gap-1.5">
          {data.volcanoes.map((c) => (
            <button key={c} type="button" onClick={() => setPicked(c)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${c === code ? "bg-[#c2410c] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
              {(volcanoNames[c] ?? c).replace("Gunung ", "")}
            </button>
          ))}
        </div>
        <VolcanoForecastCard key={code} code={code} />
      </div>
    </div>
  );
}
