"use client";

import { useState } from "react";
import { Layers, X } from "lucide-react";
import { LayerVisibility, useSuaraBumiStore } from "@/store/useSuaraBumiStore";
import { useMagmaEarthquakesQuery, useMagmaVolcanoesQuery } from "@/hooks/useDisasterQueries";

export default function MapLegendWidget() {
  const [open, setOpen] = useState(false);
  const layers = useSuaraBumiStore((s) => s.layers);
  const toggleLayer = useSuaraBumiStore((s) => s.toggleLayer);
  const { data: officialVolcanoes } = useMagmaVolcanoesQuery(true);
  const { data: officialEarthquakes } = useMagmaEarthquakesQuery(true);
  const hasOfficialVolcanoes = !officialVolcanoes?.stale && Array.isArray(officialVolcanoes?.data) && officialVolcanoes.data.length > 0;
  const hasOfficialEarthquakes = !officialEarthquakes?.stale && Array.isArray(officialEarthquakes?.data?.data) && officialEarthquakes.data.data.length > 0;

  const layerOptions: {
    key: keyof LayerVisibility;
    label: string;
    desc: string;
  }[] = [
    {
      key: "shakeMap",
      label: hasOfficialEarthquakes ? "Kajian Gempa Resmi + Demo MMI" : "Guncangan Gempa Demo (MMI)",
      desc: "3 lingkaran merah–oranye–kuning",
    },
    {
      key: "ashPlume",
      label: "Sebaran Abu Demo",
      desc: "Awan asap abu-abu gelap + titik kecamatan demo",
    },
    {
      key: "volcanoes",
      label: hasOfficialVolcanoes ? "Gunung Api MAGMA (Lv I–IV)" : "Gunung Api Demo (Lv I–IV)",
      desc: "Ikon gunung animasi per level",
    },
    {
      key: "evacuationRoute",
      label: "Rute Evakuasi Demo (Dijkstra)",
      desc: "Jalur hijau aman vs merah putus",
    },
  ];

  return (
    <div className="relative">
      {open && (
        <div
          role="dialog"
          aria-label="Legenda Peta dan Pengaturan Layer"
          className="absolute bottom-12 left-0 w-[305px] max-w-[calc(100vw-24px)] rounded-2xl bg-[#ffffff] text-[#141920] shadow-[0_18px_40px_rgba(15,23,42,0.34)] p-4 space-y-3 z-50"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#c2410c]" />
              <h2 className="text-sm font-extrabold">Legenda & Layer Peta</h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup legenda peta"
              className="p-1 rounded-full hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Color Key */}
          <div className="space-y-1.5 text-xs">
            <div className="font-bold text-slate-700">Warna Wilayah inaRISK & Zona Peta:</div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-[#dc2626] shrink-0" />
              <span>
                <strong>Merah:</strong> Risiko Tinggi (guncangan kuat / abu tebal)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-[#ea580c] shrink-0" />
              <span>
                <strong>Oranye:</strong> Risiko Sedang (abu sedang / getaran terasa)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-[#eab308] shrink-0" />
              <span>
                <strong>Kuning:</strong> Waspada (getaran / abu halus)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-[#16a34a] shrink-0" />
              <span>
                <strong>Hijau:</strong> Aman / Tidak Terkena Dampak
              </span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <span className="w-3.5 h-3.5 rounded-full border-2 border-dashed border-[#b91c1c] bg-[#dc2626]/15 shrink-0" />
              <span>
                <strong>Radius Gunung Api:</strong> Zona simulasi sekitar kawah
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-3 rounded bg-[#334155]/75 border border-[#1e293b] shrink-0" />
              <span>
                <strong>Abu Vulkanik:</strong> Arah & inti sebaran asap
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-1.5 rounded-full bg-[#16a34a] shrink-0" />
              <span>
                <strong>Rute Hijau:</strong> Jalur evakuasi aman Dijkstra
              </span>
            </div>
          </div>

          {/* Layer Toggles */}
          <div className="pt-2 border-t border-slate-200 space-y-1.5">
            <div className="text-xs font-bold text-slate-700">
              Tampilkan / Sembunyikan Layer:
            </div>
            {layerOptions.map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-2 py-1 cursor-pointer text-xs"
              >
                <div>
                  <div className="font-bold text-[#141920]">{item.label}</div>
                  <div className="text-slate-600">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={layers[item.key]}
                  onChange={() => toggleLayer(item.key)}
                  className="w-4 h-4 mt-0.5 accent-[#c2410c]"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Buka legenda dan filter layer peta"
        className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-bold shadow-lg cursor-pointer transition-colors ${
          open
            ? "bg-[#c2410c] text-white"
            : "bg-white hover:bg-slate-100 text-[#141920]"
        }`}
      >
        <Layers className="w-4 h-4" />
        <span>Legenda</span>
      </button>
    </div>
  );
}
