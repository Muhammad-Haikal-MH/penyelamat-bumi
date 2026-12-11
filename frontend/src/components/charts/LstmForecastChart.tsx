"use client";

import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LstmPoint } from "@/types/disaster";

interface LstmForecastChartProps {
  series: LstmPoint[];
  volcanoName: string;
  height?: number;
}

export default function LstmForecastChart({
  series,
  volcanoName,
  height = 180,
}: LstmForecastChartProps) {
  const chartData = useMemo(
    () =>
      series.map((pt) => ({
        ...pt,
        confidenceRange:
          pt.lowerBound !== null && pt.upperBound !== null
            ? ([pt.lowerBound, pt.upperBound] as [number, number])
            : null,
      })),
    [series]
  );

  return (
    <div
      style={{ height }}
      className="w-full min-w-0"
      role="img"
      aria-label={`Grafik prediksi gempa vulkanik LSTM 24 jam untuk ${volcanoName}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={chartData}
          margin={{ top: 8, right: 10, left: -18, bottom: 0 }}
        >
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis
            dataKey="hourLabel"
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
            formatter={(value, name) => {
              if (name === "confidenceRange" && Array.isArray(value)) {
                return [`${value[0]}–${value[1]} kejadian`, "Rentang Keyakinan"];
              }
              if (name === "observed") {
                return [`${value} kejadian`, "Observasi"];
              }
              if (name === "predicted") {
                return [`${value} kejadian`, "Prediksi LSTM"];
              }
              return [String(value), String(name)];
            }}
          />
          <ReferenceLine
            x="0j"
            stroke="#dc2626"
            strokeDasharray="4 3"
            label={{
              value: "Kini",
              position: "top",
              fill: "#dc2626",
              fontSize: 10,
              fontWeight: 700,
            }}
          />
          <Area
            type="monotone"
            dataKey="confidenceRange"
            fill="#fb923c"
            fillOpacity={0.22}
            stroke="none"
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="observed"
            stroke="#141920"
            strokeWidth={2.4}
            dot={{ r: 3, fill: "#141920" }}
            activeDot={{ r: 5 }}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="predicted"
            stroke="#c2410c"
            strokeWidth={2.4}
            strokeDasharray="5 3"
            dot={{ r: 3, fill: "#c2410c" }}
            activeDot={{ r: 5 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
