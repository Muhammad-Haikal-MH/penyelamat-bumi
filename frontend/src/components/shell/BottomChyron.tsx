"use client";

import { useEffect } from "react";
import { Pause, Play, Radio, X } from "lucide-react";
import { ASH_TRAJECTORY_FRAMES, VOLCANOES } from "@/data/mockGeohazard";
import { useMagmaCapFeedQuery } from "@/hooks/useDisasterQueries";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function BottomChyron() {
  const { data: magmaFeed } = useMagmaCapFeedQuery();
  const activeSimulation = useSuaraBumiStore((s) => s.activeSimulation);
  const stopSimulation = useSuaraBumiStore((s) => s.stopSimulation);
  const startEruptionSimulation = useSuaraBumiStore(
    (s) => s.startEruptionSimulation
  );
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

  const isEruptionSim = activeSimulation?.kind === "eruption";
  const simVolcano = isEruptionSim
    ? VOLCANOES.find((v) => v.id === activeSimulation.volcanoId)
    : null;
  const latestMagmaEntry = magmaFeed?.data.entries[0];
  const magmaTimestamp = latestMagmaEntry?.updated_at ?? magmaFeed?.data.updated_at;
  const magmaTimeWib = magmaTimestamp
    ? new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      }).format(new Date(magmaTimestamp))
    : null;

  return (
    <footer
      aria-label="Buletin Siaran dan Kontrol Simulasi SuaraBumi"
      className="h-[52px] shrink-0 bg-[#141920] text-[#f4f6f8] border-t-2 border-[#c2410c] px-3 sm:px-5 flex items-center justify-between gap-3 z-30"
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#dc2626] text-white text-xs font-extrabold tracking-wide uppercase shrink-0">
          <Radio className="w-3.5 h-3.5" />
          {activeSimulation ? "SIMULASI AKTIF" : magmaFeed?.stale ? "DATA LAMA" : latestMagmaEntry ? "FEED MAGMA" : "MAGMA OFFLINE"}
        </span>
        <p className="text-xs text-slate-100 truncate font-medium">
          {simVolcano ? (
            <>
              <strong className="font-mono-tabular text-orange-300 mr-1.5">
                {simVolcano.name} ({frame.label}):
              </strong>
              Arah abu ke {simVolcano.eruptionPotential.windHeadingLabel} • Zona warna inaRISK aktif di daratan.
            </>
          ) : activeSimulation?.kind === "earthquake" ? (
            <>
              <strong className="font-mono-tabular text-orange-300 mr-1.5">
                Simulasi Guncangan & inaRISK:
              </strong>
              Klik wilayah berwarna (Merah / Oranye / Kuning / Hijau) di peta untuk melihat detail dampak kabupaten.
            </>
          ) : latestMagmaEntry ? (
            <>
              <strong className="font-mono-tabular text-orange-300 mr-1.5">
                {magmaFeed.stale ? "Arsip MAGMA Indonesia, PVMBG" : "MAGMA Indonesia, PVMBG"} {magmaTimeWib ? `• ${magmaTimeWib}` : ""}:
              </strong>
              {latestMagmaEntry.title} • {magmaFeed.disclaimer}
            </>
          ) : (
            <>
              <strong className="font-mono-tabular text-orange-300 mr-1.5">
                MAGMA Indonesia, PVMBG:
              </strong>
              Feed resmi belum tersedia saat ini. Anda tetap dapat menjalankan simulasi 3D di sebelah kanan.
            </>
          )}
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isEruptionSim ? (
          <>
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
              <span className="hidden sm:inline">Jeda/Putar</span>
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
                className="w-20 sm:w-32 accent-[#ea580c] cursor-pointer"
              />
              <span className="font-mono-tabular text-xs font-bold text-orange-300 w-[44px] text-right">
                T+{String(frame.hourOffset).padStart(2, "0")}j
              </span>
            </div>

            <button
              type="button"
              onClick={stopSimulation}
              aria-label="Hentikan simulasi aktif"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Stop</span>
            </button>
          </>
        ) : activeSimulation ? (
          <button
            type="button"
            onClick={stopSimulation}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Hentikan Simulasi</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => startEruptionSimulation("anak-krakatau")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Demo Simulasi Krakatau</span>
          </button>
        )}
      </div>
    </footer>
  );
}
