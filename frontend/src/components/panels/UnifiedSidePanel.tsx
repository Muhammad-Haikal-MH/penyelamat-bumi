"use client";

import { useMemo } from "react";
import { motion } from "motion/react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  CheckCircle2,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Flame,
  MapPin,
  Navigation,
  Play,
  ShieldCheck,
  Square,
  TrendingUp,
  Waves,
  X,
} from "lucide-react";
import LstmForecastChart from "@/components/charts/LstmForecastChart";
import { VolcanoAnimatedSvg } from "@/components/icons/VolcanoAnimatedIcon";
import VirtualPresenter3D from "@/components/presenter/VirtualPresenter3D";
import {
  EARTHQUAKES,
  USER_LOCATION_SCENARIOS,
  VOLCANO_LEVEL_META,
  VOLCANOES,
} from "@/data/mockGeohazard";
import {
  useMagmaEarthquakesQuery,
  useMagmaHelicordersQuery,
  useMagmaReportsQuery,
  useMagmaVisualsQuery,
  useMagmaVolcanoReportQuery,
  useMagmaVolcanoesQuery,
} from "@/hooks/useDisasterQueries";
import {
  evaluateLocationAgainstSimulation,
  isScenarioThreatened,
  resolveActiveScenario,
} from "@/lib/geoUtils";
import {
  buildOfficialLocationBroadcast,
  buildOfficialQuakeBroadcast,
  buildOfficialVolcanoBroadcast,
  deriveVolcanoSimCapability,
  formatWibDateTime,
  getLevelLabel,
  stripHtmlToText,
} from "@/lib/magmaHelpers";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";
import { VolcanoLevel } from "@/types/disaster";

export default function UnifiedSidePanel() {
  const activeNavTab = useSuaraBumiStore((s) => s.activeNavTab);
  const selectNavTab = useSuaraBumiStore((s) => s.selectNavTab);
  const isPanelOpen = useSuaraBumiStore((s) => s.isPanelOpen);
  const closePanel = useSuaraBumiStore((s) => s.closePanel);
  const openPanelFor = useSuaraBumiStore((s) => s.openPanelFor);
  const panelContext = useSuaraBumiStore((s) => s.panelContext);
  const activeSimulation = useSuaraBumiStore((s) => s.activeSimulation);
  const startEruptionSimulation = useSuaraBumiStore((s) => s.startEruptionSimulation);
  const startEarthquakeSimulation = useSuaraBumiStore((s) => s.startEarthquakeSimulation);
  const stopSimulation = useSuaraBumiStore((s) => s.stopSimulation);

  const selectedLocationId = useSuaraBumiStore((s) => s.selectedLocationId);
  const locationSource = useSuaraBumiStore((s) => s.locationSource);
  const customGpsScenario = useSuaraBumiStore((s) => s.customGpsScenario);
  const officialLocationAwareness = useSuaraBumiStore((s) => s.officialLocationAwareness);
  const setSelectedLocationId = useSuaraBumiStore((s) => s.setSelectedLocationId);
  const clearLocation = useSuaraBumiStore((s) => s.clearLocation);

  const selectedOfficialVolcanoCode = useSuaraBumiStore((s) => s.selectedOfficialVolcanoCode);
  const selectedOfficialQuakeId = useSuaraBumiStore((s) => s.selectedOfficialQuakeId);
  const selectOfficialVolcano = useSuaraBumiStore((s) => s.selectOfficialVolcano);
  const selectedVolcanoId = useSuaraBumiStore((s) => s.selectedVolcanoId);
  const selectedQuakeId = useSuaraBumiStore((s) => s.selectedQuakeId);
  const viewVolcanoOnMap = useSuaraBumiStore((s) => s.viewVolcanoOnMap);
  const focusMapOn = useSuaraBumiStore((s) => s.focusMapOn);

  const { data: officialVolcanoes } = useMagmaVolcanoesQuery(true);
  const { data: officialReports } = useMagmaReportsQuery(isPanelOpen && panelContext === "volcano-detail");
  const { data: volcanoReportDetail } = useMagmaVolcanoReportQuery(
    isPanelOpen && panelContext === "volcano-detail" ? selectedOfficialVolcanoCode : null
  );
  const { data: officialEarthquakes } = useMagmaEarthquakesQuery(true);
  const { data: officialVisuals } = useMagmaVisualsQuery(
    isPanelOpen && panelContext === "volcano-detail" && Boolean(selectedOfficialVolcanoCode)
  );
  const { data: officialHelicorders } = useMagmaHelicordersQuery(
    isPanelOpen && panelContext === "volcano-detail" && Boolean(selectedOfficialVolcanoCode)
  );

  const officialVolcano = useMemo(() => {
    if (!selectedOfficialVolcanoCode || !Array.isArray(officialVolcanoes?.data)) return null;
    return officialVolcanoes.data.find((v) => v.ga_code === selectedOfficialVolcanoCode) ?? null;
  }, [officialVolcanoes, selectedOfficialVolcanoCode]);

  const officialVarReport = useMemo(() => {
    if (!officialVolcano) return null;
    const fromSingle = volcanoReportDetail?.data?.data?.[0];
    if (fromSingle) return fromSingle;
    return officialReports?.data?.find((r) => r.gunung_api.code === officialVolcano.ga_code) ?? null;
  }, [officialVolcano, volcanoReportDetail, officialReports]);

  const officialQuake = useMemo(() => {
    if (!selectedOfficialQuakeId || !Array.isArray(officialEarthquakes?.data?.data)) return null;
    return officialEarthquakes.data.data.find((q) => q.id === selectedOfficialQuakeId) ?? null;
  }, [officialEarthquakes, selectedOfficialQuakeId]);

  const matchingVisuals = useMemo(() => {
    const items = officialVisuals?.data?.data?.data;
    if (!officialVolcano || !Array.isArray(items)) return [];
    return items.filter((item) => item.volcano_code === officialVolcano.ga_code && item.urls?.length);
  }, [officialVisuals, officialVolcano]);

  const matchingHelicorders = useMemo(() => {
    const items = officialHelicorders?.data?.data?.data;
    if (!officialVolcano || !Array.isArray(items)) return [];
    return items.filter((item) => item.volcano_code === officialVolcano.ga_code && item.preview?.url);
  }, [officialHelicorders, officialVolcano]);

  const activeScenario = useMemo(
    () => resolveActiveScenario(selectedLocationId, customGpsScenario),
    [selectedLocationId, customGpsScenario]
  );
  const threatened = isScenarioThreatened(activeScenario);

  const activeDemoVolcano = useMemo(
    () => VOLCANOES.find((v) => v.id === selectedVolcanoId) ?? VOLCANOES[0],
    [selectedVolcanoId]
  );
  const activeDemoQuake = useMemo(
    () => EARTHQUAKES.find((q) => q.id === selectedQuakeId) ?? EARTHQUAKES[0],
    [selectedQuakeId]
  );

  const volcanoCapability = useMemo(
    () => (officialVolcano ? deriveVolcanoSimCapability(officialVolcano, officialVarReport) : null),
    [officialVolcano, officialVarReport]
  );

  const matchedDemoForOfficial = useMemo(() => {
    if (!volcanoCapability?.matchedDemoVolcanoId) return null;
    return VOLCANOES.find((v) => v.id === volcanoCapability.matchedDemoVolcanoId) ?? null;
  }, [volcanoCapability]);

  const locationEvalForSim = useMemo(
    () =>
      activeScenario && activeSimulation
        ? evaluateLocationAgainstSimulation(activeScenario.coordinates, activeSimulation)
        : null,
    [activeScenario, activeSimulation]
  );

  const contextMeta = useMemo(() => {
    if (panelContext === "volcano-detail") {
      if (officialVolcano) {
        const level = ([1, 2, 3, 4].includes(officialVolcano.ga_status)
          ? officialVolcano.ga_status
          : 1) as VolcanoLevel;
        const meta = VOLCANO_LEVEL_META[level];
        return {
          badge: `LV ${level} ${meta.label.toUpperCase()}`,
          badgeBg: meta.color,
          badgeText: level === 2 ? "#141920" : "#ffffff",
          title: `Gunung ${officialVolcano.ga_nama_gapi}`,
          subtitle: `${officialVolcano.ga_prov_gapi}`,
          sentences: buildOfficialVolcanoBroadcast(officialVolcano, officialVarReport),
        };
      }
      const meta = VOLCANO_LEVEL_META[activeDemoVolcano.level];
      return {
        badge: `DEMO • LV ${activeDemoVolcano.level} ${meta.label.toUpperCase()}`,
        badgeBg: meta.color,
        badgeText: activeDemoVolcano.level === 2 ? "#141920" : "#ffffff",
        title: activeDemoVolcano.name,
        subtitle: activeDemoVolcano.province,
        sentences: activeDemoVolcano.broadcastScript,
      };
    }

    if (panelContext === "earthquake") {
      if (officialQuake) {
        return {
          badge: Number.isFinite(officialQuake.magnitude)
            ? `M${officialQuake.magnitude!.toFixed(1)} • MAGMA`
            : "KAJIAN GEMPA",
          badgeBg: "#dc2626",
          badgeText: "#ffffff",
          title: officialQuake.judul,
          subtitle: officialQuake.local_datetime ? `${officialQuake.local_datetime} WIB` : "Kajian Resmi PVMBG",
          sentences: buildOfficialQuakeBroadcast(officialQuake),
        };
      }
      return {
        badge: `DEMO • M${activeDemoQuake.magnitude.toFixed(1)}`,
        badgeBg: activeDemoQuake.sourceType === "vulkanik" ? "#c2410c" : "#dc2626",
        badgeText: "#ffffff",
        title: activeDemoQuake.title,
        subtitle: `${activeDemoQuake.timeWib} • Kedalaman ${activeDemoQuake.depthKm} km`,
        sentences: activeDemoQuake.broadcastScript,
      };
    }

    if (panelContext === "route" && activeScenario) {
      return {
        badge: `RUTE SIMULASI • ${activeScenario.route.dijkstra.durationMin} MENIT`,
        badgeBg: "#15803d",
        badgeText: "#ffffff",
        title: `Evakuasi dari ${activeScenario.route.originLabel}`,
        subtitle: `Tujuan: ${activeScenario.route.shelterLabel}`,
        sentences: [
          `Panduan simulasi rute evakuasi dari ${activeScenario.route.originLabel} menuju ${activeScenario.route.shelterLabel}.`,
          `Ikuti jalur hijau Dijkstra sepanjang ${activeScenario.route.dijkstra.distanceKm} kilometer dengan estimasi waktu ${activeScenario.route.dijkstra.durationMin} menit.`,
          "Hindari jalur merah putus-putus karena melewati segmen berisiko lebih tinggi pada skenario demo.",
        ],
      };
    }

    if (panelContext === "location" && activeScenario) {
      const bg =
        activeScenario.safetyStatus === "danger"
          ? "#dc2626"
          : activeScenario.safetyStatus === "caution"
          ? "#ca8a04"
          : "#15803d";
      const srcTag =
        locationSource === "gps"
          ? " • GPS Aktif"
          : locationSource === "simulation"
          ? " • Simulasi"
          : "";
      const officialSentences = officialLocationAwareness?.data
        ? buildOfficialLocationBroadcast(activeScenario.name, officialLocationAwareness.data)
        : activeScenario.broadcastSentences;

      return {
        badge: officialLocationAwareness?.data
          ? `CEK LOKASI PVMBG${srcTag}`
          : `${activeScenario.safetyBadge}${srcTag}`,
        badgeBg: officialLocationAwareness?.data ? "#1d4ed8" : bg,
        badgeText: "#ffffff",
        title: activeScenario.name,
        subtitle: officialLocationAwareness?.data
          ? [officialLocationAwareness.data.kab_kota, officialLocationAwareness.data.provinsi]
              .filter(Boolean)
              .join(", ") || "Analisis Lokasi Resmi"
          : `${activeScenario.distanceFromVolcanoKm} km dari kawah simulasi`,
        sentences: officialSentences,
      };
    }

    return {
      badge: "SUARABUMI",
      badgeBg: "#141920",
      badgeText: "#ffffff",
      title: "Informasi Kebencanaan",
      subtitle: "MAGMA Indonesia, PVMBG",
      sentences: ["Pilih gunung api, titik gempa, atau lokasi Anda di peta untuk melihat informasi lengkap."],
    };
  }, [
    panelContext,
    officialVolcano,
    officialVarReport,
    activeDemoVolcano,
    officialQuake,
    activeDemoQuake,
    activeScenario,
    locationSource,
    officialLocationAwareness,
  ]);

  const highestOfficialVolcano = useMemo(() => {
    if (!Array.isArray(officialVolcanoes?.data) || officialVolcanoes.data.length === 0) return null;
    return [...officialVolcanoes.data].sort((a, b) => b.ga_status - a.ga_status)[0];
  }, [officialVolcanoes]);

  if (activeNavTab !== "map" && activeNavTab !== "route") {
    return null;
  }

  if (!isPanelOpen) {
    return (
      <div className="fixed top-[122px] lg:top-[76px] left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto hidden lg:flex items-center gap-1 rounded-full bg-[#141920]/90 text-white px-2.5 py-1 shadow-md">
          <span className="text-xs font-semibold text-slate-300 px-1.5">
            Cek Lokasi Demo:
          </span>
          {USER_LOCATION_SCENARIOS.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => {
                setSelectedLocationId(loc.id, true);
                focusMapOn(loc.coordinates);
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                selectedLocationId === loc.id
                  ? "bg-[#c2410c] text-white"
                  : "text-slate-200 hover:bg-slate-800"
              }`}
            >
              {loc.name.split(",")[0]}
            </button>
          ))}
          {activeScenario && (
            <button
              type="button"
              onClick={clearLocation}
              aria-label="Lepas lokasi demo atau GPS"
              className="ml-1 px-2 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Lepas</span>
            </button>
          )}
        </div>

        {activeScenario ? (
          <div className="pointer-events-auto ml-auto w-full lg:w-auto inline-flex items-center justify-between lg:justify-start gap-2.5 rounded-full bg-[#ffffff]/95 text-[#141920] px-3.5 py-1.5 shadow-[0_10px_28px_rgba(15,23,42,0.2)]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  locationEvalForSim
                    ? locationEvalForSim.affected
                      ? "bg-[#dc2626]"
                      : "bg-[#15803d]"
                    : activeScenario.safetyStatus === "danger"
                    ? "bg-[#dc2626]"
                    : activeScenario.safetyStatus === "caution"
                    ? "bg-[#ca8a04]"
                    : "bg-[#15803d]"
                }`}
              />
              <span className="text-xs sm:text-sm font-bold truncate max-w-[165px] sm:max-w-[230px]">
                {activeScenario.name}
              </span>
            </div>
            <button
              type="button"
              data-primary-action="true"
              onClick={() => openPanelFor("location")}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
            >
              <span>Status Lokasi</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="pointer-events-auto ml-auto w-full lg:w-auto inline-flex items-center justify-between lg:justify-start gap-2.5 rounded-full bg-[#ffffff]/95 text-[#141920] px-3.5 py-1.5 shadow-[0_10px_28px_rgba(15,23,42,0.2)]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  activeSimulation ? "bg-[#c2410c]" : "bg-[#15803d]"
                }`}
              />
              <span className="text-xs sm:text-sm font-bold truncate max-w-[210px] sm:max-w-[300px]">
                {activeSimulation
                  ? "Simulasi & Pewarnaan inaRISK Aktif"
                  : highestOfficialVolcano
                  ? `${officialVolcanoes?.data.length} Gunung Api Resmi MAGMA`
                  : "Peta Pantauan Gunung & Gempa"}
              </span>
            </div>
            {activeSimulation ? (
              <button
                type="button"
                data-primary-action="true"
                onClick={stopSimulation}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>Tutup Simulasi</span>
              </button>
            ) : highestOfficialVolcano ? (
              <button
                type="button"
                data-primary-action="true"
                onClick={() =>
                  selectOfficialVolcano(
                    highestOfficialVolcano.ga_code,
                    [highestOfficialVolcano.ga_lon_gapi, highestOfficialVolcano.ga_lat_gapi],
                    true
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
              >
                <span>G. {highestOfficialVolcano.ga_nama_gapi}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                data-primary-action="true"
                onClick={() => viewVolcanoOnMap("anak-krakatau", VOLCANOES[0].coordinates)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
              >
                <span>Info Demo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const targetDemoVolcanoId = volcanoCapability?.matchedDemoVolcanoId ?? "anak-krakatau";
  const targetDemoQuakeId = volcanoCapability?.matchedDemoQuakeId ?? "eq-vulkanik-merapi";
  const isSimulatingMatchedEruption =
    activeSimulation?.kind === "eruption" && activeSimulation.volcanoId === targetDemoVolcanoId;
  const isSimulatingMatchedQuake =
    activeSimulation?.kind === "earthquake" && activeSimulation.quakeId === targetDemoQuakeId;

  const isSimulatingDemoVolcano =
    (activeDemoVolcano.eruptionPotential.simKind === "eruption" &&
      activeSimulation?.kind === "eruption" &&
      activeSimulation.volcanoId === activeDemoVolcano.id) ||
    (activeDemoVolcano.eruptionPotential.simKind === "quake" &&
      activeSimulation?.kind === "earthquake" &&
      activeSimulation.quakeId === (activeDemoVolcano.eruptionPotential.linkedQuakeId ?? ""));

  const isSimulatingDemoQuake =
    activeSimulation?.kind === "earthquake" && activeSimulation.quakeId === activeDemoQuake.id;

  return (
    <motion.aside
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      aria-label="Panel Presenter dan Detail Informasi Kebencanaan"
      className="fixed z-30 bottom-[58px] left-2 right-2 md:left-auto md:top-[76px] md:bottom-[64px] md:right-3 md:w-[424px] max-h-[72vh] md:max-h-none rounded-2xl bg-[#f4f6f8] text-[#141920] shadow-[0_18px_44px_rgba(15,23,42,0.34)] flex flex-col overflow-hidden"
    >
      <div className="md:hidden flex justify-center pt-2 pb-1 bg-[#ffffff]">
        <span className="w-10 h-1 rounded-full bg-slate-300" />
      </div>

      <div className="bg-[#ffffff] px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            style={{ backgroundColor: contextMeta.badgeBg, color: contextMeta.badgeText }}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold shrink-0"
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            {contextMeta.badge}
          </span>
          <h1 className="text-sm font-extrabold text-[#141920] truncate">
            {contextMeta.title}
          </h1>
        </div>

        <button
          type="button"
          onClick={closePanel}
          aria-label="Tutup panel informasi"
          className="p-1.5 rounded-full hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {/* 1. VIRTUAL PRESENTER ALWAYS AT THE TOP ABOVE ALL TEXT EXPLANATIONS */}
        <VirtualPresenter3D sentences={contextMeta.sentences} contextLabel={contextMeta.title} />

        {/* 2A. VOLCANO DETAIL */}
        {panelContext === "volcano-detail" && officialVolcano && (
          <div className="space-y-3">
            <div className="bg-white rounded-xl p-3.5 space-y-3 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                {officialVolcanoes?.source ?? "MAGMA Indonesia, PVMBG"} • Diambil{" "}
                {formatWibDateTime(officialVolcanoes?.fetched_at)} •{" "}
                {officialVolcanoes?.stale ? "Cache lama, bukan data terkini" : "Data terkini"} •{" "}
                {officialVolcanoes?.disclaimer ?? "SuaraBumi bukan kanal peringatan resmi."}
              </div>

              <div className="flex items-center gap-2.5">
                <VolcanoAnimatedSvg
                  level={
                    ([1, 2, 3, 4].includes(officialVolcano.ga_status)
                      ? officialVolcano.ga_status
                      : 1) as VolcanoLevel
                  }
                  size={42}
                />
                <div>
                  <div className="text-sm font-extrabold text-[#141920]">
                    Gunung {officialVolcano.ga_nama_gapi}
                  </div>
                  <div className="text-xs text-slate-600">
                    {[officialVolcano.ga_kab_gapi, officialVolcano.ga_prov_gapi]
                      .filter(Boolean)
                      .join(", ")}
                    {officialVolcano.ga_elev_gapi
                      ? ` • ${officialVolcano.ga_elev_gapi.toLocaleString("id-ID")} mdpl`
                      : ""}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-[#f4f6f8] rounded-xl p-2.5 text-center text-xs">
                <div>
                  <div className="font-extrabold text-[#141920]">
                    Lv {officialVolcano.ga_status} {getLevelLabel(officialVolcano.ga_status)}
                  </div>
                  <div className="text-slate-600">Status Resmi</div>
                </div>
                <div>
                  <div className="font-mono-tabular font-extrabold text-[#141920]">
                    {officialVolcano.since?.date ?? "—"}
                  </div>
                  <div className="text-slate-600">Berlaku Sejak</div>
                </div>
                <div>
                  <div className="font-extrabold text-[#c2410c]">
                    {officialVolcano.has_vona ? "Aktif" : "Nihil"}
                  </div>
                  <div className="text-slate-600">VONA Terkini</div>
                </div>
              </div>

              {officialVarReport ? (
                <div className="space-y-2.5 text-xs pt-1 border-t border-slate-100">
                  {officialVarReport.laporan_terakhir.tanggal && (
                    <div className="text-slate-600 font-semibold">
                      Laporan Aktivitas (VAR) tanggal {officialVarReport.laporan_terakhir.tanggal}
                      {officialVarReport.laporan_terakhir.dibuat_oleh
                        ? ` • Pelapor: ${officialVarReport.laporan_terakhir.dibuat_oleh}`
                        : ""}
                    </div>
                  )}

                  {officialVarReport.laporan_terakhir.visual?.deskripsi && (
                    <div>
                      <div className="font-extrabold text-[#141920]">Pengamatan Visual</div>
                      <p className="text-slate-700 leading-relaxed mt-0.5">
                        {stripHtmlToText(officialVarReport.laporan_terakhir.visual.deskripsi)}
                      </p>
                    </div>
                  )}

                  {officialVarReport.laporan_terakhir.klimatologi?.deskripsi && (
                    <div>
                      <div className="font-extrabold text-[#141920] flex items-center gap-1">
                        <Compass className="w-3.5 h-3.5 text-[#c2410c]" />
                        <span>Cuaca & Arah Angin</span>
                      </div>
                      <p className="text-slate-700 leading-relaxed mt-0.5">
                        {stripHtmlToText(officialVarReport.laporan_terakhir.klimatologi.deskripsi)}
                      </p>
                    </div>
                  )}

                  {Array.isArray(officialVarReport.laporan_terakhir.gempa?.deskripsi) &&
                    officialVarReport.laporan_terakhir.gempa.deskripsi.length > 0 && (
                      <details className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                        <summary className="font-extrabold text-[#141920] cursor-pointer">
                          Catatan Kegempaan ({officialVarReport.laporan_terakhir.gempa.deskripsi.length} jenis tercatat)
                        </summary>
                        <ul className="mt-1.5 list-disc pl-4 space-y-1 text-slate-700">
                          {officialVarReport.laporan_terakhir.gempa.deskripsi.map((line, i) => (
                            <li key={i}>{stripHtmlToText(line)}</li>
                          ))}
                        </ul>
                      </details>
                    )}

                  {officialVarReport.laporan_terakhir.rekomendasi && (
                    <div>
                      <div className="font-extrabold text-[#141920]">Rekomendasi Resmi PVMBG</div>
                      <p className="text-slate-800 bg-slate-100 rounded-lg p-2.5 mt-1 leading-relaxed whitespace-pre-line font-medium">
                        {stripHtmlToText(officialVarReport.laporan_terakhir.rekomendasi)}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-600">Memuat rincian laporan aktivitas (VAR) resmi…</p>
              )}

              {(matchingVisuals.length > 0 || matchingHelicorders.length > 0) && (
                <details className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs">
                  <summary className="font-extrabold text-[#141920] cursor-pointer inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#c2410c]" />
                    <span>Foto Pos Pengamatan & Seismogram (MAGMA)</span>
                  </summary>
                  <div className="mt-2.5 space-y-2.5">
                    {matchingVisuals.slice(0, 2).map((vis) => (
                      <div key={vis.id} className="space-y-1">
                        <div className="font-bold text-slate-700">
                          {vis.sensor} Stasiun {vis.station} ({formatWibDateTime(vis.captured_at)})
                        </div>
                        {vis.urls?.[0] && (
                          <img
                            src={vis.urls[0]}
                            alt={`Pantauan ${vis.sensor} Gunung ${vis.volcano_name}`}
                            loading="lazy"
                            className="w-full h-36 object-cover rounded-lg border border-slate-200 bg-slate-200"
                          />
                        )}
                      </div>
                    ))}
                    {matchingHelicorders.slice(0, 1).map((heli) => (
                      <div key={heli.id} className="space-y-1">
                        <div className="font-bold text-slate-700">
                          Seismogram Helicorder • {heli.scnl}
                        </div>
                        {heli.preview?.url && (
                          <img
                            src={heli.preview.url}
                            alt={`Seismogram ${heli.volcano_name} stasiun ${heli.station}`}
                            loading="lazy"
                            className="w-full h-28 object-contain rounded-lg border border-slate-200 bg-white"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>

            {/* Adaptive Demo Simulation Block (Opsi A) */}
            {volcanoCapability && (
              <div className="bg-white rounded-xl p-3.5 space-y-2.5 border border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#141920]">
                    Simulasi Dampak di Peta (Demo)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                    Bukan Status Resmi
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{volcanoCapability.reason}</p>

                {volcanoCapability.capability === "none" ? (
                  <div className="w-full py-2 px-3 rounded-xl bg-[#f0fdf4] border border-[#15803d] text-[#14532d] text-xs font-bold inline-flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
                    <span>Status Resmi Normal — Simulasi Dampak Tidak Aktif</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(volcanoCapability.capability === "eruption" ||
                      volcanoCapability.capability === "both") &&
                      (isSimulatingMatchedEruption ? (
                        <button
                          type="button"
                          onClick={stopSimulation}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5" />
                          <span>Hentikan Simulasi Erupsi & Arah Abu</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEruptionSimulation(targetDemoVolcanoId)}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Demo Simulasi Erupsi & Sebaran Abu</span>
                        </button>
                      ))}

                    {(volcanoCapability.capability === "quake" ||
                      volcanoCapability.capability === "both") &&
                      (isSimulatingMatchedQuake ? (
                        <button
                          type="button"
                          onClick={stopSimulation}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5" />
                          <span>Hentikan Simulasi Gempa Vulkanik</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEarthquakeSimulation(targetDemoQuakeId)}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#b45309] hover:bg-[#92400e] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Activity className="w-3.5 h-3.5" />
                          <span>Demo Simulasi Gempa Vulkanik</span>
                        </button>
                      ))}
                  </div>
                )}

                {matchedDemoForOfficial && (
                  <details className="pt-2 border-t border-slate-100">
                    <summary className="text-xs font-extrabold text-slate-700 cursor-pointer inline-flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-[#c2410c]" />
                      <span>Lihat Prediksi LSTM 24j (Studi Kasus Demo)</span>
                    </summary>
                    <div className="mt-2">
                      <LstmForecastChart
                        series={matchedDemoForOfficial.lstmForecast}
                        volcanoName={matchedDemoForOfficial.name}
                        height={150}
                      />
                    </div>
                  </details>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => selectNavTab("directory")}
              className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-[#141920] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Lihat Semua Gunung Api (MAGMA)</span>
            </button>
          </div>
        )}

        {/* 2A FALLBACK: DEMO VOLCANO DETAIL */}
        {panelContext === "volcano-detail" && !officialVolcano && (
          <div className="space-y-3">
            <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Mode Skenario Demo — bukan status resmi MAGMA Indonesia, PVMBG.
            </p>
            <div className="bg-white rounded-xl p-3.5 space-y-3 border border-slate-200">
              <div className="flex items-center gap-2.5">
                <VolcanoAnimatedSvg level={activeDemoVolcano.level} size={42} />
                <div>
                  <div className="text-sm font-extrabold text-[#141920]">{activeDemoVolcano.name}</div>
                  <div className="text-xs text-slate-600">
                    {activeDemoVolcano.province} • {activeDemoVolcano.elevationM.toLocaleString("id-ID")} mdpl
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{activeDemoVolcano.visualSummary}</p>
              <p className="text-xs text-slate-800 bg-slate-100 rounded-lg p-2.5 leading-relaxed font-medium">
                {activeDemoVolcano.officialRecommendation}
              </p>

              {activeDemoVolcano.eruptionPotential.simKind !== "none" &&
                (isSimulatingDemoVolcano ? (
                  <button
                    type="button"
                    onClick={stopSimulation}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Hentikan Simulasi Aktif</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeDemoVolcano.eruptionPotential.simKind === "quake") {
                        startEarthquakeSimulation(
                          activeDemoVolcano.eruptionPotential.linkedQuakeId ?? "eq-vulkanik-merapi"
                        );
                      } else {
                        startEruptionSimulation(activeDemoVolcano.id);
                      }
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      {activeDemoVolcano.eruptionPotential.simKind === "quake"
                        ? "Demo Simulasi Gempa Vulkanik"
                        : "Demo Simulasi Erupsi & Arah Abu"}
                    </span>
                  </button>
                ))}
            </div>

            <div className="bg-white rounded-xl p-3.5 space-y-2 border border-slate-200">
              <div className="text-xs font-extrabold text-slate-700 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#c2410c]" />
                  Prediksi Kegempaan LSTM 24j (Demo)
                </span>
                <span className="font-mono-tabular text-[#c2410c]">
                  {activeDemoVolcano.lstmMetrics.expectedNext24hTotal} kejadian
                </span>
              </div>
              <LstmForecastChart
                series={activeDemoVolcano.lstmForecast}
                volcanoName={activeDemoVolcano.name}
                height={150}
              />
            </div>
          </div>
        )}

        {/* 2B. EARTHQUAKE DETAIL */}
        {panelContext === "earthquake" && officialQuake && (
          <div className="space-y-3">
            <div className="bg-white rounded-xl p-3.5 space-y-3 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                {officialEarthquakes?.source ?? "MAGMA Indonesia, PVMBG"} • Diambil{" "}
                {formatWibDateTime(officialEarthquakes?.fetched_at)} •{" "}
                {officialEarthquakes?.stale ? "Cache lama, bukan data terkini" : "Data terkini"} •{" "}
                {officialEarthquakes?.disclaimer ?? "SuaraBumi bukan kanal peringatan resmi."}
              </div>

              <div className="grid grid-cols-3 gap-2 bg-[#f4f6f8] rounded-xl p-2.5 text-center text-xs font-mono-tabular">
                <div>
                  <div className="font-extrabold text-[#dc2626]">
                    {Number.isFinite(officialQuake.magnitude) ? `M${officialQuake.magnitude!.toFixed(1)}` : "—"}
                  </div>
                  <div className="text-slate-600">Magnitudo</div>
                </div>
                <div>
                  <div className="font-extrabold text-[#141920]">
                    {Number.isFinite(officialQuake.kedalaman) ? `${officialQuake.kedalaman} km` : "—"}
                  </div>
                  <div className="text-slate-600">Kedalaman</div>
                </div>
                <div>
                  <div className="font-extrabold text-[#141920]">
                    {officialQuake.berpotensi_tsunami ? "Waspada" : "Tidak"}
                  </div>
                  <div className="text-slate-600">Tsunami</div>
                </div>
              </div>

              {(officialQuake.kota_terdekat || officialQuake.lokasi) && (
                <div className="text-xs text-slate-700 font-semibold">
                  Lokasi: {officialQuake.kota_terdekat ?? officialQuake.lokasi}
                </div>
              )}

              {officialQuake.thumbnail && (
                <img
                  src={officialQuake.thumbnail}
                  alt={`Peta kajian ${officialQuake.judul}`}
                  loading="lazy"
                  className="w-full h-40 object-cover rounded-lg border border-slate-200 bg-slate-100"
                />
              )}

              {officialQuake.deskripsi && (
                <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  <div className="font-extrabold text-[#141920] mb-0.5">Analisis Geologi Resmi</div>
                  {stripHtmlToText(officialQuake.deskripsi)}
                </div>
              )}

              {officialQuake.rekomendasi && (
                <div className="text-xs text-slate-800 bg-slate-100 rounded-lg p-2.5 leading-relaxed whitespace-pre-line">
                  <div className="font-extrabold text-[#141920] mb-0.5">Rekomendasi Resmi PVMBG</div>
                  {stripHtmlToText(officialQuake.rekomendasi)}
                </div>
              )}

              {activeSimulation?.kind === "earthquake" ? (
                <button
                  type="button"
                  onClick={stopSimulation}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Hentikan Simulasi Zona Wilayah inaRISK</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startEarthquakeSimulation("eq-selat-sunda-2026")}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Demo Simulasi Zona inaRISK & ShakeMap di Peta</span>
                </button>
              )}
            </div>
          </div>
        )}

        {panelContext === "earthquake" && !officialQuake && (
          <div className="space-y-3">
            <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Mode Skenario Gempa Demo — bukan kajian resmi MAGMA Indonesia, PVMBG.
            </p>
            <div className="bg-white rounded-xl p-3.5 space-y-3 border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-red-100 text-[#991b1b]">
                  {activeDemoQuake.sourceLabel}
                </span>
                <span className="text-xs font-mono-tabular font-bold text-slate-600">
                  {activeDemoQuake.mmiMax}
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{activeDemoQuake.summary}</p>
              {isSimulatingDemoQuake ? (
                <button
                  type="button"
                  onClick={stopSimulation}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Hentikan Simulasi Zona Wilayah inaRISK</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startEarthquakeSimulation(activeDemoQuake.id)}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Demo Simulasi Zona Wilayah inaRISK di Peta</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* 2C. USER LOCATION SUMMARY */}
        {panelContext === "location" && activeScenario && (
          <div className="space-y-3">
            {officialLocationAwareness ? (
              <div className="bg-white rounded-xl p-3.5 border border-slate-200 space-y-2.5 text-xs">
                <div className="text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                  {officialLocationAwareness.source} • Diambil{" "}
                  {formatWibDateTime(officialLocationAwareness.fetched_at)} •{" "}
                  {officialLocationAwareness.stale ? "Cache lama, bukan data terkini" : "Data terkini"} •{" "}
                  {officialLocationAwareness.disclaimer}
                </div>
                <div className="font-extrabold text-sm text-[#141920]">
                  Kerawanan Geologi Resmi di Titik Anda
                </div>

                <div className="space-y-2">
                  <div className="rounded-lg bg-[#f4f6f8] p-2.5">
                    <div className="font-bold text-[#141920] flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-[#c2410c]" />
                      <span>KRB Gunung Api</span>
                    </div>
                    <p className="text-slate-700 mt-0.5">
                      {officialLocationAwareness.data.volcano?.namobj
                        ? `${officialLocationAwareness.data.volcano.namobj} — ${
                            officialLocationAwareness.data.volcano.remark ?? "Kawasan rawan gunung api"
                          }`
                        : "Titik Anda tidak berada di dalam KRB gunung api utama."}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#f4f6f8] p-2.5">
                    <div className="font-bold text-[#141920] flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-[#dc2626]" />
                      <span>KRB Gempa Bumi</span>
                    </div>
                    <p className="text-slate-700 mt-0.5">
                      {officialLocationAwareness.data.earthquake?.kelas
                        ? `${officialLocationAwareness.data.earthquake.kelas}. ${
                            officialLocationAwareness.data.earthquake.namobj ?? ""
                          }`
                        : "Tidak ada zona gempa khusus terdata pada titik ini."}
                    </p>
                  </div>

                  {officialLocationAwareness.data.ground_movement?.unsur && (
                    <div className="rounded-lg bg-[#f4f6f8] p-2.5">
                      <div className="font-bold text-[#141920]">Kerentanan Gerakan Tanah</div>
                      <p className="text-slate-700 mt-0.5">
                        Tingkat {officialLocationAwareness.data.ground_movement.unsur}
                        {officialLocationAwareness.data.ground_movement.keterangan
                          ? ` — ${officialLocationAwareness.data.ground_movement.keterangan}`
                          : ""}
                      </p>
                    </div>
                  )}

                  {officialLocationAwareness.data.tsunami?.kelas && (
                    <div className="rounded-lg bg-red-50 border border-red-200 p-2.5">
                      <div className="font-bold text-[#7f1d1d] flex items-center gap-1.5">
                        <Waves className="w-3.5 h-3.5" />
                        <span>KRB Tsunami</span>
                      </div>
                      <p className="text-[#7f1d1d] mt-0.5">
                        {officialLocationAwareness.data.tsunami.kelas}{" "}
                        {officialLocationAwareness.data.tsunami.namobj ?? ""}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl p-3.5 border border-slate-200 space-y-1.5 text-xs">
                <div className="font-extrabold text-[#141920]">{activeScenario.headline}</div>
                <p className="text-slate-700 leading-relaxed">{activeScenario.citizenSummary}</p>
                <p className="text-[11px] text-slate-500">
                  Catatan: pemeriksaan di atas menggunakan skenario demo (cek GPS/cari alamat untuk memuat data resmi PVMBG bila backend aktif).
                </p>
              </div>
            )}

            {locationEvalForSim && (
              <div
                className={`rounded-xl p-3 border text-xs ${
                  locationEvalForSim.affected
                    ? "bg-[#fef2f2] border-[#dc2626] text-[#7f1d1d]"
                    : "bg-[#f0fdf4] border-[#15803d] text-[#14532d]"
                }`}
              >
                <div className="font-extrabold">{locationEvalForSim.title}</div>
                <p className="mt-1">{locationEvalForSim.detail}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {USER_LOCATION_SCENARIOS.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => {
                    setSelectedLocationId(loc.id, true);
                    focusMapOn(loc.coordinates);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    selectedLocationId === loc.id
                      ? "bg-[#141920] text-white"
                      : "bg-white text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {loc.name.split(",")[0]}
                </button>
              ))}
              <button
                type="button"
                onClick={clearLocation}
                className="px-3 py-1.5 rounded-full text-xs font-bold bg-slate-200 hover:bg-slate-300 text-[#141920] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Lepas Lokasi</span>
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-100 text-xs font-extrabold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#15803d]" />
                <span>Langkah Mitigasi (Skenario Lokasi)</span>
              </div>
              <ol className="divide-y divide-slate-200">
                {activeScenario.mitigationSteps.map((step, idx) => (
                  <li key={step.id} className="p-3 flex items-start gap-2.5">
                    <span
                      className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center font-mono-tabular text-xs font-bold ${
                        step.priority === "urgent"
                          ? "bg-[#dc2626] text-white"
                          : step.priority === "recommended"
                          ? "bg-[#c2410c] text-white"
                          : "bg-slate-200 text-slate-800"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#141920]">{step.title}</div>
                      <p className="text-xs text-slate-600 leading-relaxed mt-0.5">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {threatened ? (
              <button
                type="button"
                data-primary-action="true"
                onClick={() => {
                  openPanelFor("route");
                  focusMapOn(activeScenario.route.originCoords);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Navigation className="w-4 h-4" />
                <span>Buka Rute Evakuasi Aman (Simulasi Demo)</span>
              </button>
            ) : (
              <div className="bg-[#f0fdf4] border border-[#15803d] rounded-xl p-3 space-y-2">
                <div className="text-xs font-extrabold text-[#14532d] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
                  <span>Lokasi Aman pada Skenario Simulasi</span>
                </div>
                <button
                  type="button"
                  data-primary-action="true"
                  onClick={() => selectNavTab("updates")}
                  className="w-full py-2 px-3 rounded-lg bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Pantau Info Terkini MAGMA
                </button>
              </div>
            )}
          </div>
        )}

        {/* 2D. CONDITIONAL EVACUATION ROUTE */}
        {panelContext === "route" && activeScenario && threatened && (
          <div className="space-y-3">
            <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Simulasi Rute Evakuasi Risk-Aware (Demo) — selalu ikuti arahan petugas BPBD di lapangan.
            </p>
            <div className="bg-[#f0fdf4] rounded-xl p-3.5 border border-[#15803d]">
              <div className="flex items-center justify-between mb-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#14532d]">
                  <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
                  {activeScenario.route.dijkstra.label}
                </span>
                <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-full bg-[#15803d] text-white">
                  Risiko {activeScenario.route.dijkstra.riskScore.toFixed(2)}
                </span>
              </div>
              <div className="flex gap-4 font-mono-tabular text-sm font-extrabold text-[#14532d] mb-2">
                <span>{activeScenario.route.dijkstra.durationMin} menit</span>
                <span>{activeScenario.route.dijkstra.distanceKm} km</span>
              </div>

              <ol className="space-y-2 pt-2 border-t border-emerald-200">
                {activeScenario.route.dijkstra.turnByTurn.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-[#14532d]">
                    <span className="mt-0.5 shrink-0">
                      {step.maneuver === "left" ? (
                        <CornerUpLeft className="w-4 h-4" />
                      ) : step.maneuver === "right" ? (
                        <CornerUpRight className="w-4 h-4" />
                      ) : step.maneuver === "arrive" ? (
                        <MapPin className="w-4 h-4 text-[#15803d]" />
                      ) : (
                        <ArrowUp className="w-4 h-4" />
                      )}
                    </span>
                    <span className="flex-1 font-medium">{step.instruction}</span>
                    {step.distanceText !== "0 km" && (
                      <span className="font-mono-tabular font-bold shrink-0">{step.distanceText}</span>
                    )}
                  </li>
                ))}
              </ol>
            </div>

            <div className="bg-[#fef2f2] rounded-xl p-3 border border-[#dc2626]">
              <div className="flex items-center justify-between mb-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7f1d1d]">
                  <AlertCircle className="w-4 h-4 text-[#dc2626]" />
                  {activeScenario.route.shortestPath.label}
                </span>
                <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-full bg-[#dc2626] text-white">
                  Risiko {activeScenario.route.shortestPath.riskScore.toFixed(2)}
                </span>
              </div>
              <p className="text-xs text-[#7f1d1d] leading-relaxed">
                {activeScenario.route.shortestPath.hazardWarning}
              </p>
            </div>

            <button
              type="button"
              data-primary-action="true"
              onClick={() => focusMapOn(activeScenario.route.originCoords)}
              className="w-full py-2.5 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              Fokuskan Peta ke Jalur Evakuasi
            </button>
          </div>
        )}
      </div>
    </motion.aside>
  );
}
