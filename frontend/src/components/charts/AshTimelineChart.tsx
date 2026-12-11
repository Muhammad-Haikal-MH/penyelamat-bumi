"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AshTrajectoryFrame } from "@/types/disaster";

interface AshTimelineChartProps {
  frames: AshTrajectoryFrame[];
  height?: number;
}

export default function AshTimelineChart({
  frames,
  height = 175,
}: AshTimelineChartProps) {
  const data = useMemo(
    () =>
      frames.map((f) => ({
        step: `T+${String(f.hourOffset).padStart(2, "0")}j`,
        konsentrasi: f.maxConcentrationUgM3,
        jarakKm: f.lengthKm,
      })),
    [frames]
  );

  return (
    <div
      style={{ height }}
      className="w-full min-w-0"
      role="img"
      aria-label="Grafik tren konsentrasi dan jangkauan sebaran abu vulkanik T+00 sampai T+24 jam"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
        >
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis
            dataKey="step"
            tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }}
            axisLine={{ stroke: "#cbd5e1" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#475569" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#141920",
              border: "none",
              borderRadius: "10px",
              color: "#ffffff",
              fontSize: "12px",
              padding: "8px 10px",
            }}
            labelStyle={{ color: "#fdba74", fontWeight: 700, marginBottom: 4 }}
            formatter={(val, name) =>
              name === "konsentrasi"
                ? [`${Number(val).toLocaleString("id-ID")} µg/m³`, "Konsentrasi Puncak"]
                : [`${val} km`, "Jangkauan Plume"]
            }
          />
          <Area
            type="monotone"
            dataKey="konsentrasi"
            stroke="#c2410c"
            strokeWidth={2.2}
            fill="#ea580c"
            fillOpacity={0.2}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="jarakKm"
            stroke="#1e293b"
            strokeWidth={2}
            fill="#475569"
            fillOpacity={0.14}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
