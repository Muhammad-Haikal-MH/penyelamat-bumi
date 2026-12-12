"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Activity,
  ArrowLeft,
  BellRing,
  Building2,
  Clock,
  CloudFog,
  Compass,
  Flame,
  MapPin,
  Plane,
  Play,
  Radio,
  ShieldAlert,
  TrendingUp,
  Wind,
} from "lucide-react";
import AshTimelineChart from "@/components/charts/AshTimelineChart";
import OfficialMagmaData from "@/components/directory/OfficialMagmaData";
import LstmForecastChart from "@/components/charts/LstmForecastChart";
import { VolcanoAnimatedSvg } from "@/components/icons/VolcanoAnimatedIcon";
import VirtualPresenter3D from "@/components/presenter/VirtualPresenter3D";
import { VOLCANO_LEVEL_META } from "@/data/mockGeohazard";
import {
  useAshTrajectoryQuery,
  useDisasterFeedQuery,
  useEarthquakesQuery,
  useMagmaCapFeedQuery,
  useMagmaLatestEruptionQuery,
  useVolcanoesQuery,
} from "@/hooks/useDisasterQueries";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function DirectoryPortal() {
  const [feedTab, setFeedTab] = useState<"all" | "ongoing" | "upcoming">("all");
  const [dirTab, setDirTab] = useState<"volcano-ash" | "earthquakes">(
    "volcano-ash"
  );
  const [volcanoFilter, setVolcanoFilter] = useState<number | "all">("all");
  const [quakeFilter, setQuakeFilter] = useState<
    "all" | "tektonik" | "vulkanik"
  >("all");
  const [ashDetailTab, setAshDetailTab] = useState<"none" | "districts" | "airports">(
    "none"
  );

  const activeNavTab = useSuaraBumiStore((s) => s.activeNavTab);
  const selectNavTab = useSuaraBumiStore((s) => s.selectNavTab);
  const selectedVolcanoId = useSuaraBumiStore((s) => s.selectedVolcanoId);
  const setSelectedVolcanoId = useSuaraBumiStore((s) => s.setSelectedVolcanoId);
  const selectedQuakeId = useSuaraBumiStore((s) => s.selectedQuakeId);
  const setSelectedQuakeId = useSuaraBumiStore((s) => s.setSelectedQuakeId);
  const userMode = useSuaraBumiStore((s) => s.userMode);

  const viewVolcanoOnMap = useSuaraBumiStore((s) => s.viewVolcanoOnMap);
  const viewQuakeOnMap = useSuaraBumiStore((s) => s.viewQuakeOnMap);
  const startEruptionSimulation = useSuaraBumiStore(
    (s) => s.startEruptionSimulation
  );
  const startEarthquakeSimulation = useSuaraBumiStore(
    (s) => s.startEarthquakeSimulation
  );

  const { data: volcanoData } = useVolcanoesQuery();
  const { data: earthquakes } = useEarthquakesQuery();
  const { data: feedItems } = useDisasterFeedQuery();
  const { data: ashData } = useAshTrajectoryQuery();
  const { data: magmaFeed } = useMagmaCapFeedQuery();
  const latestVenId = magmaFeed?.data.entries.find((entry) => entry.id?.startsWith("urn:magma:ven:"))?.id?.split(":").at(-1) ?? null;
  const { data: magmaEruption } = useMagmaLatestEruptionQuery(latestVenId);

  const volcanoes = volcanoData.volcanoes;
  const magmaSummary = volcanoData.summary;

  const isOverlayOpen =
    activeNavTab === "updates" || activeNavTab === "directory";

  const activeVolcano = useMemo(
    () => volcanoes.find((v) => v.id === selectedVolcanoId) ?? volcanoes[0],
    [volcanoes, selectedVolcanoId]
  );

  const activeQuake = useMemo(
    () => earthquakes.find((q) => q.id === selectedQuakeId) ?? earthquakes[0],
    [earthquakes, selectedQuakeId]
  );

  const filteredVolcanoes = useMemo(
    () =>
      volcanoFilter === "all"
        ? volcanoes
        : volcanoes.filter((v) => v.level === volcanoFilter),
    [volcanoes, volcanoFilter]
  );

  const filteredQuakes = useMemo(
    () =>
      quakeFilter === "all"
        ? earthquakes
        : earthquakes.filter((q) => q.sourceType === quakeFilter),
    [earthquakes, quakeFilter]
  );

  const filteredFeed = useMemo(
    () =>
      feedTab === "all"
        ? feedItems
        : feedItems.filter((item) => item.timing === feedTab),
    [feedItems, feedTab]
  );

  const presenterData = useMemo(() => {
    if (activeNavTab === "updates") {
      return {
        heading: "Buletin Info Terkini SuaraBumi",
        sub: "Ringkasan kejadian sedang berlangsung & prediksi 24 jam ke depan",
        sentences: [
          "Selamat datang di Info Terkini SuaraBumi.",
          "Saat ini Gunung Anak Krakatau berstatus Level Empat Awas disertai sebaran abu ke arah timur dan gempa tektonik Selat Sunda berkekuatan enam koma satu.",
          "Dalam dua puluh empat jam ke depan, model prediksi memperkirakan aktivitas kegempaan vulkanik masih tinggi dan abu dapat menjangkau Bandung Raya serta delapan bandara.",
        ],
      };
    }
    if (dirTab === "earthquakes") {
      return {
        heading: `Buletin Gempa: ${activeQuake.title}`,
        sub: `${activeQuake.sourceLabel} • M${activeQuake.magnitude.toFixed(1)}`,
        sentences: activeQuake.broadcastScript,
      };
    }
    return {
      heading: `Buletin Gunung Api: ${activeVolcano.name}`,
      sub: `Level ${activeVolcano.level} ${activeVolcano.levelLabel} • ${activeVolcano.eruptionPotential.status}`,
      sentences: activeVolcano.broadcastScript,
    };
  }, [activeNavTab, dirTab, activeQuake, activeVolcano]);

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
                  <span>Info MAGMA & Demo Simulasi</span>
                </>
              ) : (
                <>
                  <Flame className="w-5 h-5 text-[#c2410c] shrink-0" />
                  <span>Direktori Erupsi, Sebaran Abu & Gempa Indonesia</span>
                </>
              )}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {activeNavTab === "updates"
                ? "Laporan MAGMA/PVMBG ditampilkan terpisah dari skenario dan prediksi demo. Tekan Demo Simulasi untuk melihat pewarnaan wilayah inaRISK di peta."
                : "Informasi terpadu Gunung Api (termasuk arah sebaran abu & potensi gempa/erupsi) serta daftar Gempa Tektonik maupun Vulkanik."}
            </p>
          </div>

          <button
            type="button"
            data-primary-action="true"
            onClick={() => selectNavTab("map")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors shrink-0 self-start sm:self-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Peta Demo</span>
          </button>
        </div>

        {/* 2-Column Layout: Main Directory (8 cols) + Top Sticky Virtual Presenter (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Right Presenter first on mobile, right column on desktop! */}
          <aside className="lg:col-span-4 lg:order-2 lg:sticky lg:top-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
              <div>
                <h2 className="text-sm font-extrabold text-[#141920] flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-[#c2410c]" />
                  <span>{presenterData.heading}</span>
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {presenterData.sub}
                </p>
              </div>
              <VirtualPresenter3D
                sentences={presenterData.sentences}
                contextLabel={presenterData.heading}
              />
            </div>
          </aside>

          {/* Left Content Column (8 cols) */}
          <div className="lg:col-span-8 lg:order-1 space-y-4">
            {/* A. INFO TERKINI: SEDANG TERJADI & AKAN TERJADI */}
            {activeNavTab === "updates" && (
              <>
                {magmaEruption && (
                  <article className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2">
                    <p className="text-xs font-extrabold text-[#c2410c]">
                      MAGMA Indonesia, PVMBG • {magmaEruption.stale ? "CACHE LAMA" : magmaEruption.active ? "LAPORAN AKTIF" : "ARSIP LAPORAN"}
                    </p>
                    <h2 className="text-base font-extrabold text-[#141920]">{magmaEruption.data.headline}</h2>
                    <p className="text-xs text-slate-600">
                      Status resmi: {magmaEruption.data.status} • Diterbitkan: {magmaEruption.data.sent_at ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(magmaEruption.data.sent_at)) : "Tidak tersedia"}
                    </p>
                    {magmaEruption.data.description && <p className="text-sm text-slate-700">{magmaEruption.data.description}</p>}
                    {Number(magmaEruption.data.parameters.ash_height_m) > 0 && (
                      <p className="text-sm text-slate-700">Tinggi kolom abu di atas puncak: {magmaEruption.data.parameters.ash_height_m} m</p>
                    )}
                    {magmaEruption.data.recommendation && (
                      <div className="text-sm text-slate-700 whitespace-pre-line">
                        <strong>Rekomendasi resmi:</strong> {magmaEruption.data.recommendation}
                      </div>
                    )}
                    <p className="text-xs text-slate-500">{magmaEruption.disclaimer}</p>
                  </article>
                )}
                <OfficialMagmaData section="updates" />
                <div className="bg-white rounded-2xl border border-slate-200 p-2 flex flex-wrap gap-1.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setFeedTab("all")}
                    className={`px-3.5 py-2 rounded-xl cursor-pointer transition-colors ${
                      feedTab === "all"
                        ? "bg-[#141920] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    Semua Demo ({feedItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedTab("ongoing")}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl cursor-pointer transition-colors ${
                      feedTab === "ongoing"
                        ? "bg-[#dc2626] text-white"
                        : "bg-red-50 text-[#b91c1c] hover:bg-red-100"
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>Sedang Terjadi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedTab("upcoming")}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl cursor-pointer transition-colors ${
                      feedTab === "upcoming"
                        ? "bg-[#c2410c] text-white"
                        : "bg-orange-50 text-[#c2410c] hover:bg-orange-100"
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Akan Terjadi (Prediksi 24j)</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {filteredFeed.map((item) => {
                    const isOngoing = item.timing === "ongoing";
                    const sevBg =
                      item.severity === "tinggi"
                        ? "bg-[#dc2626] text-white"
                        : item.severity === "sedang"
                        ? "bg-[#c2410c] text-white"
                        : "bg-[#eab308] text-[#141920]";
                    return (
                      <article
                        key={item.id}
                        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-2 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                            <span
                              className={`px-2.5 py-0.5 rounded-full ${
                                isOngoing
                                  ? "bg-red-50 text-[#b91c1c]"
                                  : "bg-amber-50 text-amber-900"
                              }`}
                            >
                              {isOngoing ? "SIMULASI TERJADI" : "PREDIKSI DEMO"}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full ${sevBg}`}>
                              {item.severity.toUpperCase()}
                            </span>
                            <span className="text-slate-600 font-semibold">
                              {item.timeWindow}
                            </span>
                          </div>
                          <h2 className="text-base font-extrabold text-[#141920]">
                            {item.title}
                          </h2>
                          <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#c2410c]" />
                            <span>Wilayah: {item.region}</span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                            {item.summary}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (item.targetSimulation.kind === "eruption") {
                              startEruptionSimulation(
                                item.targetSimulation.volcanoId
                              );
                            } else {
                              startEarthquakeSimulation(
                                item.targetSimulation.quakeId
                              );
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer shrink-0 transition-colors"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Demo Simulasi di Peta</span>
                        </button>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {/* B. DIREKTORI TERPADU: ERUPSI (+ SEBARAN ABU) & GEMPA (TEKTONIK + VULKANIK) */}
            {activeNavTab === "directory" && (
              <>
                {/* Sub-tab switcher */}
                <div className="bg-white rounded-2xl border border-slate-200 p-1.5 grid grid-cols-2 gap-1.5 text-xs sm:text-sm font-bold">
                  <button
                    type="button"
                    onClick={() => setDirTab("volcano-ash")}
                    className={`inline-flex items-center justify-center gap-2 py-2.5 rounded-xl cursor-pointer transition-colors ${
                      dirTab === "volcano-ash"
                        ? "bg-[#141920] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Flame className="w-4 h-4" />
                    <span>Gunung Api & Sebaran Abu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirTab("earthquakes")}
                    className={`inline-flex items-center justify-center gap-2 py-2.5 rounded-xl cursor-pointer transition-colors ${
                      dirTab === "earthquakes"
                        ? "bg-[#141920] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Activity className="w-4 h-4" />
                    <span>Gempa (Tektonik & Vulkanik)</span>
                  </button>
                </div>

                <OfficialMagmaData section={dirTab === "volcano-ash" ? "volcanoes" : "earthquakes"} />

                {/* SUB-TAB 1: GUNUNG API & SEBARAN ABU */}
                {dirTab === "volcano-ash" && (
                  <div className="space-y-4">
                    <p className="text-xs font-bold text-slate-600">Data simulasi di bawah bukan status resmi MAGMA Indonesia, PVMBG.</p>
                    {/* Level Filter Strip */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap gap-1.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setVolcanoFilter("all")}
                        className={`px-3 py-1.5 rounded-full cursor-pointer ${
                          volcanoFilter === "all"
                            ? "bg-[#141920] text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        Demo ({magmaSummary.totalMonitored} Gunung)
                      </button>
                      <button
                        type="button"
                        onClick={() => setVolcanoFilter(4)}
                        className={`px-3 py-1.5 rounded-full cursor-pointer ${
                          volcanoFilter === 4
                            ? "bg-[#dc2626] text-white"
                            : "bg-red-50 text-[#b91c1c]"
                        }`}
                      >
                        Lv IV Awas ({magmaSummary.level4Count})
                      </button>
                      <button
                        type="button"
                        onClick={() => setVolcanoFilter(3)}
                        className={`px-3 py-1.5 rounded-full cursor-pointer ${
                          volcanoFilter === 3
                            ? "bg-[#c2410c] text-white"
                            : "bg-orange-50 text-[#c2410c]"
                        }`}
                      >
                        Lv III Siaga ({magmaSummary.level3Count})
                      </button>
                      <button
                        type="button"
                        onClick={() => setVolcanoFilter(2)}
                        className={`px-3 py-1.5 rounded-full cursor-pointer ${
                          volcanoFilter === 2
                            ? "bg-[#eab308] text-[#141920]"
                            : "bg-amber-50 text-amber-900"
                        }`}
                      >
                        Lv II Waspada ({magmaSummary.level2Count})
                      </button>
                      <button
                        type="button"
                        onClick={() => setVolcanoFilter(1)}
                        className={`px-3 py-1.5 rounded-full cursor-pointer ${
                          volcanoFilter === 1
                            ? "bg-[#15803d] text-white"
                            : "bg-emerald-50 text-[#15803d]"
                        }`}
                      >
                        Lv I Normal ({magmaSummary.level1Count})
                      </button>
                    </div>

                    {/* Volcano Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {filteredVolcanoes.map((v) => {
                        const meta = VOLCANO_LEVEL_META[v.level];
                        return (
                          <article
                            key={v.id}
                            className={`bg-white rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                              activeVolcano.id === v.id
                                ? "border-[#c2410c] shadow-sm"
                                : "border-slate-200"
                            }`}
                          >
                            <div className="space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <VolcanoAnimatedSvg level={v.level} size={44} />
                                  <div className="min-w-0">
                                    <h2 className="text-base font-extrabold text-[#141920] truncate">
                                      {v.name}
                                    </h2>
                                    <p className="text-xs text-slate-600">
                                      {v.province} •{" "}
                                      {v.elevationM.toLocaleString("id-ID")} mdpl
                                    </p>
                                  </div>
                                </div>
                                <span
                                  style={{
                                    backgroundColor: meta.color,
                                    color: v.level === 2 ? "#141920" : "#ffffff",
                                  }}
                                  className="px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0"
                                >
                                  Lv {v.level} {meta.label}
                                </span>
                              </div>

                              {/* Potential Forecast Banner (Gempa Vulkanik & Arah Asap) */}
                              <div className="bg-[#f4f6f8] rounded-xl p-3 space-y-1.5 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
                                  <span className="text-[#c2410c]">
                                    Status Potensi: {v.eruptionPotential.status}
                                  </span>
                                  <span className="font-mono-tabular text-slate-700">
                                    LSTM 24j: {v.lstmMetrics.expectedNext24hTotal} gempa
                                  </span>
                                </div>
                                <p className="text-slate-700 leading-relaxed">
                                  {v.eruptionPotential.next24hSummary}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 pt-1 text-slate-700 font-semibold">
                                  {v.eruptionPotential.simKind === "eruption" ? (
                                    <span className="inline-flex items-center gap-1">
                                      <Compass className="w-3.5 h-3.5 text-[#c2410c]" />
                                      Arah Abu: {v.eruptionPotential.windHeadingLabel}
                                    </span>
                                  ) : v.eruptionPotential.simKind === "quake" ? (
                                    <span className="inline-flex items-center gap-1">
                                      <Activity className="w-3.5 h-3.5 text-[#c2410c]" />
                                      Dominan Gempa Vulkanik
                                    </span>
                                  ) : (
                                    <span className="text-[#15803d]">
                                      Kondisi Stabil
                                    </span>
                                  )}
                                  <span>•</span>
                                  <span>Radius Aman: {v.safeRadiusKm} km</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() =>
                                  viewVolcanoOnMap(v.id, v.coordinates)
                                }
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                <span>Lihat Info di Peta</span>
                              </button>
                              {v.eruptionPotential.simKind === "none" ? (
                                <span className="flex-1 text-center px-3 py-2 rounded-xl bg-emerald-50 text-[#15803d] text-xs font-bold">
                                  Aman / Stabil
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (v.eruptionPotential.simKind === "quake") {
                                      startEarthquakeSimulation(
                                        v.eruptionPotential.linkedQuakeId ??
                                          "eq-vulkanik-merapi"
                                      );
                                    } else {
                                      startEruptionSimulation(v.id);
                                    }
                                  }}
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  <span>
                                    {v.eruptionPotential.simKind === "quake"
                                      ? "Simulasi Gempa"
                                      : "Simulasi Erupsi"}
                                  </span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedVolcanoId(v.id, false)}
                                title="Putar buletin & grafik LSTM gunung ini"
                                className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                              >
                                <TrendingUp className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {/* Merged Ash Dispersion + Recharts LSTM Analytics */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-sm font-extrabold text-[#141920] flex items-center gap-1.5">
                            <CloudFog className="w-4 h-4 text-[#c2410c]" />
                            <span>
                              Dampak Sebaran Abu Nasional & Prediksi LSTM ({activeVolcano.name})
                            </span>
                          </h2>
                          <p className="text-xs text-slate-600">
                            Studi kasus Anak Krakatau: 15 kecamatan, 8 bandara, ~2.300 penerbangan, 270.337 penumpang.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <button
                            type="button"
                            onClick={() =>
                              setAshDetailTab(
                                ashDetailTab === "districts" ? "none" : "districts"
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${
                              ashDetailTab === "districts"
                                ? "bg-[#141920] text-white"
                                : "bg-slate-100 text-slate-800"
                            }`}
                          >
                            <Building2 className="w-3.5 h-3.5" />
                            <span>15 Kecamatan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAshDetailTab(
                                ashDetailTab === "airports" ? "none" : "airports"
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${
                              ashDetailTab === "airports"
                                ? "bg-[#141920] text-white"
                                : "bg-slate-100 text-slate-800"
                            }`}
                          >
                            <Plane className="w-3.5 h-3.5" />
                            <span>8 Bandara</span>
                          </button>
                        </div>
                      </div>

                      {ashDetailTab === "districts" && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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

                      {ashDetailTab === "airports" && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {ashData.airports.map((ap) => (
                            <div
                              key={ap.iata}
                              className="bg-[#f4f6f8] rounded-xl p-2.5 text-xs flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono-tabular font-extrabold text-[#b91c1c] mr-1.5">
                                  [{ap.iata}]
                                </span>
                                <span className="font-bold text-[#141920]">
                                  {ap.name}
                                </span>
                                <div className="text-slate-600">
                                  {ap.status} • {ap.impactedFlights} penerbangan
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                        <div className="space-y-1.5">
                          <div className="text-xs font-extrabold text-slate-700 flex items-center justify-between">
                            <span>Prediksi Kegempaan LSTM 24j</span>
                            {userMode === "analyst" && (
                              <span className="font-mono-tabular text-[#c2410c]">
                                MAE {activeVolcano.lstmMetrics.mae}
                              </span>
                            )}
                          </div>
                          <LstmForecastChart
                            series={activeVolcano.lstmForecast}
                            volcanoName={activeVolcano.name}
                            height={175}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                            <Wind className="w-3.5 h-3.5 text-[#c2410c]" />
                            <span>Konsentrasi & Jangkauan Abu (T+00..T+24j)</span>
                          </div>
                          <AshTimelineChart frames={ashData.frames} height={175} />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* SUB-TAB 2: GEMPA BUMI (TEKTONIK & VULKANIK) */}
                {dirTab === "earthquakes" && (
                  <div className="space-y-4">
                    <p className="text-xs font-bold text-slate-600">Data gempa simulasi di bawah bukan kajian resmi MAGMA Indonesia, PVMBG.</p>
                    <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap gap-1.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setQuakeFilter("all")}
                        className={`px-3 py-1.5 rounded-full cursor-pointer ${
                          quakeFilter === "all"
                            ? "bg-[#141920] text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        Demo Gempa ({earthquakes.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuakeFilter("tektonik")}
                        className={`px-3 py-1.5 rounded-full cursor-pointer ${
                          quakeFilter === "tektonik"
                            ? "bg-[#dc2626] text-white"
                            : "bg-red-50 text-[#b91c1c]"
                        }`}
                      >
                        Tektonik (Lempeng / Sesar)
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuakeFilter("vulkanik")}
                        className={`px-3 py-1.5 rounded-full cursor-pointer ${
                          quakeFilter === "vulkanik"
                            ? "bg-[#c2410c] text-white"
                            : "bg-orange-50 text-[#c2410c]"
                        }`}
                      >
                        Vulkanik (Gunung Api)
                      </button>
                    </div>

                    <div className="space-y-3">
                      {filteredQuakes.map((q) => {
                        const isVolcanic = q.sourceType === "vulkanik";
                        return (
                          <article
                            key={q.id}
                            onClick={() => setSelectedQuakeId(q.id, false)}
                            className={`bg-white rounded-2xl border p-4 sm:p-5 space-y-3 cursor-pointer ${
                              activeQuake.id === q.id
                                ? "border-[#dc2626] shadow-sm"
                                : "border-slate-200"
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-14 h-14 rounded-2xl text-white flex flex-col items-center justify-center shrink-0 font-mono-tabular ${
                                    isVolcanic ? "bg-[#c2410c]" : "bg-[#dc2626]"
                                  }`}
                                >
                                  <span className="text-base font-extrabold leading-none">
                                    M{q.magnitude.toFixed(1)}
                                  </span>
                                  <span className="text-xs opacity-90 mt-1">
                                    {q.depthKm} km
                                  </span>
                                </div>
                                <div>
                                  <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                                        isVolcanic
                                          ? "bg-orange-100 text-[#9a3412]"
                                          : "bg-red-100 text-[#991b1b]"
                                      }`}
                                    >
                                      {q.sourceLabel}
                                    </span>
                                  </div>
                                  <h2 className="text-base font-extrabold text-[#141920]">
                                    {q.title}
                                  </h2>
                                  <p className="text-xs text-slate-600">
                                    {q.timeWib} • Dekat {q.nearestVolcano}
                                  </p>
                                </div>
                              </div>

                              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-[#141920] text-xs font-extrabold">
                                Puncak {q.mmiMax}
                              </span>
                            </div>

                            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                              {q.summary}
                            </p>

                            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  viewQuakeOnMap(q.id, q.coordinates);
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                <span>Lihat Titik di Peta</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEarthquakeSimulation(q.id);
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Demo Simulasi Zona Wilayah</span>
                              </button>
                            </div>
                          </article>
                        );
                      })}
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
