"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getBmkgFeltEarthquakes,
  getBmkgRecentEarthquakes,
  getMagmaVolcanoHistory,
  getUsgsNearbyHistory,
  type BmkgFeltEarthquake,
  type MagmaPage,
  type MagmaVarReport,
  type MagmaVen,
} from "@/services/magma";
import { stripHtmlToText } from "@/lib/magmaHelpers";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

const NEARBY_KM = 150;

function todayWib() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

function formatDate(value?: string | null) {
  if (!value) return "Waktu tidak dicantumkan";
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00+07:00`
    : value.includes("T") ? value : value.replace(" ", "T") + "+07:00";
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
    hour: value.includes(":") ? "2-digit" : undefined,
    minute: value.includes(":") ? "2-digit" : undefined,
    timeZone: "Asia/Jakarta",
  }).format(parsed);
}

function items<T>(data?: T[] | MagmaPage<T>): T[] {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.data) ? data.data : [];
}

function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function EruptionRow({ eruption }: { eruption: MagmaVen }) {
  const [showObservation, setShowObservation] = useState(false);
  const startImpactEvent = useSuaraBumiStore((state) => state.startImpactEvent);
  const visual = typeof eruption.deskripsi === "string" ? eruption.deskripsi : eruption.deskripsi?.visual;
  const instrumental = typeof eruption.deskripsi === "string" ? null : eruption.deskripsi?.instrumental;
  const observation = visual ? stripHtmlToText(visual) : "";
  const direction = observation.match(/(?:ke arah|arah)\s+(timur laut|tenggara|barat daya|barat laut|timur|barat|utara|selatan)/i)?.[1]?.toLowerCase() ?? null;
  const bearings: Record<string, number> = { utara: 0, "timur laut": 45, timur: 90, tenggara: 135, selatan: 180, "barat daya": 225, barat: 270, "barat laut": 315 };
  const plume = observation.match(/(?:kolom abu[^.]{0,100}?)?(\d[\d.,]*)\s*m(?:eter)?\s*di atas puncak/i)?.[1];
  const plumeHeightM = plume ? Number(plume.replace(/[.,](?=\d{3}(?:\D|$))/g, "").replace(",", ".")) : null;
  return (
    <article className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        <div><p className="font-bold text-slate-900">{formatDate(eruption.iso_datetime ?? eruption.local_datetime)}</p>
          <p className="text-slate-600">{eruption.nama_gunung_api} · {eruption.tingkat_aktivitas ?? "Status tidak dicantumkan"}</p></div>
        <button type="button" onClick={() => setShowObservation(!showObservation)} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700">
          {showObservation ? "Tutup laporan" : "Baca laporan"}
        </button>
      </div>
      {Number.isFinite(eruption.latitude) && Number.isFinite(eruption.longitude) && (
        <button type="button" onClick={() => startImpactEvent({ kind: "eruption", id: eruption.id, latitude: eruption.latitude!, longitude: eruption.longitude!, time: eruption.iso_datetime ?? null, source: "MAGMA Indonesia, PVMBG", volcano: eruption.nama_gunung_api, elevationM: eruption.elevation ?? null, plumeHeightM: Number.isFinite(plumeHeightM) ? plumeHeightM : null, observedBearing: direction ? bearings[direction] : null, observedText: observation || null, recommendation: eruption.rekomendasi ? stripHtmlToText(eruption.rekomendasi) : null })} className="w-full rounded-xl bg-orange-700 px-3 py-2.5 text-center font-extrabold text-white hover:bg-orange-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700">Lihat pergerakan abu di peta →</button>
      )}
      <p className="text-slate-600">Durasi erupsi: tidak tersedia sebagai field terverifikasi.</p>
      {showObservation && <div className="space-y-1 rounded-lg bg-white p-2 text-slate-700">
        <p><strong>Pengamatan resmi:</strong> {visual ? stripHtmlToText(visual) : "Arah abu tidak dicantumkan."}</p>
        {instrumental && <p><strong>Catatan instrumen:</strong> {stripHtmlToText(instrumental)}</p>}
        <p className="text-amber-900">Estimasi lintasan tampil bila angin pada waktu dan ketinggian kejadian tersedia.</p>
      </div>}
    </article>
  );
}

function QuakeRow({ quake }: { quake: BmkgFeltEarthquake }) {
  const [showMap, setShowMap] = useState(false);
  const startImpactEvent = useSuaraBumiStore((state) => state.startImpactEvent);
  return (
    <article className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        <div><p className="font-bold text-slate-900">{formatDate(quake.datetime)}</p>
          <p className="text-slate-700">M{quake.magnitude.toFixed(1)} · kedalaman {quake.depth_km} km · {quake.region ?? "Wilayah tidak tersedia"}</p></div>
        {quake.shakemap_url ? <button type="button" onClick={() => setShowMap(!showMap)} className="shrink-0 rounded-lg bg-blue-700 px-2 py-1.5 font-bold text-white">{showMap ? "Tutup" : "ShakeMap"}</button>
          : <span className="shrink-0 rounded-lg bg-slate-200 px-2 py-1.5 text-slate-600">Peta belum ada</span>}
      </div>
      <button type="button" onClick={() => startImpactEvent({ kind: "earthquake", id: quake.id, latitude: quake.latitude, longitude: quake.longitude, time: quake.datetime, source: "BMKG", magnitude: quake.magnitude, feltMmi: quake.felt_mmi })} className="w-full rounded-xl bg-blue-700 px-3 py-2.5 text-center font-extrabold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Lihat guncangan di peta →</button>
      {quake.felt_mmi && <p className="text-slate-600">Laporan dirasakan: {quake.felt_mmi}</p>}
      {showMap && quake.shakemap_url && <figure className="space-y-1">
        <img src={quake.shakemap_url} alt={`Peta guncangan resmi BMKG untuk gempa ${quake.region ?? "ini"}`} loading="lazy" className="w-full rounded border border-slate-200" />
        <figcaption className="text-slate-600">Gambar ShakeMap resmi BMKG untuk kejadian ini; bukan layer kontur interaktif.</figcaption>
      </figure>}
    </article>
  );
}

export default function EventHistory({ kind, code, latitude, longitude }: {
  kind: "volcano" | "earthquake";
  code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}) {
  const startImpactEvent = useSuaraBumiStore((state) => state.startImpactEvent);
  const currentDate = useMemo(todayWib, []);
  const currentYear = Number(currentDate.slice(0, 4));
  const lastFilterDate = useMemo(() => new Date(Date.now() - 86400_000).toISOString().slice(0, 10), []);
  const [year, setYear] = useState(currentYear);
  const [startDate, setStartDate] = useState(`${currentYear}-01-01`);
  const [endDate, setEndDate] = useState(lastFilterDate);
  const [reportLimit, setReportLimit] = useState(8);
  const [eruptionLimit, setEruptionLimit] = useState(8);
  const [reportPage, setReportPage] = useState(1);
  const [eruptionPage, setEruptionPage] = useState(1);
  const [shakemapOnly, setShakemapOnly] = useState(false);
  const [usgsPage, setUsgsPage] = useState(1);
  const [usgsVisible, setUsgsVisible] = useState(20);
  const changeYear = (next: number) => {
    setYear(next);
    setStartDate(`${next}-01-01`);
    setEndDate(next === currentYear ? lastFilterDate : `${next}-12-31`);
    setReportLimit(8);
    setEruptionLimit(8);
    setReportPage(1);
    setEruptionPage(1);
    setUsgsPage(1);
    setUsgsVisible(20);
  };
  const validRange = startDate <= endDate && endDate <= lastFilterDate && (new Date(endDate).getTime() - new Date(startDate).getTime()) <= 366 * 86400_000;
  const reports = useQuery({
    queryKey: ["magma", "var-history", code, startDate, endDate, reportPage],
    queryFn: () => getMagmaVolcanoHistory<MagmaVarReport>("reports", code!, startDate, endDate, reportPage),
    enabled: kind === "volcano" && Boolean(code) && validRange,
    networkMode: "always", staleTime: 900_000, refetchInterval: 900_000, refetchOnReconnect: "always", retry: false,
  });
  const eruptions = useQuery({
    queryKey: ["magma", "ven-history", code, startDate, endDate, eruptionPage],
    queryFn: () => getMagmaVolcanoHistory<MagmaVen>("eruptions", code!, startDate, endDate, eruptionPage),
    enabled: kind === "volcano" && Boolean(code) && validRange,
    networkMode: "always", staleTime: 900_000, refetchInterval: 900_000, refetchOnReconnect: "always", retry: false,
  });
  const usgs = useQuery({
    queryKey: ["usgs", "earthquake-history", latitude, longitude, year, shakemapOnly, usgsPage],
    queryFn: () => getUsgsNearbyHistory(latitude!, longitude!, year, shakemapOnly, usgsPage),
    enabled: Number.isFinite(latitude) && Number.isFinite(longitude),
    staleTime: 900_000, retry: false,
  });
  const recent = useQuery({
    queryKey: ["suarabumi", "bmkg", "recent-earthquakes"], queryFn: getBmkgRecentEarthquakes,
    enabled: Number.isFinite(latitude) && Number.isFinite(longitude), staleTime: 300_000, retry: false,
  });
  const felt = useQuery({
    queryKey: ["suarabumi", "bmkg", "felt-earthquakes"], queryFn: getBmkgFeltEarthquakes,
    enabled: Number.isFinite(latitude) && Number.isFinite(longitude), staleTime: 300_000, retry: false,
  });
  const nearby = useMemo(() => {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
    const unique = new Map<string, BmkgFeltEarthquake>();
    for (const q of [...(recent.data?.data ?? []), ...(felt.data?.data ?? [])]) {
      if (distanceKm(latitude!, longitude!, q.latitude, q.longitude) <= NEARBY_KM) unique.set(q.id, q);
    }
    return [...unique.values()].sort((a, b) => (b.datetime ?? "").localeCompare(a.datetime ?? ""));
  }, [recent.data, felt.data, latitude, longitude]);
  const reportRows = items(reports.data?.data)
    .filter((report) => Boolean(report?.laporan_terakhir))
    .sort((a, b) => (b.laporan_terakhir.tanggal ?? "").localeCompare(a.laporan_terakhir.tanggal ?? ""));
  const eruptionRows = items(eruptions.data?.data)
    .filter((eruption) => Boolean(eruption?.id))
    .sort((a, b) => (b.iso_datetime ?? b.local_datetime ?? "").localeCompare(a.iso_datetime ?? a.local_datetime ?? ""));
  const reportPagination = !Array.isArray(reports.data?.data) ? reports.data?.data : null;
  const eruptionPagination = !Array.isArray(eruptions.data?.data) ? eruptions.data?.data : null;
  const reportLastPage = reportPagination?.last_page ?? reportPagination?.meta?.last_page ?? 1;
  const eruptionLastPage = eruptionPagination?.last_page ?? eruptionPagination?.meta?.last_page ?? 1;

  return <section id="riwayat-kejadian" className="rounded-xl bg-white p-3.5 space-y-3 shadow-sm">
    <h2 className="text-sm font-extrabold text-slate-900">Riwayat {kind === "volcano" ? "gunung terpilih" : "gempa sekitar titik"}</h2>
    {kind === "volcano" ? <>
      <div className="flex items-center gap-2 text-xs">
        <button type="button" onClick={() => changeYear(year - 1)} disabled={year <= 2000 || reports.isFetching || eruptions.isFetching} className="rounded-lg border border-slate-300 px-2 py-1 disabled:opacity-50">← Tahun sebelumnya</button>
        <strong>{year}</strong>
        {year < currentYear && <button type="button" onClick={() => changeYear(year + 1)} disabled={reports.isFetching || eruptions.isFetching} className="rounded-lg border border-slate-300 px-2 py-1 disabled:opacity-50">Tahun berikutnya →</button>}
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <label>Mulai<input aria-label="Tanggal mulai riwayat gunung" type="date" value={startDate} max={lastFilterDate} onChange={(event) => { setStartDate(event.target.value); setReportPage(1); setEruptionPage(1); }} className="mt-1 w-full rounded border border-slate-300 px-2 py-1" /></label>
        <label>Sampai<input aria-label="Tanggal akhir riwayat gunung" type="date" value={endDate} max={lastFilterDate} onChange={(event) => { setEndDate(event.target.value); setReportPage(1); setEruptionPage(1); }} className="mt-1 w-full rounded border border-slate-300 px-2 py-1" /></label>
      </div>
      {!validRange && <p className="text-xs text-amber-900">Rentang tanggal harus berurutan, sebelum hari ini UTC, dan paling lama 366 hari.</p>}
      <p className="text-[11px] text-slate-600">Filter riwayat MAGMA menerima tanggal sebelum hari ini UTC. Kejadian baru tersedia melalui feed terkini.</p>
      <p className="text-xs text-slate-600">MAGMA Indonesia, PVMBG · {startDate} sampai {endDate}. SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG. Riwayat tersedia sesuai cakupan API.</p>
      <div className="space-y-2"><h3 className="text-xs font-extrabold">Kegempaan vulkanik (laporan VAR)</h3>
        {reports.data && <p className="text-[11px] text-slate-600">Diambil {formatDate(reports.data.fetched_at)} · {reports.data.archive_kind === "seismic_daily" ? "Arsip lokal kegempaan 24 jam. Cakupan bisa tidak lengkap." : reports.data.stale ? "Data lama/arsip" : "Cache aktif"}</p>}
        {reports.isPending ? <p className="text-xs">Memuat riwayat…</p> : reports.isError ? <p className="text-xs text-amber-900">Riwayat VAR sedang tidak tersedia dari backend.</p> : reportRows.length === 0 ? <p className="text-xs text-slate-600">Tidak ada laporan dalam rentang ini.</p> :
          reportRows.slice(0, reportLimit).map((report, index) => <article key={`${report.laporan_terakhir.noticenumber ?? index}`} className="rounded-lg bg-slate-50 p-3 text-xs space-y-1">
            <p className="font-bold">{formatDate(report.laporan_terakhir.tanggal)}</p>
            {(report.laporan_terakhir.gempa?.deskripsi ?? []).map((line, i) => <p key={i}>{stripHtmlToText(line)}</p>)}
            <p className="text-slate-600">Laporan aktivitas, bukan daftar gempa individual; magnitudo dan peta MMI tidak tersedia.</p>
          </article>)}
        {reportRows.length > reportLimit && <button type="button" onClick={() => setReportLimit(reportLimit + 8)} className="text-xs font-bold text-blue-800 underline">Lihat 8 laporan lagi</button>}
        {reportLastPage > 1 && <div className="flex items-center gap-2 text-xs">
          <button type="button" disabled={reportPage <= 1 || reports.isFetching} onClick={() => { setReportPage(reportPage - 1); setReportLimit(8); }} className="rounded border px-2 py-1 disabled:opacity-50">Sebelumnya</button>
          <span>Halaman {reportPage} dari {reportLastPage}</span>
          <button type="button" disabled={reportPage >= reportLastPage || reports.isFetching} onClick={() => { setReportPage(reportPage + 1); setReportLimit(8); }} className="rounded border px-2 py-1 disabled:opacity-50">Berikutnya</button>
        </div>}
      </div>
      <div className="space-y-2"><h3 className="text-xs font-extrabold">Erupsi (laporan VEN)</h3>
        {eruptions.data && <p className="text-[11px] text-slate-600">Diambil {formatDate(eruptions.data.fetched_at)} · {eruptions.data.stale ? "Data lama/arsip" : "Cache aktif"}</p>}
        {eruptions.isPending ? <p className="text-xs">Memuat riwayat…</p> : eruptions.isError ? <p className="text-xs text-amber-900">Riwayat VEN sedang tidak tersedia dari backend.</p> : eruptionRows.length === 0 ? <p className="text-xs text-slate-600">Tidak ada erupsi dalam rentang ini.</p> : eruptionRows.slice(0, eruptionLimit).map((e) => <EruptionRow key={e.id} eruption={e} />)}
        {eruptionRows.length > eruptionLimit && <button type="button" onClick={() => setEruptionLimit(eruptionLimit + 8)} className="text-xs font-bold text-blue-800 underline">Lihat 8 erupsi lagi</button>}
        {eruptionLastPage > 1 && <div className="flex items-center gap-2 text-xs">
          <button type="button" disabled={eruptionPage <= 1 || eruptions.isFetching} onClick={() => { setEruptionPage(eruptionPage - 1); setEruptionLimit(8); }} className="rounded border px-2 py-1 disabled:opacity-50">Sebelumnya</button>
          <span>Halaman {eruptionPage} dari {eruptionLastPage}</span>
          <button type="button" disabled={eruptionPage >= eruptionLastPage || eruptions.isFetching} onClick={() => { setEruptionPage(eruptionPage + 1); setEruptionLimit(8); }} className="rounded border px-2 py-1 disabled:opacity-50">Berikutnya</button>
        </div>}
      </div>
      <div className="space-y-2"><h3 className="text-xs font-extrabold">Gempa regional sekitar gunung</h3>
        <p className="text-xs text-slate-600">Katalog USGS radius 100 km dan feed BMKG {NEARBY_KM} km. Kedekatan lokasi tidak membuktikan gempa vulkanik.</p>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={shakemapOnly} onChange={(event) => { setShakemapOnly(event.target.checked); setUsgsPage(1); setUsgsVisible(20); }} /> Hanya kejadian dengan produk ShakeMap</label>
        {usgs.data && <p className="text-[11px] text-slate-600">USGS diambil {formatDate(usgs.data.fetched_at)} · {usgs.data.stale ? "Data lama/arsip" : "Cache aktif"}</p>}
        {usgs.data?.data.events.slice(0, usgsVisible).map((event) => <article key={event.id} className="rounded-lg bg-slate-50 p-3 text-xs space-y-1">
          <p className="font-bold">{formatDate(event.time)} · M{event.magnitude?.toFixed(1) ?? "—"}</p>
          <p>{event.place ?? "Lokasi tidak tersedia"}</p>
          <button type="button" onClick={() => startImpactEvent({ kind: "earthquake", id: event.id, latitude: event.latitude, longitude: event.longitude, time: event.time, source: "USGS Earthquake Catalog", magnitude: event.magnitude })} className="w-full rounded-xl bg-blue-700 px-3 py-2.5 text-center font-extrabold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Lihat guncangan di peta →</button>
        </article>)}
        {usgs.data && usgs.data.data.events.length > usgsVisible && <button type="button" onClick={() => setUsgsVisible(usgsVisible + 20)} className="text-xs font-bold text-blue-800 underline">Lihat 20 gempa regional lagi</button>}
        {usgs.data && <div className="flex items-center gap-2 text-xs">
          <button type="button" disabled={usgsPage <= 1 || usgs.isFetching} onClick={() => { setUsgsPage(usgsPage - 1); setUsgsVisible(20); }} className="rounded border px-2 py-1 disabled:opacity-50">Sebelumnya</button>
          <span>Halaman {usgsPage}</span>
          <button type="button" disabled={usgs.data.data.count_returned < usgs.data.data.limit || usgs.isFetching || usgsPage >= 100} onClick={() => { setUsgsPage(usgsPage + 1); setUsgsVisible(20); }} className="rounded border px-2 py-1 disabled:opacity-50">Berikutnya</button>
        </div>}
        {usgs.isError && <p className="text-xs text-amber-900">Katalog USGS sedang tidak tersedia; feed BMKG terbaru ditampilkan bila ada.</p>}
        {nearby.map((quake) => <QuakeRow key={quake.id} quake={quake} />)}
        {!usgs.isPending && !usgs.data?.data.events.length && nearby.length === 0 && <p className="text-xs text-slate-600">Tidak ada kejadian yang tersedia dalam cakupan sumber ini.</p>}
      </div>
    </> : <>
      <div className="flex items-center gap-2 text-xs">
        <button type="button" onClick={() => changeYear(year - 1)} disabled={year <= 1900 || usgs.isFetching} className="rounded border px-2 py-1 disabled:opacity-50">← Tahun sebelumnya</button>
        <strong>{year}</strong>
        {year < currentYear && <button type="button" onClick={() => changeYear(year + 1)} disabled={usgs.isFetching} className="rounded border px-2 py-1 disabled:opacity-50">Tahun berikutnya →</button>}
      </div>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={shakemapOnly} onChange={(event) => { setShakemapOnly(event.target.checked); setUsgsPage(1); setUsgsVisible(20); }} /> Hanya kejadian dengan produk ShakeMap</label>
      <p className="text-xs text-slate-600">USGS Earthquake Catalog · radius 100 km dari titik terpilih · M≥3 · tahun {year}. Kedekatan lokasi tidak membuktikan sumber sesar yang sama.</p>
      {usgs.data && <p className="text-[11px] text-slate-600">Diambil {formatDate(usgs.data.fetched_at)} · {usgs.data.stale ? "Data lama/arsip" : "Cache aktif"} · {usgs.data.disclaimer}</p>}
      {usgs.isPending ? <p className="text-xs">Memuat katalog historis USGS…</p> : usgs.data ? <>
        {usgs.data.data.events.length === 0 && <p className="text-xs text-slate-600">Tidak ada kejadian dalam rentang ini.</p>}
        {usgs.data.data.events.slice(0, usgsVisible).map((event) => <article key={event.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
          <p className="font-bold">{formatDate(event.time)}</p>
          <p>M{typeof event.magnitude === "number" ? event.magnitude.toFixed(1) : "—"} · kedalaman {event.depth_km} km · {event.place ?? "Lokasi tidak tersedia"}</p>
          <p className="text-slate-600">USGS ID: {event.id}{event.has_shakemap ? " · Produk ShakeMap terdaftar" : ""}</p>
          <button type="button" onClick={() => startImpactEvent({ kind: "earthquake", id: event.id, latitude: event.latitude, longitude: event.longitude, time: event.time, source: "USGS Earthquake Catalog", magnitude: event.magnitude })} className="w-full rounded-xl bg-blue-700 px-3 py-2.5 text-center font-extrabold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Lihat guncangan di peta →</button>
        </article>)}
        {usgs.data.data.events.length > usgsVisible && <button type="button" onClick={() => setUsgsVisible(usgsVisible + 20)} className="text-xs font-bold text-blue-800 underline">Lihat 20 kejadian lagi</button>}
        <div className="flex items-center gap-2 text-xs">
          <button type="button" disabled={usgsPage <= 1 || usgs.isFetching} onClick={() => { setUsgsPage(usgsPage - 1); setUsgsVisible(20); }} className="rounded border px-2 py-1 disabled:opacity-50">Sebelumnya</button>
          <span>Halaman {usgsPage}</span>
          <button type="button" disabled={usgs.data.data.count_returned < usgs.data.data.limit || usgs.isFetching || usgsPage >= 100} onClick={() => { setUsgsPage(usgsPage + 1); setUsgsVisible(20); }} className="rounded border px-2 py-1 disabled:opacity-50">Berikutnya</button>
        </div>
        {usgs.data.data.count_returned >= usgs.data.data.limit && <p className="text-xs text-amber-900">Batas {usgs.data.data.limit} kejadian tercapai; hasil tahun ini mungkin belum lengkap.</p>}
      </> : <p className="text-xs text-amber-900">Katalog USGS tidak dapat dihubungi dari backend. Feed BMKG terbatas ditampilkan di bawah sebagai cadangan.</p>}
      <p className="text-xs text-slate-600">BMKG · masing-masing 15 entri terbaru/dirasakan dalam {NEARBY_KM} km. Gambar ShakeMap hanya untuk entri yang menyediakannya.</p>
      {(recent.data || felt.data) && <p className="text-[11px] text-slate-600">Diambil {formatDate(recent.data?.fetched_at ?? felt.data?.fetched_at)} · {recent.data?.stale || felt.data?.stale ? "Data lama/arsip" : "Cache aktif"} · SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi BMKG atau PVMBG.</p>}
      {recent.isPending || felt.isPending ? <p className="text-xs">Memuat riwayat…</p> : recent.isError && felt.isError ? <p className="text-xs text-amber-900">Feed BMKG sedang tidak tersedia.</p> : nearby.length === 0 ? <p className="text-xs text-slate-600">Tidak ada kejadian sekitar titik ini dalam feed yang tersedia.</p> : nearby.slice(0, 10).map((q) => <QuakeRow key={q.id} quake={q} />)}
    </>}
  </section>;
}
