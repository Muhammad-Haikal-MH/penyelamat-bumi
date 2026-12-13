"use client";

import { useMemo } from "react";
import { Bar, CartesianGrid, ComposedChart, ErrorBar, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { VolcanoForecast } from "@/services/simulations";

interface Props {
  forecast: VolcanoForecast;
  height?: number;
}

function shortDay(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${day}/${month}`;
}

export default function VolcanoForecastChart({ forecast, height = 170 }: Props) {
  const data = useMemo(() => {
    const [low, high] = forecast.forecast.interval80;
    const mean = forecast.forecast.expected_events;
    return [
      ...forecast.history.map((h) => ({ label: shortDay(h.day), observed: h.total_volcanic, predicted: null as number | null, error: null as [number, number] | null })),
      { label: shortDay(forecast.forecast_day), observed: null as number | null, predicted: mean, error: [Math.max(0, mean - low), Math.max(0, high - mean)] as [number, number] },
    ];
  }, [forecast]);

  return (
    <div style={{ height }} className="w-full min-w-0" role="img"
      aria-label={`Grafik jumlah gempa vulkanik harian ${forecast.volcano_code} dan prakiraan model untuk ${forecast.forecast_day}`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#475569" }} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} interval={1} />
          <YAxis tick={{ fontSize: 10, fill: "#475569" }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip
            contentStyle={{ backgroundColor: "#141920", border: "none", borderRadius: 10, color: "#fff", fontSize: 12, padding: "8px 10px" }}
            labelStyle={{ color: "#fdba74", fontWeight: 700 }}
            formatter={(value, name) => [`${value} kejadian`, name === "observed" ? "Tercatat MAGMA" : "Prakiraan model"]}
          />
          <Bar dataKey="observed" fill="#141920" radius={[3, 3, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="predicted" fill="#c2410c" fillOpacity={0.75} radius={[3, 3, 0, 0]} isAnimationActive={false}>
            <ErrorBar dataKey="error" width={5} stroke="#7c2d12" strokeWidth={1.6} />
          </Bar>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
