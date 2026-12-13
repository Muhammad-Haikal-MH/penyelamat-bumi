"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Activity,
  ArrowLeft,
  BellRing,
  Camera,
  Filter,
  Flame,
  MapPin,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  TrendingUp,
  Volume2,
} from "lucide-react";
import LstmForecastChart from "@/components/charts/LstmForecastChart";
import NewsUpdatesView from "@/components/directory/NewsUpdatesView";
import {
  TectonicQuakeSvg,
  VolcanoAnimatedSvg,
} from "@/components/icons/VolcanoAnimatedIcon";
import VirtualPresenter3D from "@/components/presenter/VirtualPresenter3D";
import { VOLCANO_LEVEL_META } from "@/data/mockGeohazard";
import {
  useBmkgFeltEarthquakesQuery,
  useBmkgRecentEarthquakesQuery,
  useMagmaCapFeedQuery,
  useMagmaEarthquakesQuery,
  useMagmaHelicordersQuery,
  useMagmaReportsQuery,
  useMagmaStatusLevelsQuery,
  useMagmaVisualsQuery,
  useMagmaVolcanoesQuery,
  useVolcanoesQuery,
} from "@/hooks/useDisasterQueries";
import {
  buildOfficialQuakeBroadcast,
  buildOfficialVolcanoBroadcast,
  deriveVolcanoSimCapability,
  formatWibDateTime,
  getLevelLabel,
  stripHtmlToText,
} from "@/lib/magmaHelpers";
import type { BmkgFeltEarthquake } from "@/services/magma";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";
import { VolcanoLevel } from "@/types/disaster";

type VolcanoActivityFilter = "all" | "eruption" | "quake" | "calm";
type QuakeSourceFilter = "all" | "bmkg" | "magma";

interface UnifiedTectonicQuake {
  id: string;
  sourceKind: "bmkg" | "magma";
  sourceLabel: string;
  title: string;
  locationText: string;
  timeLabel: string;
  sortMs: number;
  magnitude: number | null;
  depthKm: number | null;
  tsunamiPotential: boolean;
  tsunamiLabel: string;
  summary: string;
  feltMmi?: string | null;
  coords: [number, number] | null;
  bmkgRaw?: BmkgFeltEarthquake;
  broadcastSentences: string[];
}

export default function DirectoryPortal() {
  const [dirTab, setDirTab] = useState<"volcanoes" | "earthquakes" | "demo">(
    "volcanoes"
  );
  const [volcanoFilter, setVolcanoFilter] = useState<number | "all">("all");
  const [volcanoActivityFilter, setVolcanoActivityFilter] =
    useState<VolcanoActivityFilter>("all");
  const [volcanoQuery, setVolcanoQuery] = useState("");

  const [quakeQuery, setQuakeQuery] = useState("");
  const [quakeSourceFilter, setQuakeSourceFilter] =
    useState<QuakeSourceFilter>("all");
  const [quakeMinMag5, setQuakeMinMag5] = useState(false);
  const [quakeTsunamiOnly, setQuakeTsunamiOnly] = useState(false);

  const [customPresenter, setCustomPresenter] = useState<{
    heading: string;
    sub: string;
    sentences: string[];
  } | null>(null);

  const activeNavTab = useSuaraBumiStore((s) => s.activeNavTab);
  const selectNavTab = useSuaraBumiStore((s) => s.selectNavTab);
  const selectedVolcanoId = useSuaraBumiStore((s) => s.selectedVolcanoId);
  const setSelectedVolcanoId = useSuaraBumiStore((s) => s.setSelectedVolcanoId);
  const selectedOfficialVolcanoCode = useSuaraBumiStore(
    (s) => s.selectedOfficialVolcanoCode
  );
  const selectOfficialVolcano = useSuaraBumiStore((s) => s.selectOfficialVolcano);
  const selectOfficialQuake = useSuaraBumiStore((s) => s.selectOfficialQuake);
  const selectBmkgQuake = useSuaraBumiStore((s) => s.selectBmkgQuake);
  const startEarthquakeSimulation = useSuaraBumiStore(
    (s) => s.startEarthquakeSimulation
  );

  const isOverlayOpen =
    activeNavTab === "updates" || activeNavTab === "directory";

  const { data: demoVolcanoData } = useVolcanoesQuery();
  const { data: capFeed } = useMagmaCapFeedQuery();
  const { data: officialVolcanoes } = useMagmaVolcanoesQuery(isOverlayOpen);
  const { data: statusLevels } = useMagmaStatusLevelsQuery(
    isOverlayOpen && activeNavTab === "directory" && dirTab === "volcanoes"
  );
  const { data: officialReports } = useMagmaReportsQuery(
    isOverlayOpen && activeNavTab === "directory" && dirTab === "volcanoes"
  );
  const { data: officialEarthquakes } = useMagmaEarthquakesQuery(
    isOverlayOpen && activeNavTab === "directory" && dirTab === "earthquakes"
  );
  const { data: bmkgFelt } = useBmkgFeltEarthquakesQuery(
    isOverlayOpen && activeNavTab === "directory" && dirTab === "earthquakes"
  );
  const { data: bmkgRecent } = useBmkgRecentEarthquakesQuery(
    isOverlayOpen && activeNavTab === "directory" && dirTab === "earthquakes"
  );
  const { data: officialVisuals } = useMagmaVisualsQuery(
    isOverlayOpen && activeNavTab === "directory" && dirTab === "volcanoes"
  );
  const { data: officialHelicorders } = useMagmaHelicordersQuery(
    isOverlayOpen && activeNavTab === "directory" && dirTab === "volcanoes"
  );

  const volcanoes = useMemo(
    () => officialVolcanoes?.data ?? [],
    [officialVolcanoes]
  );
  const reportsList = useMemo(
    () => officialReports?.data ?? [],
    [officialReports]
  );
  const quakesList = useMemo(
    () => officialEarthquakes?.data?.data ?? [],
    [officialEarthquakes]
  );

  const enrichedVolcanoes = useMemo(() => {
    return volcanoes.map((v) => {
      const report = reportsList.find((r) => r.gunung_api.code === v.ga_code);
      const cap = deriveVolcanoSimCapability(v, report);
      const hasEruptionOrVona =
        cap.capability === "eruption" ||
        cap.capability === "both" ||
        Boolean(v.has_vona);
      const hasVolcanicQuake =
        cap.capability === "quake" || cap.capability === "both";
      return {
        volcano: v,
        report,
        cap,
        hasEruptionOrVona,
        hasVolcanicQuake,
      };
    });
  }, [volcanoes, reportsList]);

  const filteredVolcanoes = useMemo(() => {
    const q = volcanoQuery.trim().toLowerCase();
    return [...enrichedVolcanoes]
      .filter((item) =>
        volcanoFilter === "all" ? true : item.volcano.ga_status === volcanoFilter
      )
      .filter((item) => {
        if (volcanoActivityFilter === "eruption") return item.hasEruptionOrVona;
        if (volcanoActivityFilter === "quake") return item.hasVolcanicQuake;
        if (volcanoActivityFilter === "calm") {
          return !item.hasEruptionOrVona && !item.hasVolcanicQuake;
        }
        return true;
      })
      .filter((item) => {
        if (!q) return true;
        const v = item.volcano;
        return (
          v.ga_nama_gapi.toLowerCase().includes(q) ||
          v.ga_prov_gapi.toLowerCase().includes(q) ||
          (v.ga_kab_gapi ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (b.volcano.ga_status !== a.volcano.ga_status) {
          return b.volcano.ga_status - a.volcano.ga_status;
        }
        const aScore = (a.hasEruptionOrVona ? 2 : 0) + (a.hasVolcanicQuake ? 1 : 0);
        const bScore = (b.hasEruptionOrVona ? 2 : 0) + (b.hasVolcanicQuake ? 1 : 0);
        if (bScore !== aScore) return bScore - aScore;
        return a.volcano.ga_nama_gapi.localeCompare(b.volcano.ga_nama_gapi, "id");
      });
  }, [enrichedVolcanoes, volcanoFilter, volcanoActivityFilter, volcanoQuery]);

  const unifiedQuakes = useMemo<UnifiedTectonicQuake[]>(() => {
    const items: UnifiedTectonicQuake[] = [];
    const seenBmkgKeys = new Set<string>();

    const addBmkg = (b: BmkgFeltEarthquake, prefix: string) => {
      const dedupKey = `${b.time ?? ""}-${b.magnitude}-${b.latitude}-${b.longitude}`;
      if (seenBmkgKeys.has(dedupKey)) return;
      seenBmkgKeys.add(dedupKey);

      const tsunamiPotential = Boolean(
        b.potential && /berpotensi\s+tsunami/i.test(b.potential) && !/tidak/i.test(b.potential)
      );
      const regionTitle = b.region ?? "Gempa Tektonik BMKG";
      const rawTime = b.datetime ?? b.time;
      const timeLabel = rawTime ? formatWibDateTime(rawTime) : "Waktu tidak tersedia";

      items.push({
        id: `bmkg-${prefix}-${b.id}`,
        sourceKind: "bmkg",
        sourceLabel: "BMKG Real-time",
        title: regionTitle,
        locationText: regionTitle,
        timeLabel,
        sortMs: rawTime ? Date.parse(rawTime) || 0 : 0,
        magnitude: Number.isFinite(b.magnitude) ? b.magnitude : null,
        depthKm: Number.isFinite(b.depth_km) ? b.depth_km : null,
        tsunamiPotential,
        tsunamiLabel: b.potential ?? "Tidak berpotensi tsunami",
        summary: b.felt_mmi
          ? `Wilayah dirasakan (MMI): ${b.felt_mmi}`
          : "Data gempa tektonik resmi dari BMKG.",
        feltMmi: b.felt_mmi ?? null,
        coords:
          Number.isFinite(b.longitude) && Number.isFinite(b.latitude)
            ? [b.longitude, b.latitude]
            : null,
        bmkgRaw: b,
        broadcastSentences: [
          `Informasi gempa tektonik BMKG di ${regionTitle}.`,
          `Kekuatan gempa magnitudo ${b.magnitude?.toFixed(1) ?? "tidak tersedia"} dengan kedalaman ${b.depth_km ?? "tidak tersedia"} kilometer.`,
          b.felt_mmi ? `Guncangan dirasakan pada skala ${b.felt_mmi}.` : b.potential ?? "",
        ].filter(Boolean),
      });
    };

    for (const b of bmkgRecent?.data ?? []) addBmkg(b, "recent");
    for (const b of bmkgFelt?.data ?? []) addBmkg(b, "felt");

    for (const q of quakesList) {
      const timeLabel = q.local_datetime
        ? `${q.local_datetime} ${q.time_zone ?? "WIB"}`
        : "Waktu tidak tersedia";
      items.push({
        id: `magma-${q.id}`,
        sourceKind: "magma",
        sourceLabel: "MAGMA PVMBG",
        title: q.judul,
        locationText: q.kota_terdekat ?? q.lokasi ?? "Indonesia",
        timeLabel,
        sortMs: q.local_datetime ? Date.parse(q.local_datetime) || 0 : 0,
        magnitude: Number.isFinite(q.magnitude) ? q.magnitude! : null,
        depthKm: Number.isFinite(q.kedalaman) ? q.kedalaman! : null,
        tsunamiPotential: Boolean(q.berpotensi_tsunami),
        tsunamiLabel: q.berpotensi_tsunami
          ? "Berpotensi Tsunami"
          : "Tidak Berpotensi Tsunami",
        summary: stripHtmlToText(q.deskripsi ?? "") || "Kajian geologi gempa bumi PVMBG.",
        feltMmi: q.intensitas ?? null,
        coords:
          Number.isFinite(q.longitude) && Number.isFinite(q.latitude)
            ? [q.longitude!, q.latitude!]
            : null,
        broadcastSentences: buildOfficialQuakeBroadcast(q),
      });
    }

    return items.sort((a, b) => b.sortMs - a.sortMs);
  }, [bmkgRecent, bmkgFelt, quakesList]);

  const filteredQuakes = useMemo(() => {
    const q = quakeQuery.trim().toLowerCase();
    return unifiedQuakes.filter((item) => {
      if (quakeSourceFilter !== "all" && item.sourceKind !== quakeSourceFilter) {
        return false;
      }
      if (quakeMinMag5 && (item.magnitude ?? 0) < 5) {
        return false;
      }
      if (quakeTsunamiOnly && !item.tsunamiPotential) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.locationText} ${item.summary} ${item.feltMmi ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedQuakes, quakeQuery, quakeSourceFilter, quakeMinMag5, quakeTsunamiOnly]);

  const quakeStats = useMemo(() => {
    return {
      total: unifiedQuakes.length,
      bmkg: unifiedQuakes.filter((q) => q.sourceKind === "bmkg").length,
      mag5: unifiedQuakes.filter((q) => (q.magnitude ?? 0) >= 5).length,
      magma: unifiedQuakes.filter((q) => q.sourceKind === "magma").length,
    };
  }, [unifiedQuakes]);

  const activeDemoVolcano = useMemo(
    () =>
      demoVolcanoData.volcanoes.find((v) => v.id === selectedVolcanoId) ??
      demoVolcanoData.volcanoes[0],
    [demoVolcanoData.volcanoes, selectedVolcanoId]
  );

  const presenterData = useMemo(() => {
    if (customPresenter) return customPresenter;

    if (activeNavTab === "updates") {
      const latestEntry = capFeed?.data?.entries?.[0];
      if (latestEntry?.title) {
        return {
          heading: "Buletin Info Terkini MAGMA",
          sub: capFeed?.stale
            ? "Arsip cache laporan resmi PVMBG"
            : "Laporan resmi terbaru MAGMA Indonesia, PVMBG",
          sentences: [
            "Selamat datang di Info Terkini SuaraBumi bersumber dari MAGMA Indonesia PVMBG.",
            latestEntry.title,
            latestEntry.summary ??
              "Pilih salah satu berita di sebelah kiri untuk mendengarkan ringkasan laporan resminya.",
          ],
        };
      }
      return {
        heading: "Buletin Info Terkini SuaraBumi",
        sub: "Ringkasan berita kebencanaan resmi MAGMA Indonesia, PVMBG",
        sentences: [
          "Selamat datang di Info Terkini SuaraBumi.",
          "Pilih tab Gunung Api dan Erupsi, Gempa Bumi, atau Laporan Khusus lalu klik Bacakan untuk mendengarkan ringkasannya.",
        ],
      };
    }

    if (dirTab === "volcanoes" && volcanoes.length > 0) {
      const picked =
        volcanoes.find((v) => v.ga_code === selectedOfficialVolcanoCode) ??
        [...volcanoes].sort((a, b) => b.ga_status - a.ga_status)[0];
      const report = reportsList.find((r) => r.gunung_api.code === picked.ga_code);
      return {
        heading: `Gunung ${picked.ga_nama_gapi}`,
        sub: `Level ${picked.ga_status} ${getLevelLabel(picked.ga_status)} • MAGMA Indonesia, PVMBG`,
        sentences: buildOfficialVolcanoBroadcast(picked, report),
      };
    }

    if (dirTab === "earthquakes" && unifiedQuakes.length > 0) {
      const q = unifiedQuakes[0];
      return {
        heading: q.title,
        sub: `Gempa Tektonik (${q.sourceLabel}) • M${q.magnitude?.toFixed(1) ?? "—"}`,
        sentences: q.broadcastSentences,
      };
    }

    return {
      heading: `Simulasi Demo: ${activeDemoVolcano.name}`,
      sub: `Skenario Riset LSTM & Sebaran Abu (Bukan Data Resmi MAGMA)`,
      sentences: activeDemoVolcano.broadcastScript,
    };
  }, [
    customPresenter,
    activeNavTab,
    capFeed,
    dirTab,
    volcanoes,
    selectedOfficialVolcanoCode,
    reportsList,
    unifiedQuakes,
    activeDemoVolcano,
  ]);

  if (!isOverlayOpen) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      aria-label="Pusat Informasi Terkini dan Data Gunung Api serta Gempa Tektonik"
      className="fixed inset-0 z-20 bg-[#f4f6f8] text-[#141920] pt-[122px] lg:pt-[76px] pb-[64px] overflow-y-auto"
    >
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-4 space-y-5">
        {/* Top Portal Header */}
        <div className="bg-white rounded-2xl border border-slate-200 px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#141920] flex items-center gap-2">
              {activeNavTab === "updates" ? (
                <>
                  <BellRing className="w-5 h-5 text-[#c2410c] shrink-0" />
                  <span>Info Terkini Kebencanaan</span>
                </>
              ) : (
                <>
                  <Flame className="w-5 h-5 text-[#c2410c] shrink-0" />
                  <span>Pusat Data Gunung Api & Gempa Tektonik</span>
                </>
              )}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {activeNavTab === "updates"
                ? "Berita dan peringatan resmi dari MAGMA Indonesia, PVMBG disajikan rapi dalam linimasa kronologis."
                : "Pantau status gunung api (erupsi & kegempaan vulkanik) serta kejadian gempa tektonik dari BMKG dan PVMBG."}
            </p>
          </div>

          <button
            type="button"
            data-primary-action="true"
            onClick={() => {
              setCustomPresenter(null);
              selectNavTab("map");
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors shrink-0 self-start sm:self-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Peta</span>
          </button>
        </div>

        {/* 2-Column Layout: Virtual Presenter ALWAYS first on mobile & sticky right on desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 lg:order-2 lg:sticky lg:top-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#141920] flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-[#c2410c] shrink-0" />
                  <span className="truncate">{presenterData.heading}</span>
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">{presenterData.sub}</p>
              </div>
              <VirtualPresenter3D
                sentences={presenterData.sentences}
                contextLabel={presenterData.heading}
              />
            </div>
          </aside>

          <div className="lg:col-span-8 lg:order-1 space-y-4">
            {activeNavTab === "updates" && (
              <NewsUpdatesView
                onSelectPresenterScript={(heading, sub, sentences) =>
                  setCustomPresenter({ heading, sub, sentences })
                }
              />
            )}

            {activeNavTab === "directory" && (
              <>
                {/* Segmented Tabs + Single Attribution Banner */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div
                    role="tablist"
                    aria-label="Kategori Data Kebencanaan"
                    className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 w-full sm:w-auto"
                  >
                    <button
                      role="tab"
                      aria-selected={dirTab === "volcanoes"}
                      type="button"
                      onClick={() => {
                        setCustomPresenter(null);
                        setDirTab("volcanoes");
                      }}
                      className={`inline-flex items-center justify-center gap-2 py-2 px-3.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                        dirTab === "volcanoes"
                          ? "bg-[#141920] text-white"
                          : "text-slate-700 hover:bg-white/80"
                      }`}
                    >
                      <Flame className="w-4 h-4" />
                      <span>Gunung Api & Erupsi</span>
                    </button>
                    <button
                      role="tab"
                      aria-selected={dirTab === "earthquakes"}
                      type="button"
                      onClick={() => {
                        setCustomPresenter(null);
                        setDirTab("earthquakes");
                      }}
                      className={`inline-flex items-center justify-center gap-2 py-2 px-3.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                        dirTab === "earthquakes"
                          ? "bg-[#141920] text-white"
                          : "text-slate-700 hover:bg-white/80"
                      }`}
                    >
                      <Activity className="w-4 h-4" />
                      <span>Gempa Tektonik</span>
                    </button>
                    <button
                      role="tab"
                      aria-selected={dirTab === "demo"}
                      type="button"
                      onClick={() => {
                        setCustomPresenter(null);
                        setDirTab("demo");
                      }}
                      className={`inline-flex items-center justify-center gap-2 py-2 px-3.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                        dirTab === "demo"
                          ? "bg-[#c2410c] text-white"
                          : "text-slate-700 hover:bg-white/80"
                      }`}
                    >
                      <TrendingUp className="w-4 h-4" />
                      <span>Simulasi Riset (Demo)</span>
                    </button>
                  </div>

                  {dirTab !== "demo" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                      <p>
                        Sumber:{" "}
                        <strong className="text-slate-900">
                          {dirTab === "volcanoes"
                            ? "MAGMA Indonesia, PVMBG"
                            : "BMKG & MAGMA Indonesia, PVMBG"}
                        </strong>{" "}
                        •{" "}
                        {dirTab === "volcanoes"
                          ? officialVolcanoes
                            ? `${
                                officialVolcanoes.stale
                                  ? "Data lama (arsip cache)"
                                  : `Diperbarui ${formatWibDateTime(officialVolcanoes.fetched_at)}`
                              }`
                            : "Memuat data gunung api..."
                          : bmkgRecent || officialEarthquakes
                            ? `Diperbarui ${formatWibDateTime(
                                bmkgRecent?.fetched_at ?? officialEarthquakes?.fetched_at
                              )}`
                            : "Memuat data gempa tektonik..."}
                      </p>
                      <p>SuaraBumi bukan kanal peringatan resmi pemerintah.</p>
                    </div>
                  )}
                </div>

                {/* SUB-TAB 1: GUNUNG API & ERUPSI */}
                {dirTab === "volcanoes" && (
                  <div className="space-y-4">
                    {/* 4 Summary KPI Cards (1-click level filters) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[4, 3, 2, 1].map((lvl) => {
                        const meta = VOLCANO_LEVEL_META[lvl as VolcanoLevel];
                        const countFromSummary = statusLevels?.data?.latest?.find(
                          (s) => s.level === lvl
                        )?.jumlah;
                        const count =
                          countFromSummary ??
                          volcanoes.filter((v) => v.ga_status === lvl).length;
                        const isActive = volcanoFilter === lvl;

                        return (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() =>
                              setVolcanoFilter(isActive ? "all" : lvl)
                            }
                            className={`text-left rounded-2xl border p-3 transition-colors cursor-pointer ${
                              isActive
                                ? "bg-[#141920] text-white border-[#141920]"
                                : "bg-white text-[#141920] border-slate-200 hover:border-slate-300"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold">
                                Level {lvl} · {meta.label}
                              </span>
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: meta.color }}
                              />
                            </div>
                            <div className="text-2xl font-extrabold font-mono-tabular mt-1">
                              {count}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* 2-Column Filter + List */}
                    <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 items-start">
                      <aside
                        aria-label="Filter Data Gunung Api"
                        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 lg:sticky lg:top-4"
                      >
                        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                          <Filter className="w-4 h-4 text-[#c2410c]" />
                          <h2 className="text-sm font-extrabold text-[#141920]">
                            Filter Gunung Api
                          </h2>
                        </div>

                        <div>
                          <label
                            htmlFor="dir-volcano-search"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Cari Gunung / Provinsi
                          </label>
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              id="dir-volcano-search"
                              type="text"
                              value={volcanoQuery}
                              onChange={(e) => setVolcanoQuery(e.target.value)}
                              placeholder="Contoh: Semeru, Bali..."
                              className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#f4f6f8] border border-slate-200 text-xs text-[#141920] focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="dir-volcano-activity"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Kondisi Aktivitas
                          </label>
                          <select
                            id="dir-volcano-activity"
                            value={volcanoActivityFilter}
                            onChange={(e) =>
                              setVolcanoActivityFilter(
                                e.target.value as VolcanoActivityFilter
                              )
                            }
                            className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                          >
                            <option value="all">Semua Kondisi</option>
                            <option value="eruption">Ada Erupsi / VONA</option>
                            <option value="quake">Ada Gempa Vulkanik</option>
                            <option value="calm">Asap / Tenang</option>
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setVolcanoFilter("all");
                            setVolcanoActivityFilter("all");
                            setVolcanoQuery("");
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Set Ulang Filter</span>
                        </button>
                      </aside>

                      <div className="space-y-3">
                        {volcanoes.length === 0 ? (
                          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
                            Data resmi gunung api MAGMA belum tersedia. Periksa koneksi backend dan muat ulang untuk melihat laporan resmi.
                          </div>
                        ) : filteredVolcanoes.length === 0 ? (
                          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
                            Tidak ada gunung api yang cocok dengan filter saat ini.
                          </div>
                        ) : (
                          filteredVolcanoes.map(
                            ({
                              volcano: v,
                              report,
                              cap,
                              hasEruptionOrVona,
                              hasVolcanicQuake,
                            }) => {
                              const level = ([1, 2, 3, 4].includes(v.ga_status)
                                ? v.ga_status
                                : 1) as VolcanoLevel;
                              const meta = VOLCANO_LEVEL_META[level];
                              const visualItem = officialVisuals?.data?.data?.data?.find(
                                (vis) =>
                                  vis.volcano_code === v.ga_code && vis.urls?.length
                              );
                              const heliItem = officialHelicorders?.data?.data?.data?.find(
                                (h) =>
                                  h.volcano_code === v.ga_code && h.preview?.url
                              );
                              const visualDesc = stripHtmlToText(
                                report?.laporan_terakhir?.visual?.deskripsi ?? ""
                              );
                              const recText = stripHtmlToText(
                                report?.laporan_terakhir?.rekomendasi ?? ""
                              );

                              return (
                                <article
                                  key={v.ga_code}
                                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <VolcanoAnimatedSvg level={level} size={40} />
                                      <div className="min-w-0">
                                        <h2 className="text-base font-extrabold text-[#141920] truncate">
                                          Gunung {v.ga_nama_gapi}
                                        </h2>
                                        <p className="text-xs text-slate-600">
                                          {v.ga_prov_gapi}
                                          {v.ga_elev_gapi
                                            ? ` • ${v.ga_elev_gapi.toLocaleString("id-ID")} mdpl`
                                            : ""}
                                        </p>
                                      </div>
                                    </div>

                                    <span
                                      style={{
                                        backgroundColor: meta.color,
                                        color: level === 2 ? "#141920" : "#ffffff",
                                      }}
                                      className="px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0"
                                    >
                                      Lv {level} {meta.label}
                                    </span>
                                  </div>

                                  {/* 2 Indikator Kondisi Aktual: Permukaan/Abu vs Kegempaan Vulkanik */}
                                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                                    <span
                                      className={`px-2.5 py-1 rounded-lg font-bold ${
                                        hasEruptionOrVona
                                          ? "bg-orange-100 text-orange-900"
                                          : "bg-slate-100 text-slate-700"
                                      }`}
                                    >
                                      Erupsi/Abu:{" "}
                                      {v.has_vona
                                        ? "VONA Aktif"
                                        : hasEruptionOrVona
                                          ? "Tercatat"
                                          : "Tenang"}
                                    </span>
                                    <span
                                      className={`px-2.5 py-1 rounded-lg font-bold ${
                                        hasVolcanicQuake
                                          ? "bg-amber-100 text-amber-900"
                                          : "bg-slate-100 text-slate-700"
                                      }`}
                                    >
                                      Gempa Vulkanik:{" "}
                                      {hasVolcanicQuake ? "Tercatat" : "Tenang"}
                                    </span>
                                  </div>

                                  {visualDesc && (
                                    <p className="text-xs sm:text-sm text-slate-700 line-clamp-2 leading-relaxed">
                                      {visualDesc}
                                    </p>
                                  )}

                                  {recText && (
                                    <p className="text-xs text-slate-600 line-clamp-2">
                                      <strong className="text-slate-900">
                                        Rekomendasi PVMBG:
                                      </strong>{" "}
                                      {recText}
                                    </p>
                                  )}

                                  {(visualItem?.urls?.[0] || heliItem?.preview?.url) && (
                                    <details className="pt-2 border-t border-slate-100 text-xs">
                                      <summary className="font-bold cursor-pointer inline-flex items-center gap-1.5 text-[#c2410c]">
                                        <Camera className="w-3.5 h-3.5" />
                                        <span>Lihat CCTV & Seismogram</span>
                                      </summary>
                                      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        {visualItem?.urls?.[0] && (
                                          <img
                                            src={visualItem.urls[0]}
                                            alt={`CCTV Gunung ${v.ga_nama_gapi}`}
                                            loading="lazy"
                                            className="w-full h-36 object-cover rounded-xl"
                                          />
                                        )}
                                        {heliItem?.preview?.url && (
                                          <img
                                            src={heliItem.preview.url}
                                            alt={`Helicorder Gunung ${v.ga_nama_gapi}`}
                                            loading="lazy"
                                            className="w-full h-36 object-contain bg-slate-50 rounded-xl"
                                          />
                                        )}
                                      </div>
                                    </details>
                                  )}

                                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        selectOfficialVolcano(
                                          v.ga_code,
                                          [v.ga_lon_gapi, v.ga_lat_gapi],
                                          true
                                        )
                                      }
                                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                                    >
                                      <MapPin className="w-3.5 h-3.5" />
                                      <span>Lihat di Peta</span>
                                    </button>

                                    {cap.capability === "quake" && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          startEarthquakeSimulation(
                                            cap.matchedDemoQuakeId ??
                                              "eq-vulkanik-merapi"
                                          )
                                        }
                                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer"
                                      >
                                        <Play className="w-3.5 h-3.5" />
                                        <span>Demo Gempa</span>
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCustomPresenter({
                                          heading: `Gunung ${v.ga_nama_gapi}`,
                                          sub: `Level ${level} ${meta.label} • MAGMA Indonesia, PVMBG`,
                                          sentences: buildOfficialVolcanoBroadcast(
                                            v,
                                            report
                                          ),
                                        })
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#141920] text-xs font-bold cursor-pointer ml-auto"
                                    >
                                      <Volume2 className="w-3.5 h-3.5 text-[#c2410c]" />
                                      <span>Bacakan</span>
                                    </button>
                                  </div>
                                </article>
                              );
                            }
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* SUB-TAB 2: GEMPA TEKTONIK (BMKG + MAGMA PVMBG) */}
                {dirTab === "earthquakes" && (
                  <div className="space-y-4">
                    {/* 4 Summary KPI Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setQuakeSourceFilter("all");
                          setQuakeMinMag5(false);
                        }}
                        className={`text-left rounded-2xl border p-3 cursor-pointer ${
                          quakeSourceFilter === "all" && !quakeMinMag5
                            ? "bg-[#141920] text-white border-[#141920]"
                            : "bg-white text-[#141920] border-slate-200"
                        }`}
                      >
                        <div className="text-xs font-bold">Total Kejadian</div>
                        <div className="text-2xl font-extrabold font-mono-tabular mt-1">
                          {quakeStats.total}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setQuakeSourceFilter(
                            quakeSourceFilter === "bmkg" ? "all" : "bmkg"
                          )
                        }
                        className={`text-left rounded-2xl border p-3 cursor-pointer ${
                          quakeSourceFilter === "bmkg"
                            ? "bg-blue-700 text-white border-blue-700"
                            : "bg-white text-[#141920] border-slate-200"
                        }`}
                      >
                        <div className="text-xs font-bold">BMKG Real-time</div>
                        <div className="text-2xl font-extrabold font-mono-tabular mt-1">
                          {quakeStats.bmkg}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuakeMinMag5((v) => !v)}
                        className={`text-left rounded-2xl border p-3 cursor-pointer ${
                          quakeMinMag5
                            ? "bg-[#c2410c] text-white border-[#c2410c]"
                            : "bg-white text-[#141920] border-slate-200"
                        }`}
                      >
                        <div className="text-xs font-bold">Magnitudo ≥ 5.0</div>
                        <div className="text-2xl font-extrabold font-mono-tabular mt-1">
                          {quakeStats.mag5}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setQuakeSourceFilter(
                            quakeSourceFilter === "magma" ? "all" : "magma"
                          )
                        }
                        className={`text-left rounded-2xl border p-3 cursor-pointer ${
                          quakeSourceFilter === "magma"
                            ? "bg-red-700 text-white border-red-700"
                            : "bg-white text-[#141920] border-slate-200"
                        }`}
                      >
                        <div className="text-xs font-bold">Kajian PVMBG</div>
                        <div className="text-2xl font-extrabold font-mono-tabular mt-1">
                          {quakeStats.magma}
                        </div>
                      </button>
                    </div>

                    {/* 2-Column Filter + List */}
                    <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 items-start">
                      <aside
                        aria-label="Filter Gempa Tektonik"
                        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 lg:sticky lg:top-4"
                      >
                        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                          <Filter className="w-4 h-4 text-[#c2410c]" />
                          <h2 className="text-sm font-extrabold text-[#141920]">
                            Filter Gempa Tektonik
                          </h2>
                        </div>

                        <div>
                          <label
                            htmlFor="dir-quake-search"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Cari Wilayah / Kota
                          </label>
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              id="dir-quake-search"
                              type="text"
                              value={quakeQuery}
                              onChange={(e) => setQuakeQuery(e.target.value)}
                              placeholder="Contoh: Maluku, Jawa..."
                              className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#f4f6f8] border border-slate-200 text-xs text-[#141920] focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="dir-quake-source"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Sumber Data
                          </label>
                          <select
                            id="dir-quake-source"
                            value={quakeSourceFilter}
                            onChange={(e) =>
                              setQuakeSourceFilter(
                                e.target.value as QuakeSourceFilter
                              )
                            }
                            className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                          >
                            <option value="all">Semua Sumber</option>
                            <option value="bmkg">BMKG Real-time & Dirasakan</option>
                            <option value="magma">Kajian PVMBG (MAGMA)</option>
                          </select>
                        </div>

                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={quakeMinMag5}
                            onChange={(e) => setQuakeMinMag5(e.target.checked)}
                            className="rounded border-slate-300 text-[#c2410c] focus:ring-[#c2410c]"
                          />
                          <span>Hanya Magnitudo ≥ 5.0</span>
                        </label>

                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={quakeTsunamiOnly}
                            onChange={(e) =>
                              setQuakeTsunamiOnly(e.target.checked)
                            }
                            className="rounded border-slate-300 text-[#c2410c] focus:ring-[#c2410c]"
                          />
                          <span>Hanya Berpotensi Tsunami</span>
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            setQuakeQuery("");
                            setQuakeSourceFilter("all");
                            setQuakeMinMag5(false);
                            setQuakeTsunamiOnly(false);
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Set Ulang Filter</span>
                        </button>
                      </aside>

                      <div className="space-y-3">
                        {filteredQuakes.length === 0 ? (
                          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
                            Belum ada data gempa tektonik yang cocok dengan filter saat ini.
                          </div>
                        ) : (
                          filteredQuakes.map((q) => (
                            <article
                              key={q.id}
                              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <TectonicQuakeSvg
                                    size={42}
                                    variant={q.sourceKind}
                                  />
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                                          q.sourceKind === "bmkg"
                                            ? "bg-blue-100 text-blue-900"
                                            : "bg-red-100 text-red-900"
                                        }`}
                                      >
                                        {q.sourceLabel}
                                      </span>
                                      <span className="text-xs font-mono-tabular font-bold text-slate-700">
                                        {q.magnitude !== null
                                          ? `M${q.magnitude.toFixed(1)}`
                                          : "M—"}{" "}
                                        •{" "}
                                        {q.depthKm !== null
                                          ? `${q.depthKm} km`
                                          : "—"}
                                      </span>
                                    </div>
                                    <h2 className="text-base font-extrabold text-[#141920] mt-1">
                                      {q.title}
                                    </h2>
                                    <p className="text-xs text-slate-600 font-mono-tabular">
                                      {q.timeLabel}
                                    </p>
                                  </div>
                                </div>

                                <span
                                  className={`px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 ${
                                    q.tsunamiPotential
                                      ? "bg-red-600 text-white"
                                      : "bg-slate-100 text-slate-800"
                                  }`}
                                >
                                  {q.tsunamiLabel}
                                </span>
                              </div>

                              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed line-clamp-3">
                                {q.summary}
                              </p>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCustomPresenter({
                                        heading: q.title,
                                        sub: `${q.sourceLabel} • ${
                                          q.magnitude !== null
                                            ? `M${q.magnitude.toFixed(1)}`
                                            : "Gempa Tektonik"
                                        }`,
                                        sentences: q.broadcastSentences,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#141920] text-xs font-bold cursor-pointer"
                                  >
                                    <Volume2 className="w-3.5 h-3.5 text-[#c2410c]" />
                                    <span>Bacakan</span>
                                  </button>

                                  {q.coords && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (q.bmkgRaw) {
                                          selectBmkgQuake(q.bmkgRaw);
                                        } else {
                                          selectOfficialQuake(
                                            q.id.replace(/^magma-/, ""),
                                            q.coords!,
                                            true
                                          );
                                        }
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                                    >
                                      <MapPin className="w-3.5 h-3.5" />
                                      <span>Lihat di Peta</span>
                                    </button>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    startEarthquakeSimulation("eq-selat-sunda-2026")
                                  }
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  <span>Simulasi Dampak (Demo)</span>
                                </button>
                              </div>
                            </article>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* SUB-TAB 3: SIMULASI RISET (DEMO) */}
                {dirTab === "demo" && (
                  <div className="space-y-4">
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs font-bold text-amber-900">
                      Modul Simulasi Riset & Studi Kasus (Demo) — bukan data atau prediksi resmi MAGMA Indonesia, PVMBG.
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-sm font-extrabold text-[#141920]">
                            Eksperimen LSTM — data demo
                          </h2>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Belum terhubung ke dataset pemantauan resmi; jangan gunakan sebagai prakiraan aktivitas.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {demoVolcanoData.volcanoes.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              setCustomPresenter(null);
                              setSelectedVolcanoId(v.id, false);
                            }}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                              activeDemoVolcano.id === v.id
                                ? "bg-[#c2410c] text-white"
                                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                            }`}
                          >
                            {v.name.replace("Gunung ", "")}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 gap-4 pt-2 border-t border-slate-100">
                        <div className="space-y-1.5">
                          <div className="text-xs font-extrabold text-slate-700 flex items-center justify-between">
                            <span>Prediksi Kegempaan LSTM 24j (Demo)</span>
                            <span className="font-mono-tabular text-[#c2410c]">
                              {activeDemoVolcano.lstmMetrics.expectedNext24hTotal} kejadian
                            </span>
                          </div>
                          <LstmForecastChart
                            series={activeDemoVolcano.lstmForecast}
                            volcanoName={activeDemoVolcano.name}
                            height={180}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
