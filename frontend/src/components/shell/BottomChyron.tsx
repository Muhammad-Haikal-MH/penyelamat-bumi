"use client";

import { useEffect } from "react";
import { Pause, Play, Radio } from "lucide-react";
import { ASH_TRAJECTORY_FRAMES } from "@/data/mockGeohazard";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function BottomChyron() {
  const forecastHourIndex = useSuaraBumiStore((s) => s.forecastHourIndex);
  const setForecastHourIndex = useSuaraBumiStore((s) => s.setForecastHourIndex);
  const isTimelinePlaying = useSuaraBumiStore((s) => s.isTimelinePlaying);
  const toggleTimelinePlaying = useSuaraBumiStore(
    (s) => s.toggleTimelinePlaying
  );

  useEffect(() => {
    if (!isTimelinePlaying) return;
    const timer = setInterval(() => {
      const cur = useSuaraBumiStore.getState().forecastHourIndex;
      const next = (cur + 1) % ASH_TRAJECTORY_FRAMES.length;
      setForecastHourIndex(next);
    }, 1800);
    return () => clearInterval(timer);
  }, [isTimelinePlaying, setForecastHourIndex]);

  const frame =
    ASH_TRAJECTORY_FRAMES[forecastHourIndex] ?? ASH_TRAJECTORY_FRAMES[2];

  return (
    <footer
      aria-label="Buletin Siaran dan Linimasa Sebaran Abu Vulkanik"
      className="h-[52px] shrink-0 bg-[#141920] text-[#f4f6f8] border-t-2 border-[#c2410c] px-3 sm:px-5 flex items-center justify-between gap-3 z-30"
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#dc2626] text-white text-xs font-extrabold tracking-wide uppercase shrink-0">
          <Radio className="w-3.5 h-3.5" />
          BULETIN
        </span>
        <p className="text-xs text-slate-100 truncate font-medium">
          <strong className="font-mono-tabular text-orange-300 mr-1.5">
            {frame.label}:
          </strong>
          {frame.headline}
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={toggleTimelinePlaying}
          aria-label={
            isTimelinePlaying
              ? "Jeda animasi sebaran abu"
              : "Putar animasi sebaran abu 24 jam"
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1e2530] hover:bg-[#2b3544] text-xs font-bold text-white cursor-pointer"
        >
          {isTimelinePlaying ? (
            <Pause className="w-3.5 h-3.5 text-orange-300" />
          ) : (
            <Play className="w-3.5 h-3.5 text-orange-300" />
          )}
          <span className="hidden sm:inline">Simulasi</span>
        </button>

        <div className="flex items-center gap-1.5">
          <label htmlFor="ash-timeline" className="sr-only">
            Simulasi waktu sebaran abu vulkanik
          </label>
          <input
            id="ash-timeline"
            type="range"
            min={0}
            max={ASH_TRAJECTORY_FRAMES.length - 1}
            step={1}
            value={forecastHourIndex}
            onChange={(e) => setForecastHourIndex(Number(e.target.value))}
            className="w-20 sm:w-36 accent-[#ea580c] cursor-pointer"
          />
          <span className="font-mono-tabular text-xs font-bold text-orange-300 w-[48px] text-right">
            T+{String(frame.hourOffset).padStart(2, "0")}j
          </span>
        </div>
      </div>
    </footer>
  );
}
