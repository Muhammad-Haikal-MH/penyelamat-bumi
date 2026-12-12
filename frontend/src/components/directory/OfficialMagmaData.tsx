"use client";

import {
  useMagmaAviationQuery,
  useMagmaEarthquakesQuery,
  useMagmaEruptionsQuery,
  useMagmaReportsQuery,
  useMagmaStatusLevelsQuery,
  useMagmaVolcanoesQuery,
} from "@/hooks/useDisasterQueries";
import type { MagmaEnvelope } from "@/services/magma";
import { getBmkgFeltEarthquakes, getBmkgLatestEarthquake, getVolcanicWind } from "@/services/magma";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

type Section = "updates" | "volcanoes" | "earthquakes";

function timeWib(value?: string | null) {
  if (!value || Number.isNaN(Date.parse(value))) return "waktu tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function SourceLine({ result }: { result: MagmaEnvelope<unknown> }) {
  return (
    <p className="text-xs text-slate-600">
      {result.source} • Diambil {timeWib(result.fetched_at)} • {result.stale ? "Cache lama, bukan data terkini" : "Cache aktif"} • {result.disclaimer}
    </p>
  );
}

export default function OfficialMagmaData({
  section,
  includeMagma = true,
}: {
  section: Section;
  includeMagma?: boolean;
}) {
  // Info Terkini also needs the official volcano coordinates for its wind selector.
  const volcanoes = useMagmaVolcanoesQuery(section === "volcanoes" || section === "updates");
  const statusLevels = useMagmaStatusLevelsQuery(section === "volcanoes");
  const reports = useMagmaReportsQuery(section === "volcanoes");
  const eruptions = useMagmaEruptionsQuery(section === "updates");
  const aviation = useMagmaAviationQuery(section === "updates");
  const earthquakes = useMagmaEarthquakesQuery(includeMagma && section === "earthquakes");
  const bmkg = useQuery({
    queryKey: ["suarabumi", "bmkg", "felt-earthquakes"],
    queryFn: getBmkgFeltEarthquakes,
    enabled: section === "earthquakes",
    staleTime: 300_000,
    refetchInterval: 300_000,
    retry: false,
  });
  const latestBmkg = useQuery({
    queryKey: ["suarabumi", "bmkg", "latest-earthquake"],
    queryFn: getBmkgLatestEarthquake,
    enabled: section === "earthquakes",
    staleTime: 300_000,
    refetchInterval: 300_000,
    retry: false,
  });
  const selectNavTab = useSuaraBumiStore((state) => state.selectNavTab);
  const selectBmkgQuake = useSuaraBumiStore((state) => state.selectBmkgQuake);
  const windTargets = Array.isArray(volcanoes.data?.data) ? volcanoes.data.data : [];
  const [windCode, setWindCode] = useState("");
  const selectedWindVolcano = windTargets.find((item) => item.ga_code === windCode) ?? windTargets[0];
  const wind = useQuery({
    queryKey: ["suarabumi", "open-meteo", "volcanic-wind", selectedWindVolcano?.ga_code],
    queryFn: () => getVolcanicWind(selectedWindVolcano!.ga_lat_gapi, selectedWindVolcano!.ga_lon_gapi),
    enabled: section === "updates" && Boolean(selectedWindVolcano),
    staleTime: 900_000,
    refetchInterval: 900_000,
    retry: false,
  });

  const hasData = section === "volcanoes"
    ? Boolean(volcanoes.data || reports.data || statusLevels.data)
    : section === "earthquakes"
      ? Boolean((includeMagma && earthquakes.data) || latestBmkg.data || bmkg.data)
      : Boolean(eruptions.data || aviation.data);
  const loading = section === "volcanoes"
    ? volcanoes.isPending || reports.isPending || statusLevels.isPending
    : section === "earthquakes"
      ? (includeMagma && earthquakes.isPending) || latestBmkg.isPending || bmkg.isPending
      : eruptions.isPending || aviation.isPending;

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
      <h2 className="text-sm font-extrabold text-[#141920]">
        {section === "earthquakes" ? "Gempa dan ShakeMap resmi BMKG" : "Data resmi MAGMA Indonesia, PVMBG"}
      </h2>
      {!hasData && (
        <p className="text-sm text-slate-600">
          {loading ? "Memuat laporan resmi…" : "Laporan resmi belum tersedia. Data demo di bawah bukan laporan MAGMA terkini."}
        </p>
      )}

      {section === "volcanoes" && statusLevels.data && Array.isArray(statusLevels.data.data.latest) && (
        <div className="space-y-2">
          <SourceLine result={statusLevels.data} />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {statusLevels.data.data.latest.map((item) => (
              <div key={item.level} className="rounded-xl bg-[#f4f6f8] p-3 text-xs">
                <p className="font-extrabold">{item.status}</p>
                <p>{item.jumlah} gunung api</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === "volcanoes" && volcanoes.data && Array.isArray(volcanoes.data.data) && (
        <div className="space-y-2">
          <SourceLine result={volcanoes.data} />
          <p className="text-xs font-bold text-slate-700">{volcanoes.data.data.length} gunung api dalam daftar resmi. Menampilkan 8 level tertinggi.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[...volcanoes.data.data].sort((a, b) => b.ga_status - a.ga_status).slice(0, 8).map((v) => {
              const report = reports.data?.data.find((r) => r.gunung_api.code === v.ga_code);
              return (
                <div key={v.ga_code} className="rounded-xl bg-[#f4f6f8] p-3 text-xs space-y-1">
                  <p className="font-extrabold">{v.ga_nama_gapi} • Level {v.ga_status}</p>
                  <p>{v.ga_prov_gapi} • {v.ga_lat_gapi}, {v.ga_lon_gapi}</p>
                  <p>Level berlaku sejak: {v.since?.date ?? "tidak tersedia"}</p>
                  {report?.laporan_terakhir.rekomendasi && (
                    <details><summary className="font-bold cursor-pointer">Rekomendasi resmi ({report.laporan_terakhir.tanggal ?? "tanpa tanggal"})</summary><p className="mt-1 whitespace-pre-line">{report.laporan_terakhir.rekomendasi}</p></details>
                  )}
                  {Array.isArray(report?.laporan_terakhir.gempa?.deskripsi) && report.laporan_terakhir.gempa.deskripsi.length > 0 && (
                    <details><summary className="font-bold cursor-pointer">Aktivitas kegempaan vulkanik ({report.laporan_terakhir.tanggal ?? "tanpa tanggal"})</summary><ul className="mt-1 list-disc pl-4">{report.laporan_terakhir.gempa.deskripsi.map((line, index) => <li key={index}>{line}</li>)}</ul></details>
                  )}
                </div>
              );
            })}
          </div>
          {reports.data && <SourceLine result={reports.data} />}
        </div>
      )}

      {includeMagma && section === "earthquakes" && earthquakes.data && Array.isArray(earthquakes.data.data.data) && (
        <div className="space-y-2">
          <SourceLine result={earthquakes.data} />
          <p className="text-xs text-slate-600">Kajian gempa yang diterbitkan PVMBG; bukan katalog semua kejadian gempa.</p>
          {earthquakes.data.data.data.slice(0, 5).map((q) => (
            <div key={q.id} className="rounded-xl bg-[#f4f6f8] p-3 text-xs">
              <p className="font-extrabold">{q.judul}</p>
              <p>{q.local_datetime ? `${q.local_datetime} WIB` : "Waktu tidak tersedia"} • M {q.magnitude ?? "—"} • Kedalaman {q.kedalaman ?? "—"} km</p>
              <p>Koordinat: {q.latitude ?? "—"}, {q.longitude ?? "—"} • Potensi tsunami: {q.berpotensi_tsunami ? "Ya" : "Tidak dilaporkan"}</p>
            </div>
          ))}
        </div>
      )}

      {section === "earthquakes" && (
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
          <h3 className="text-xs font-extrabold">Gempa terbaru — BMKG</h3>
          {latestBmkg.data ? (
            <>
              <p className="text-xs text-slate-700">{latestBmkg.data.source} • Diambil {timeWib(latestBmkg.data.fetched_at)} • {latestBmkg.data.stale ? "Data lama/arsip, bukan data terkini" : "Feed terkini"} • {latestBmkg.data.disclaimer}</p>
              {latestBmkg.data.data.slice(0, 1).map((quake) => (
                <article key={quake.id} className="rounded-lg bg-white p-3 text-xs space-y-2">
                  <p className="font-extrabold">M{quake.magnitude.toFixed(1)} • kedalaman {quake.depth_km} km</p>
                  <p>{quake.date ?? "Tanggal tidak tersedia"} {quake.time ?? ""} • {quake.region ?? "Lokasi tidak tersedia"}</p>
                  <p>Koordinat: {quake.latitude}, {quake.longitude} • {quake.potential ?? "Potensi tidak tersedia"}</p>
                  <button type="button" className="font-bold text-blue-800 underline" onClick={() => selectBmkgQuake(quake)}>Buka detail di peta</button>
                  {quake.shakemap_url && (
                    <figure className="space-y-1">
                      <a href={quake.shakemap_url} target="_blank" rel="noreferrer" className="font-bold text-blue-800 underline">Buka ShakeMap resmi BMKG</a>
                      <img src={quake.shakemap_url} alt={`ShakeMap BMKG untuk gempa ${quake.region ?? "terbaru"}`} loading="lazy" className="max-h-72 w-auto rounded border border-slate-200" />
                    </figure>
                  )}
                </article>
              ))}
            </>
          ) : <p role={latestBmkg.isError ? "alert" : "status"} className="text-xs text-slate-700">{latestBmkg.isPending ? "Memuat feed BMKG…" : "Data gempa terbaru BMKG belum tersedia."}</p>}

          <h3 className="pt-2 text-xs font-extrabold">Gempa dirasakan — BMKG</h3>
          {bmkg.data ? (
            <>
              <p className="text-xs text-slate-700">{bmkg.data.source} • Diperbarui {timeWib(bmkg.data.fetched_at)} • {bmkg.data.stale ? "Data lama" : "Data terbaru"} • {bmkg.data.disclaimer}</p>
              {bmkg.data.data.slice(0, 5).map((quake) => (
                <article key={quake.id} className="rounded-lg bg-white p-3 text-xs space-y-1">
                  <p className="font-extrabold">M{quake.magnitude.toFixed(1)} • kedalaman {quake.depth_km} km</p>
                  <p>{quake.date ?? "Tanggal tidak tersedia"} {quake.time ?? ""} • {quake.region ?? "Lokasi tidak tersedia"}</p>
                  <p><strong>Wilayah dirasakan (MMI):</strong> {quake.felt_mmi ?? "Tidak ada rincian MMI"}</p>
                  <button type="button" className="font-bold text-blue-800 underline" onClick={() => selectBmkgQuake(quake)}>Buka detail di peta</button>
                  {quake.shakemap_url && <a href={quake.shakemap_url} target="_blank" rel="noreferrer" className="block font-bold text-blue-800 underline">Buka ShakeMap BMKG</a>}
                </article>
              ))}
            </>
          ) : <p role={bmkg.isError ? "alert" : "status"} className="text-xs text-slate-700">{bmkg.isPending ? "Memuat feed BMKG…" : "Data BMKG belum tersedia. Periksa koneksi backend."}</p>}
        </div>
      )}

      {section === "updates" && eruptions.data && Array.isArray(eruptions.data.data.data) && (
        <div className="space-y-2">
          <h3 className="text-xs font-extrabold">Laporan erupsi terbaru</h3>
          <SourceLine result={eruptions.data} />
          {eruptions.data.data.data.slice(0, 3).map((e) => (
            <div key={e.id} className="rounded-xl bg-[#f4f6f8] p-3 text-xs">
              <p className="font-extrabold">{e.nama_gunung_api} • {e.tingkat_aktivitas ?? "Level tidak tersedia"}</p>
              <p>{timeWib(e.iso_datetime)}</p>
              {e.rekomendasi && <p className="mt-1 whitespace-pre-line">Rekomendasi resmi: {e.rekomendasi}</p>}
            </div>
          ))}
        </div>
      )}

      {section === "updates" && aviation.data && Array.isArray(aviation.data.data.data) && (
        <div className="space-y-2">
          <h3 className="text-xs font-extrabold">VONA penerbangan terbaru</h3>
          <SourceLine result={aviation.data} />
          {aviation.data.data.data.slice(0, 3).map((v) => (
            <div key={v.uuid} className="rounded-xl bg-[#f4f6f8] p-3 text-xs">
              <p className="font-extrabold">{v.volcano} • Kode penerbangan {v.cu_code ?? "tidak tersedia"}</p>
              <p>{timeWib(v.issued_utc)}</p>
              {(v.description || v.vch_other) && <p>{v.description ?? v.vch_other}</p>}
            </div>
          ))}
        </div>
      )}

      {section === "updates" && selectedWindVolcano && (
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold">Prakiraan angin atmosfer</h3>
            <select aria-label="Pilih gunung api untuk data angin" className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs" value={windCode || selectedWindVolcano.ga_code} onChange={(event) => setWindCode(event.target.value)}>
              {windTargets.map((volcano) => <option key={volcano.ga_code} value={volcano.ga_code}>{volcano.ga_nama_gapi}</option>)}
            </select>
          </div>
          {wind.data ? (
            <>
              <p className="text-xs text-slate-700">{wind.data.source} • Diperbarui {timeWib(wind.data.fetched_at)} • {wind.data.stale ? "Data lama" : "Prakiraan terbaru"}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(wind.data.data.hourly[0]?.levels ?? []).map((level) => (
                  <div key={level.altitude_m} className="rounded-lg bg-white p-2 text-xs">
                    <p className="font-bold">{level.altitude_m === 10 ? "Permukaan" : `${level.altitude_m.toLocaleString("id-ID")} m dpl`}</p>
                    <p>{level.speed_kmh} km/jam ke arah {level.direction} ({level.direction_deg}°)</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-600">{wind.data.disclaimer} Tinggi tekanan adalah perkiraan ketinggian; data ini belum menghitung lintasan atau paparan abu.</p>
            </>
          ) : <p role={wind.isError ? "alert" : "status"} className="text-xs text-slate-700">{wind.isPending ? "Memuat prakiraan angin…" : wind.isError ? `Prakiraan angin gagal dimuat: ${wind.error instanceof Error ? wind.error.message : "backend atau Open-Meteo tidak merespons"}. Pastikan backend berjalan dan coba muat ulang.` : "Prakiraan angin belum tersedia."}</p>}
        </div>
      )}
      {section === "updates" && !selectedWindVolcano && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          Daftar koordinat gunung api MAGMA belum termuat. Pastikan backend berjalan di port 8000 dan konfigurasi MAGMA tersedia.
        </p>
      )}
    </section>
  );
}
