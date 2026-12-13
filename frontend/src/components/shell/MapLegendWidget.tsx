"use client";

import { useState } from "react";
import { Layers, X } from "lucide-react";
import { LayerVisibility, useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function MapLegendWidget() {
  const [open, setOpen] = useState(false);
  const layers = useSuaraBumiStore((s) => s.layers);
  const toggleLayer = useSuaraBumiStore((s) => s.toggleLayer);
  const layerOptions: {
    key: keyof LayerVisibility;
    label: string;
    desc: string;
  }[] = [
    {
      key: "shakeMap",
      label: "Kajian Gempa MAGMA",
      desc: "Kajian MAGMA dan gempa terbaru BMKG",
    },
    {
      key: "volcanoes",
      label: "Gunung Api MAGMA (Lv I–IV)",
      desc: "Ikon gunung resmi dari MAGMA Indonesia",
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

          {/* Data note */}
          <div className="space-y-1.5 text-xs">
            <p className="text-slate-700">Pilih marker gunung atau gempa untuk membuka laporan. Tekan tombol di riwayat untuk melihat kejadian pada peta.</p>
            <p className="text-slate-700"><strong>Guncangan:</strong> kontur berwarna berasal dari produk USGS ShakeMap jika tersedia. Marker MMI berlabel wilayah berasal dari laporan BMKG. Keduanya bukan batas dampak pasti.</p>
            <p className="text-slate-700"><strong>Abu:</strong> garis oranye menunjukkan lintasan angin hasil model Open-Meteo. Panah menunjukkan arah abu yang diamati MAGMA jika tercatat.</p>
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
