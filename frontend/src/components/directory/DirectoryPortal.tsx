"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Activity,
  ArrowLeft,
  BellRing,
  Building2,
  Camera,
  CloudFog,
  Compass,
  Flame,
  MapPin,
  Play,
  Search,
  ShieldAlert,
  TrendingUp,
  Volume2,
  Wind,
} from "lucide-react";
import AshTimelineChart from "@/components/charts/AshTimelineChart";
import LstmForecastChart from "@/components/charts/LstmForecastChart";
import NewsUpdatesView from "@/components/directory/NewsUpdatesView";
import { VolcanoAnimatedSvg } from "@/components/icons/VolcanoAnimatedIcon";
import VirtualPresenter3D from "@/components/presenter/VirtualPresenter3D";
import { VOLCANO_LEVEL_META } from "@/data/mockGeohazard";
import {
  useAshTrajectoryQuery,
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
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";
import { VolcanoLevel } from "@/types/disaster";

export default function DirectoryPortal() {
  const [dirTab, setDirTab] = useState<"volcanoes" | "earthquakes" | "demo">(
    "volcanoes"
  );
  const [volcanoFilter, setVolcanoFilter] = useState<number | "all">("all");
  const [volcanoQuery, setVolcanoQuery] = useState("");
  const [showDistricts, setShowDistricts] = useState(false);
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
  const startEruptionSimulation = useSuaraBumiStore(
    (s) => s.startEruptionSimulation
  );
  const startEarthquakeSimulation = useSuaraBumiStore(
    (s) => s.startEarthquakeSimulation
  );

  const isOverlayOpen =
    activeNavTab === "updates" || activeNavTab === "directory";

  const { data: demoVolcanoData } = useVolcanoesQuery();
  const { data: ashData } = useAshTrajectoryQuery();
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

  const filteredVolcanoes = useMemo(() => {
    const q = volcanoQuery.trim().toLowerCase();
    return [...volcanoes]
      .filter((v) => (volcanoFilter === "all" ? true : v.ga_status === volcanoFilter))
      .filter((v) =>
        q
          ? v.ga_nama_gapi.toLowerCase().includes(q) ||
            v.ga_prov_gapi.toLowerCase().includes(q) ||
            (v.ga_kab_gapi ?? "").toLowerCase().includes(q)
          : true
      )
      .sort((a, b) => b.ga_status - a.ga_status);
  }, [volcanoes, volcanoFilter, volcanoQuery]);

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
        sub: "Ringkasan berita kebencanaan Indonesia",
        sentences: [
          "Selamat datang di Info Terkini SuaraBumi.",
          "Pilih berita letusan, gempa bumi, klarifikasi hoaks, atau simulasi prediksi untuk dibacakan presenter.",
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

    if (dirTab === "earthquakes" && quakesList.length > 0) {
      const q = quakesList[0];
      return {
        heading: q.judul,
        sub: `Kajian Gempa MAGMA • M${q.magnitude?.toFixed(1) ?? "—"}`,
        sentences: buildOfficialQuakeBroadcast(q),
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
    quakesList,
    activeDemoVolcano,
  ]);

  if (!isOverlayOpen) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      aria-label="Pusat Informasi Terkini dan Direktori Erupsi serta Gempa"
      className="fixed inset-0 z-20 bg-[#f4f6f8] text-[#141920] pt-[122px] lg:pt-[76px] pb-[64px] overflow-y-auto"
    >
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-4 space-y-5">
        {/* Top Portal Header */}
        <div className="bg-white rounded-2xl border border-slate-200 px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">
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
                  <span>Direktori Gunung Api, Gempa & Simulasi Demo</span>
                </>
              )}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {activeNavTab === "updates"
                ? "Berita dan peringatan resmi dari MAGMA Indonesia, PVMBG disajikan rapi dan terpisah dari skenario simulasi demo."
                : "Data resmi 69 gunung api aktif dan kajian gempa bumi dari MAGMA Indonesia, PVMBG, plus modul simulasi riset demo."}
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
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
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
                {/* 3 Sub-Tabs (Opsi A) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-1.5 grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs sm:text-sm font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomPresenter(null);
                      setDirTab("volcanoes");
                    }}
                    className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl cursor-pointer transition-colors ${
                      dirTab === "volcanoes"
                        ? "bg-[#141920] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Flame className="w-4 h-4" />
                    <span>Gunung Api (MAGMA)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomPresenter(null);
                      setDirTab("earthquakes");
                    }}
                    className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl cursor-pointer transition-colors ${
                      dirTab === "earthquakes"
                        ? "bg-[#141920] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Activity className="w-4 h-4" />
                    <span>Gempa Bumi (MAGMA)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomPresenter(null);
                      setDirTab("demo");
                    }}
                    className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl cursor-pointer transition-colors ${
                      dirTab === "demo"
                        ? "bg-[#c2410c] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <TrendingUp className="w-4 h-4" />
                    <span>Simulasi Riset & Abu (Demo)</span>
                  </button>
                </div>

                {/* SUB-TAB 1: GUNUNG API RESMI MAGMA */}
                {dirTab === "volcanoes" && (
                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-600">
                          {officialVolcanoes
                            ? `${officialVolcanoes.source} • Diambil ${formatWibDateTime(
                                officialVolcanoes.fetched_at
                              )} • ${
                                officialVolcanoes.stale
                                  ? "Cache lama, bukan data terkini"
                                  : "Data terkini"
                              } • ${officialVolcanoes.disclaimer}`
                            : "Memuat status gunung api resmi MAGMA Indonesia, PVMBG…"}
                        </div>
                      </div>

                      {/* Search & Level Filter */}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={volcanoQuery}
                            onChange={(e) => setVolcanoQuery(e.target.value)}
                            placeholder="Cari nama gunung atau provinsi..."
                            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#f4f6f8] border border-slate-200 text-xs font-medium text-[#141920] focus:outline-none focus:border-[#c2410c]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => setVolcanoFilter("all")}
                          className={`px-3 py-1.5 rounded-full cursor-pointer ${
                            volcanoFilter === "all"
                              ? "bg-[#141920] text-white"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          Semua ({volcanoes.length})
                        </button>
                        {[4, 3, 2, 1].map((lvl) => {
                          const countFromSummary = statusLevels?.data?.latest?.find(
                            (s) => s.level === lvl
                          )?.jumlah;
                          const count =
                            countFromSummary ??
                            volcanoes.filter((v) => v.ga_status === lvl).length;
                          const meta = VOLCANO_LEVEL_META[lvl as VolcanoLevel];
                          return (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => setVolcanoFilter(lvl)}
                              style={
                                volcanoFilter === lvl
                                  ? {
                                      backgroundColor: meta.color,
                                      color: lvl === 2 ? "#141920" : "#ffffff",
                                    }
                                  : undefined
                              }
                              className={`px-3 py-1.5 rounded-full cursor-pointer ${
                                volcanoFilter === lvl
                                  ? ""
                                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                              }`}
                            >
                              Lv {lvl} {meta.label} ({count})
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {volcanoes.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 text-sm text-slate-600">
                        Data resmi gunung api MAGMA belum tersedia. Anda dapat membuka tab{" "}
                        <strong>Simulasi Riset & Abu (Demo)</strong> untuk simulasi demo.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {filteredVolcanoes.map((v) => {
                          const level = ([1, 2, 3, 4].includes(v.ga_status)
                            ? v.ga_status
                            : 1) as VolcanoLevel;
                          const meta = VOLCANO_LEVEL_META[level];
                          const report = reportsList.find(
                            (r) => r.gunung_api.code === v.ga_code
                          );
                          const cap = deriveVolcanoSimCapability(v, report);
                          const visualItem = officialVisuals?.data?.data?.data?.find(
                            (vis) => vis.volcano_code === v.ga_code && vis.urls?.length
                          );
                          const heliItem = officialHelicorders?.data?.data?.data?.find(
                            (h) => h.volcano_code === v.ga_code && h.preview?.url
                          );

                          return (
                            <article
                              key={v.ga_code}
                              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
                            >
                              <div className="space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <VolcanoAnimatedSvg level={level} size={42} />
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

                                <div className="bg-[#f4f6f8] rounded-xl p-3 space-y-1.5 text-xs">
                                  <div className="flex flex-wrap justify-between gap-1 text-slate-600 font-semibold">
                                    <span>Berlaku sejak: {v.since?.date ?? "—"}</span>
                                    <span>VONA: {v.has_vona ? "Tercatat" : "Nihil"}</span>
                                  </div>
                                  {report?.laporan_terakhir?.visual?.deskripsi && (
                                    <p className="text-slate-700 line-clamp-2 leading-relaxed">
                                      {stripHtmlToText(report.laporan_terakhir.visual.deskripsi)}
                                    </p>
                                  )}
                                  {report?.laporan_terakhir?.klimatologi?.deskripsi && (
                                    <p className="text-slate-600 flex items-center gap-1">
                                      <Compass className="w-3.5 h-3.5 text-[#c2410c] shrink-0" />
                                      <span className="truncate">
                                        {stripHtmlToText(report.laporan_terakhir.klimatologi.deskripsi)}
                                      </span>
                                    </p>
                                  )}
                                </div>

                                {(visualItem?.urls?.[0] || heliItem?.preview?.url) && (
                                  <details className="text-xs rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                                    <summary className="font-bold cursor-pointer inline-flex items-center gap-1.5">
                                      <Camera className="w-3.5 h-3.5 text-[#c2410c]" />
                                      <span>CCTV & Seismogram</span>
                                    </summary>
                                    <div className="mt-2 space-y-2">
                                      {visualItem?.urls?.[0] && (
                                        <img
                                          src={visualItem.urls[0]}
                                          alt={`CCTV Gunung ${v.ga_nama_gapi}`}
                                          loading="lazy"
                                          className="w-full h-32 object-cover rounded-lg"
                                        />
                                      )}
                                      {heliItem?.preview?.url && (
                                        <img
                                          src={heliItem.preview.url}
                                          alt={`Helicorder Gunung ${v.ga_nama_gapi}`}
                                          loading="lazy"
                                          className="w-full h-24 object-contain bg-white rounded-lg"
                                        />
                                      )}
                                    </div>
                                  </details>
                                )}
                              </div>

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
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>Lihat di Peta</span>
                                </button>

                                {cap.capability !== "none" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (cap.capability === "quake") {
                                        startEarthquakeSimulation(
                                          cap.matchedDemoQuakeId ?? "eq-vulkanik-merapi"
                                        );
                                      } else {
                                        startEruptionSimulation(
                                          cap.matchedDemoVolcanoId ?? "anak-krakatau"
                                        );
                                      }
                                    }}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer"
                                  >
                                    <Play className="w-3.5 h-3.5" />
                                    <span>
                                      {cap.capability === "quake"
                                        ? "Demo Gempa"
                                        : "Demo Erupsi"}
                                    </span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setCustomPresenter({
                                      heading: `Gunung ${v.ga_nama_gapi}`,
                                      sub: `Level ${level} ${meta.label} • MAGMA Indonesia, PVMBG`,
                                      sentences: buildOfficialVolcanoBroadcast(v, report),
                                    })
                                  }
                                  title="Bacakan laporan resmi gunung ini"
                                  className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#141920] text-xs font-bold cursor-pointer"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* SUB-TAB 2: GEMPA BUMI RESMI MAGMA */}
                {dirTab === "earthquakes" && (
                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 text-xs text-slate-600">
                      {officialEarthquakes
                        ? `${officialEarthquakes.source} • Diambil ${formatWibDateTime(
                            officialEarthquakes.fetched_at
                          )} • ${
                            officialEarthquakes.stale
                              ? "Cache lama, bukan data terkini"
                              : "Data terkini"
                          } • Kajian gempa terasa atau M>5 yang diterbitkan PVMBG. ${
                            officialEarthquakes.disclaimer
                          }`
                        : "Memuat kajian gempa resmi MAGMA Indonesia, PVMBG…"}
                    </div>

                    {quakesList.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 text-sm text-slate-600">
                        Kajian gempa resmi MAGMA belum tersedia saat ini.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {quakesList.map((q) => (
                          <article
                            key={q.id}
                            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <div className="w-14 h-14 rounded-2xl bg-[#dc2626] text-white flex flex-col items-center justify-center shrink-0 font-mono-tabular">
                                  <span className="text-base font-extrabold leading-none">
                                    {Number.isFinite(q.magnitude)
                                      ? `M${q.magnitude!.toFixed(1)}`
                                      : "—"}
                                  </span>
                                  <span className="text-xs opacity-90 mt-1">
                                    {Number.isFinite(q.kedalaman) ? `${q.kedalaman} km` : "—"}
                                  </span>
                                </div>
                                <div>
                                  <h2 className="text-base font-extrabold text-[#141920]">
                                    {q.judul}
                                  </h2>
                                  <p className="text-xs text-slate-600">
                                    {q.local_datetime
                                      ? `${q.local_datetime} ${q.time_zone ?? "WIB"}`
                                      : "Waktu tidak tersedia"}{" "}
                                    • {q.kota_terdekat ?? q.lokasi ?? "Indonesia"}
                                  </p>
                                </div>
                              </div>

                              <span
                                className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                                  q.berpotensi_tsunami
                                    ? "bg-red-100 text-[#991b1b]"
                                    : "bg-slate-100 text-[#141920]"
                                }`}
                              >
                                {q.berpotensi_tsunami
                                  ? "Potensi Tsunami"
                                  : "Tidak Potensi Tsunami"}
                              </span>
                            </div>

                            {q.deskripsi && (
                              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed line-clamp-3">
                                {stripHtmlToText(q.deskripsi)}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomPresenter({
                                    heading: q.judul,
                                    sub: `Kajian Gempa MAGMA • M${q.magnitude?.toFixed(1) ?? "—"}`,
                                    sentences: buildOfficialQuakeBroadcast(q),
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#141920] text-xs font-bold cursor-pointer"
                              >
                                <Volume2 className="w-3.5 h-3.5 text-[#c2410c]" />
                                <span>Bacakan</span>
                              </button>
                              {Number.isFinite(q.longitude) && Number.isFinite(q.latitude) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    selectOfficialQuake(q.id, [q.longitude!, q.latitude!], true)
                                  }
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>Lihat di Peta</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  startEarthquakeSimulation("eq-selat-sunda-2026")
                                }
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Demo Simulasi inaRISK</span>
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* SUB-TAB 3: SIMULASI RISET & ABU (DEMO) */}
                {dirTab === "demo" && (
                  <div className="space-y-4">
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs font-bold text-amber-900">
                      Modul Simulasi Riset & Studi Kasus (Demo) — bukan data atau prediksi resmi MAGMA Indonesia, PVMBG.
                    </div>

                    {/* Demo Volcano Picker */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-sm font-extrabold text-[#141920] flex items-center gap-1.5">
                            <CloudFog className="w-4 h-4 text-[#c2410c]" />
                            <span>
                              Simulasi Sebaran Abu & Prediksi LSTM 24j ({activeDemoVolcano.name})
                            </span>
                          </h2>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Pilih studi kasus gunung untuk melihat simulasi grafik LSTM dan timeline abu 24 jam.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setShowDistricts((prev) => !prev)
                          }
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            showDistricts
                              ? "bg-[#141920] text-white"
                              : "bg-slate-100 text-slate-800"
                          }`}
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          <span>15 Kecamatan Simulasi</span>
                        </button>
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

                      {showDistricts && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                          {ashData.districts.map((d) => (
                            <div
                              key={d.id}
                              className="bg-[#f4f6f8] rounded-xl p-2.5 text-xs"
                            >
                              <div className="font-extrabold text-[#141920]">
                                Kec. {d.name}
                              </div>
                              <div className="text-slate-600">{d.regency}</div>
                              <div className="font-mono-tabular text-slate-700 mt-1">
                                Abu {d.ashIntensity} • T+{d.onsetHour}j
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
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
                        <div className="space-y-1.5">
                          <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                            <Wind className="w-3.5 h-3.5 text-[#c2410c]" />
                            <span>Konsentrasi & Jangkauan Abu (T+00..T+24j)</span>
                          </div>
                          <AshTimelineChart frames={ashData.frames} height={180} />
                        </div>
                      </div>

                      <div className="flex justify-end pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => startEruptionSimulation(activeDemoVolcano.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Putar Simulasi 3D di Peta</span>
                        </button>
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
