"use client";

import { useEffect, useState } from "react";
import { getRiskScenarios, requestRiskRoute, type RiskExitResult, type RiskRouteResult, type RiskScenarios } from "@/services/simulations";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

interface Preset {
  id: string;
  label: string;
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
}

const PRESETS: Record<string, Preset[]> = {
  cianjur: [
    { id: "cianjur-1", label: "Jl. Sukaluyu ke Jl. Cinangsi–Cibogo", origin: { lat: -6.8459, lng: 107.2058 }, destination: { lat: -6.7443, lng: 107.2158 } },
    { id: "cianjur-2", label: "Jl. Raya Ciranjang ke Jl. Desa Ciandam", origin: { lat: -6.8156, lng: 107.2452 }, destination: { lat: -6.7498, lng: 107.1704 } },
    { id: "cianjur-3", label: "Jl. Raya Cibeber ke Jl. Cinangsi–Cibogo", origin: { lat: -6.8636, lng: 107.2231 }, destination: { lat: -6.7295, lng: 107.2129 } },
    { id: "cianjur-4", label: "Jl. Martikolot ke Jl. Raya Cibeber", origin: { lat: -6.7892, lng: 107.1859 }, destination: { lat: -6.8777, lng: 107.2167 } },
  ],
};

const EXIT_ORIGINS: Record<string, { id: string; label: string; point: { lat: number; lng: number } }[]> = {
  cianjur: [
    { id: "exit-cugenang", label: "Cugenang (dekat episentrum)", point: { lat: -6.8105, lng: 107.0665 } },
    { id: "exit-cianjur-kota", label: "Cianjur kota", point: { lat: -6.8211, lng: 107.1397 } },
    { id: "exit-warungkondang", label: "Warungkondang", point: { lat: -6.8478, lng: 107.0928 } },
  ],
};

const OBSTACLE_LEVELS = [
  { id: "moderate", label: "Guncangan kuat (MMI ≥ VII)", beta: 15 },
  { id: "bridge", label: "Jembatan / jalan retak", beta: 35 },
  { id: "blocked", label: "Akses terputus berat", beta: 55 },
] as const;

export default function RiskRoutePanel() {
  const setRiskRoute = useSuaraBumiStore((s) => s.setRiskRoute);
  const [scenarios, setScenarios] = useState<RiskScenarios | null>(null);
  const [presetId, setPresetId] = useState("cianjur-1");
  const [beta, setBeta] = useState(35);
  const [result, setResult] = useState<RiskRouteResult | null>(null);
  const [exitId, setExitId] = useState("exit-cugenang");
  const [exitResult, setExitResult] = useState<RiskExitResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [autoLoaded, setAutoLoaded] = useState(false);

  useEffect(() => () => setRiskRoute(null), [setRiskRoute]);
  useEffect(() => {
    let live = true;
    getRiskScenarios().then((s) => live && setScenarios(s)).catch(() => live && setError("Skenario simulasi belum tersedia dari server."));
    return () => { live = false; };
  }, []);

  const area = scenarios?.areas[0];
  const event = scenarios?.events[0];
  const presets = area ? PRESETS[area.area_id] ?? [] : [];
  const preset = presets.find((p) => p.id === presetId) ?? presets[0];
  const exitOrigins = area ? EXIT_ORIGINS[area.area_id] ?? [] : [];
  const exitOrigin = exitOrigins.find((o) => o.id === exitId) ?? exitOrigins[0];

  useEffect(() => {
    if (autoLoaded || !area || !event || !preset) return;
    setAutoLoaded(true);
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, event, preset, autoLoaded]);

  async function runExit() {
    if (!area || !event || !exitOrigin) return;
    setBusy(true); setError(""); setResult(null); setExitResult(null); setRiskRoute(null);
    try {
      const route = await requestRiskRoute({
        area_id: area.area_id, event_id: event.event_id, origin: exitOrigin.point,
        beta, mode: "walk", route_kind: "exit", hazard_threshold_mmi: 7,
      });
      setExitResult(route); setRiskRoute(route);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    if (!area || !event || !preset) return;
    setBusy(true); setError(""); setResult(null); setExitResult(null); setRiskRoute(null);
    try {
      const route = await requestRiskRoute({
        area_id: area.area_id, event_id: event.event_id,
        origin: preset.origin, destination: preset.destination, beta, mode: "vehicle",
      });
      setResult(route); setRiskRoute(route);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const km = (m: number) => (m / 1000).toFixed(1);

  return (
    <section data-testid="risk-route-panel" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold">Rute pascagempa berbasis risiko</h3>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">SIMULASI</span>
      </div>
      <p className="text-xs text-slate-600">
        Membandingkan rute terpendek dengan rute Dijkstra yang menghindari intensitas guncangan tinggi (ShakeMap USGS) dan memperhitungkan jenis jalan serta jembatan.
      </p>

      {!scenarios && !error && <p className="text-xs text-slate-600">Memuat skenario…</p>}
      {scenarios && !area && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Belum ada jaringan jalan skenario di basis data.</p>}

      {area && event && preset && (
        <>
          <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
            Skenario: gempa M{event.magnitude} {event.title ?? event.event_id} ({event.event_time?.slice(0, 10)}). Data ShakeMap USGS dan jalan OpenStreetMap.
          </p>
          <p className="text-[11px] text-slate-500">
            Perjalanan contoh di bawah dipilih karena memperlihatkan perbedaan rute dengan jelas. Hasil rata-rata pada 120 pasangan titik acak ada di docs/evaluasi-routing.md; pada sebagian pasangan kedua rute sama.
          </p>
          <label className="block text-xs font-bold text-slate-700">
            Perjalanan
            <select value={preset.id} onChange={(e) => setPresetId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-xs font-medium">
              {presets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700">Simulasi jenis kendala</span>
            <div className="grid grid-cols-1 gap-1.5">
              {OBSTACLE_LEVELS.map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setBeta(lvl.beta)}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                    beta === lvl.beta
                      ? "border-emerald-600 bg-emerald-50 text-emerald-950"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{lvl.label}</span>
                  <span className="font-mono-tabular text-[11px] opacity-75">β={lvl.beta}</span>
                </button>
              ))}
            </div>
          </div>
          <label className="block text-xs font-bold text-slate-700">
            Bobot penghindaran kendala: {beta}
            <input type="range" min={0} max={60} step={5} value={beta} onChange={(e) => setBeta(Number(e.target.value))} className="mt-1 w-full" />
            <span className="block text-[11px] font-normal text-slate-500">Makin besar, rute makin menghindari zona kendala &amp; guncangan kuat.</span>
          </label>
          <div className="flex flex-wrap gap-3 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5"><i className="inline-block h-1.5 w-5 rounded bg-green-600" /> Hijau: Diperbolehkan</span>
            <span className="inline-flex items-center gap-1.5"><i className="inline-block h-0.5 w-5" style={{ borderTop: "3px dashed #dc2626" }} /> Merah putus-putus: Terkendala / Dilarang</span>
          </div>
          <button type="button" disabled={busy} onClick={run} className="rounded-lg bg-green-700 hover:bg-green-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-60 cursor-pointer">
            {busy ? "Menghitung rute…" : "Tampilkan rute hindari kendala (simulasi)"}
          </button>
        </>
      )}

      {error && <p role="status" className="text-xs text-amber-800">{error}</p>}

      {area && event && exitOrigin && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <h4 className="text-xs font-extrabold text-slate-800">Latihan keluar dari zona guncangan kuat</h4>
          <p className="text-[11px] text-slate-600">
            Mencari rute jalan kaki terdekat dari titik di dalam area MMI ≥ VII ke batas area di bawah ambang itu, memakai ShakeMap gempa historis yang sama.
          </p>
          <label className="block text-xs font-bold text-slate-700">
            Titik awal
            <select value={exitOrigin.id} onChange={(e) => setExitId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-xs font-medium">
              {exitOrigins.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          <button type="button" disabled={busy} onClick={runExit} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-60">
            {busy ? "Menghitung rute…" : "Cari rute keluar zona (simulasi)"}
          </button>
        </div>
      )}

      {exitResult && (
        <div role="status" className="space-y-2 text-xs">
          <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-950">
            <i className="inline-block h-1.5 w-5 rounded bg-green-600" />
            Jalur Hijau: Rute evakuasi diperbolehkan keluar zona kendala (Simulasi)
          </p>
          <p className="text-slate-700">
            Jarak ke batas zona: <strong>{km(exitResult.route.length_m)} km</strong> jalan kaki
            {exitResult.route.max_mmi !== null && <> • MMI tertinggi di jalur: <strong>{exitResult.route.max_mmi}</strong></>}
          </p>
          <a
            href={`https://www.openstreetmap.org/?mlat=${exitResult.exit_point[1]}&mlon=${exitResult.exit_point[0]}#map=16/${exitResult.exit_point[1]}/${exitResult.exit_point[0]}`}
            target="_blank" rel="noopener noreferrer"
            className="inline-block font-bold text-teal-700 underline"
          >
            Lihat titik batas di OpenStreetMap
          </a>
          <p className="rounded-lg bg-amber-50 p-2.5 text-amber-900">{exitResult.label}</p>
          <p className="text-[11px] text-slate-500">{exitResult.source}. {exitResult.disclaimer}</p>
        </div>
      )}

      {result && (
        <div role="status" className="space-y-2 text-xs">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="text-[11px] text-slate-500"><th className="py-1 font-semibold">Ukuran</th><th className="font-semibold text-red-700">Terkendala (Dilarang)</th><th className="font-semibold text-green-700">Diperbolehkan</th></tr>
            </thead>
            <tbody className="[&_td]:py-1 [&_tr]:border-t [&_tr]:border-slate-100">
              <tr><td>Panjang</td><td>{km(result.routes.shortest.length_m)} km</td><td>{km(result.routes.risk_aware.length_m)} km</td></tr>
              <tr><td>Indeks paparan (0–1)</td><td>{result.routes.shortest.exposure_index.toFixed(2)}</td><td>{result.routes.risk_aware.exposure_index.toFixed(2)}</td></tr>
              <tr><td>MMI rata-rata</td><td>{result.routes.shortest.mean_mmi ?? "-"}</td><td>{result.routes.risk_aware.mean_mmi ?? "-"}</td></tr>
              <tr><td>Jarak di MMI ≥ VII</td><td>{result.routes.shortest.km_mmi_ge_7} km</td><td>{result.routes.risk_aware.km_mmi_ge_7} km</td></tr>
              <tr><td>Jembatan/terowongan</td><td>{result.routes.shortest.bridges_or_tunnels}</td><td>{result.routes.risk_aware.bridges_or_tunnels}</td></tr>
            </tbody>
          </table>
          <p className="text-slate-700">
            Paparan kerawanan {result.comparison.exposure_reduction_pct !== null && result.comparison.exposure_reduction_pct >= 0 ? "turun" : "naik"}{" "}
            <strong>{result.comparison.exposure_reduction_pct === null ? "-" : `${Math.abs(result.comparison.exposure_reduction_pct)}%`}</strong>
            {" "}dengan tambahan jarak <strong>{result.comparison.length_increase_pct ?? "-"}%</strong>.
          </p>
          <p className="flex flex-wrap gap-3 text-[11px] text-slate-700 font-semibold">
            <span className="inline-flex items-center gap-1.5"><i className="inline-block h-1.5 w-5 rounded bg-green-600" /> Hijau: Jalur diperbolehkan</span>
            <span className="inline-flex items-center gap-1.5"><i className="inline-block h-0.5 w-5" style={{ borderTop: "3px dashed #dc2626" }} /> Merah putus-putus: Jalur terkendala (tidak diperbolehkan)</span>
          </p>
          <p className="rounded-lg bg-amber-50 p-2.5 text-amber-900">{result.label}</p>
          <p className="text-[11px] text-slate-500">{result.source}. {result.disclaimer}</p>
        </div>
      )}
    </section>
  );
}
