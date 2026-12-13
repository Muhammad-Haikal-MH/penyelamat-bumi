"use client";

import { useEffect, useMemo, useState } from "react";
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
  ExternalLink,
  Flame,
  MapPin,
  Navigation,
  ShieldCheck,
  TrendingUp,
  Waves,
  X,
} from "lucide-react";
import LstmForecastChart from "@/components/charts/LstmForecastChart";
import LiveExitRoutePanel from "@/components/panels/LiveExitRoutePanel";
import EventHistory from "@/components/panels/EventHistory";
import {
  TectonicQuakeSvg,
  VolcanoAnimatedSvg,
} from "@/components/icons/VolcanoAnimatedIcon";
import VirtualPresenter3D from "@/components/presenter/VirtualPresenter3D";
import {
  VOLCANO_LEVEL_META,
  VOLCANOES,
} from "@/data/mockGeohazard";
import {
  useMagmaAviationQuery,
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
  const [volcanoTab, setVolcanoTab] = useState<
    "ringkasan" | "visual" | "kegempaan" | "riwayat" | "simulasi"
  >("ringkasan");
  const [quakeTab, setQuakeTab] = useState<
    "ringkasan" | "shakemap" | "analisis" | "riwayat"
  >("ringkasan");

  const activeNavTab = useSuaraBumiStore((s) => s.activeNavTab);
  const selectNavTab = useSuaraBumiStore((s) => s.selectNavTab);
  const isPanelOpen = useSuaraBumiStore((s) => s.isPanelOpen);
  const closePanel = useSuaraBumiStore((s) => s.closePanel);
  const openPanelFor = useSuaraBumiStore((s) => s.openPanelFor);
  const panelContext = useSuaraBumiStore((s) => s.panelContext);
  const activeSimulation = useSuaraBumiStore((s) => s.activeSimulation);
  const stopSimulation = useSuaraBumiStore((s) => s.stopSimulation);

  const selectedLocationId = useSuaraBumiStore((s) => s.selectedLocationId);
  const locationSource = useSuaraBumiStore((s) => s.locationSource);
  const customGpsScenario = useSuaraBumiStore((s) => s.customGpsScenario);
  const officialLocationAwareness = useSuaraBumiStore((s) => s.officialLocationAwareness);
  const clearLocation = useSuaraBumiStore((s) => s.clearLocation);

  const selectedOfficialVolcanoCode = useSuaraBumiStore((s) => s.selectedOfficialVolcanoCode);
  const selectedOfficialQuakeId = useSuaraBumiStore((s) => s.selectedOfficialQuakeId);
  const selectedBmkgQuake = useSuaraBumiStore((s) => s.selectedBmkgQuake);
  const impactEvent = useSuaraBumiStore((s) => s.impactEvent);
  const startImpactEvent = useSuaraBumiStore((s) => s.startImpactEvent);
  const selectOfficialVolcano = useSuaraBumiStore((s) => s.selectOfficialVolcano);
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
  const { data: officialAviation } = useMagmaAviationQuery(
    isPanelOpen && panelContext === "volcano-detail" && Boolean(selectedOfficialVolcanoCode)
  );

  useEffect(() => {
    setVolcanoTab("ringkasan");
  }, [selectedOfficialVolcanoCode]);

  useEffect(() => {
    setQuakeTab("ringkasan");
  }, [selectedOfficialQuakeId, selectedBmkgQuake?.id]);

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

  const matchingVona = useMemo(() => {
    const items = officialAviation?.data?.data;
    if (!officialVolcano || !Array.isArray(items)) return null;
    const code = officialVolcano.ga_code.toLowerCase();
    const name = officialVolcano.ga_nama_gapi.toLowerCase();
    return (
      items.find(
        (v) =>
          v.code_id?.toLowerCase() === code ||
          v.volcano?.toLowerCase().includes(name)
      ) ?? null
    );
  }, [officialAviation, officialVolcano]);

  const activeScenario = useMemo(
    () => resolveActiveScenario(selectedLocationId, customGpsScenario),
    [selectedLocationId, customGpsScenario]
  );
  const threatened = isScenarioThreatened(activeScenario);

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
    if (impactEvent) {
      const when = impactEvent.time ? formatWibDateTime(impactEvent.time) : "waktu tidak tersedia";
      return {
        badge: impactEvent.time && Date.now() - new Date(impactEvent.time).getTime() > 86400_000 ? "ARSIP KEJADIAN" : "KEJADIAN TERPILIH",
        badgeBg: impactEvent.kind === "eruption" ? "#c2410c" : "#1d4ed8",
        badgeText: "#ffffff",
        title: impactEvent.kind === "eruption" ? `Erupsi ${impactEvent.volcano}` : `Gempa ${impactEvent.magnitude !== null ? `M${impactEvent.magnitude.toFixed(1)}` : "historis"}`,
        subtitle: `${when} • ${impactEvent.source}`,
        sentences: impactEvent.kind === "eruption"
          ? [`Rekonstruksi erupsi ${impactEvent.volcano} pada ${when}.`, impactEvent.observedText ?? "Arah abu teramati tidak tersedia.", impactEvent.recommendation ? `Rekomendasi dalam laporan kejadian: ${impactEvent.recommendation}` : "Rekomendasi khusus pada laporan kejadian tidak tersedia.", "Lintasan angin di peta adalah estimasi, bukan sebaran abu pasti."]
          : [`Rekonstruksi gempa pada ${when} menurut ${impactEvent.source}.`, impactEvent.magnitude !== null ? `Magnitudo ${impactEvent.magnitude.toFixed(1)}.` : "Magnitudo tidak tersedia.", impactEvent.feltMmi ? `Wilayah yang merasakan: ${impactEvent.feltMmi}.` : "Data spasial intensitas belum tersedia untuk kejadian ini."],
      };
    }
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
      return {
        badge: "DATA RESMI",
        badgeBg: "#141920",
        badgeText: "#ffffff",
        title: "Gunung Api MAGMA",
        subtitle: "MAGMA Indonesia, PVMBG",
        sentences: ["Data resmi gunung api MAGMA Indonesia PVMBG belum tersedia saat ini."],
      };
    }

    if (panelContext === "earthquake") {
      if (selectedBmkgQuake) {
        return {
          badge: `M${selectedBmkgQuake.magnitude.toFixed(1)} • BMKG`,
          badgeBg: "#1d4ed8",
          badgeText: "#ffffff",
          title: selectedBmkgQuake.region ?? "Gempa bumi BMKG",
          subtitle: selectedBmkgQuake.datetime ? formatWibDateTime(selectedBmkgQuake.datetime) : "Waktu belum tersedia",
          sentences: [
            `Informasi gempa BMKG di ${selectedBmkgQuake.region ?? "wilayah Indonesia"}.`,
            `Magnitudo ${selectedBmkgQuake.magnitude.toFixed(1)}, kedalaman ${selectedBmkgQuake.depth_km} kilometer.`,
            "SuaraBumi bukan kanal peringatan resmi BMKG atau PVMBG.",
          ],
        };
      }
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
        badge: "KAJIAN GEMPA",
        badgeBg: "#141920",
        badgeText: "#ffffff",
        title: "Kajian Gempa MAGMA",
        subtitle: "MAGMA Indonesia, PVMBG",
        sentences: ["Data kajian gempa bumi MAGMA Indonesia PVMBG belum tersedia saat ini."],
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
          : activeScenario.safetyStatus === "safe"
          ? "#15803d"
          : "#475569";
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
          : "Data dampak resmi belum tersedia",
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
    impactEvent,
    officialVolcano,
    officialVarReport,
    officialQuake,
    selectedBmkgQuake,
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
      <div className="fixed top-[122px] lg:top-[76px] left-3 right-3 z-20 flex items-center justify-end gap-2 pointer-events-none">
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
                    : activeScenario.safetyStatus === "safe"
                    ? "bg-[#15803d]"
                    : "bg-slate-500"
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
                onClick={() => selectNavTab("updates")}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
              >
                <span>Buka Info Terkini</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <motion.aside
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      aria-label="Panel Presenter dan Detail Informasi Kebencanaan"
      className="fixed z-30 bottom-[58px] left-2 right-2 md:left-auto md:top-[76px] md:bottom-[64px] md:right-3 md:w-[520px] lg:w-[560px] max-h-[76vh] md:max-h-none rounded-2xl bg-[#f4f6f8] text-[#141920] shadow-[0_18px_44px_rgba(15,23,42,0.34)] flex flex-col overflow-hidden"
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

        {(panelContext === "volcano-detail" || panelContext === "earthquake") && <button type="button" onClick={() => document.getElementById("riwayat-kejadian")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="w-full rounded-xl bg-[#141920] px-4 py-3 text-left text-sm font-extrabold text-white transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Jelajahi riwayat & lihat demo di peta ↓</button>}

        {impactEvent && <section className="rounded-xl border border-orange-200 bg-white p-3 text-xs space-y-1">
          <h2 className="font-extrabold">Kejadian terpilih · {impactEvent.source}</h2>
          <p>{impactEvent.time ? formatWibDateTime(impactEvent.time) : "Waktu tidak tersedia"} · {impactEvent.kind === "eruption" ? impactEvent.volcano : `Gempa M${impactEvent.magnitude?.toFixed(1) ?? "—"}`}</p>
          {impactEvent.kind === "eruption" && <p><strong>Rekomendasi pada VEN:</strong> {impactEvent.recommendation ?? "Tidak tersedia dalam laporan kejadian."}</p>}
          <p className="text-amber-900">Riwayat dan demo adalah arsip/visualisasi kejadian terpilih. SuaraBumi bukan kanal peringatan resmi PVMBG/BMKG.</p>
        </section>}

        {/* 2A. VOLCANO DETAIL (TABBED & WIDER) */}
        {panelContext === "volcano-detail" && officialVolcano && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {/* Attribution strip */}
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-1">
              <span>
                <strong className="text-slate-900">
                  {officialVolcanoes?.source ?? "MAGMA Indonesia, PVMBG"}
                </strong>{" "}
                •{" "}
                {officialVolcanoes?.stale
                  ? "Data lama (arsip cache)"
                  : `Diambil ${formatWibDateTime(officialVolcanoes?.fetched_at)}`}
              </span>
              <span>Bukan kanal peringatan resmi.</span>
            </div>

            {/* Header & 2-Column Metadata Grid (MAGMA-inspired) */}
            <div className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <VolcanoAnimatedSvg
                    level={
                      ([1, 2, 3, 4].includes(officialVolcano.ga_status)
                        ? officialVolcano.ga_status
                        : 1) as VolcanoLevel
                    }
                    size={44}
                  />
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-[#141920] truncate">
                      Gunung {officialVolcano.ga_nama_gapi}
                    </h2>
                    <p className="text-xs text-slate-600">
                      {[officialVolcano.ga_kab_gapi, officialVolcano.ga_prov_gapi]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                </div>

                <span
                  style={{
                    backgroundColor:
                      VOLCANO_LEVEL_META[
                        ([1, 2, 3, 4].includes(officialVolcano.ga_status)
                          ? officialVolcano.ga_status
                          : 1) as VolcanoLevel
                      ].color,
                    color: officialVolcano.ga_status === 2 ? "#141920" : "#ffffff",
                  }}
                  className="px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0"
                >
                  Lv {officialVolcano.ga_status} {getLevelLabel(officialVolcano.ga_status)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2.5 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500">Laporan Terakhir</div>
                  <div className="font-bold text-slate-900 font-mono-tabular">
                    {officialVarReport?.laporan_terakhir.tanggal ??
                      officialVolcano.since?.date ??
                      "—"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">VONA Penerbangan</div>
                  <div className="font-bold text-[#c2410c]">
                    {matchingVona?.cu_code
                      ? `Aktif (${matchingVona.cu_code})`
                      : officialVolcano.has_vona
                        ? "Tercatat"
                        : "Nihil"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Ketinggian</div>
                  <div className="font-bold text-slate-900 font-mono-tabular">
                    {officialVolcano.ga_elev_gapi
                      ? `${officialVolcano.ga_elev_gapi.toLocaleString("id-ID")} mdpl`
                      : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Koordinat</div>
                  <div className="font-bold text-slate-900 font-mono-tabular">
                    {officialVolcano.ga_lat_gapi.toFixed(3)}, {officialVolcano.ga_lon_gapi.toFixed(3)}
                  </div>
                </div>
                {(officialVarReport?.laporan_terakhir.dibuat_oleh ||
                  officialVarReport?.laporan_terakhir.noticenumber) && (
                  <div className="col-span-2">
                    <div className="text-slate-500">Pelapor & Nomor Laporan</div>
                    <div className="font-semibold text-slate-800">
                      {officialVarReport.laporan_terakhir.dibuat_oleh ?? "Pos Pengamatan PVMBG"}
                      {officialVarReport.laporan_terakhir.noticenumber
                        ? ` • ${officialVarReport.laporan_terakhir.noticenumber}`
                        : ""}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Horizontal Scrollable Category Tabs */}
            <div
              role="tablist"
              aria-label="Kategori Detail Gunung Api"
              className="flex items-center gap-1 overflow-x-auto px-3 border-b border-slate-200 bg-slate-50/70"
            >
              {(
                [
                  { id: "ringkasan", label: "Ringkasan" },
                  { id: "visual", label: "Visual & Cuaca" },
                  { id: "kegempaan", label: "Kegempaan" },
                  { id: "riwayat", label: "Riwayat" },
                  { id: "simulasi", label: "Simulasi (Demo)" },
                ] as const
              ).map((t) => {
                const active = volcanoTab === t.id;
                return (
                  <button
                    key={t.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setVolcanoTab(t.id)}
                    className={`whitespace-nowrap px-3 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                      active
                        ? "border-[#c2410c] text-[#c2410c]"
                        : "border-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="p-4 text-xs space-y-3">
              {volcanoTab === "ringkasan" && (
                <>
                  {volcanoCapability && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-lg font-bold ${
                          volcanoCapability.capability === "eruption" ||
                          volcanoCapability.capability === "both" ||
                          officialVolcano.has_vona
                            ? "bg-orange-100 text-orange-900"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        Erupsi/Abu:{" "}
                        {officialVolcano.has_vona
                          ? "VONA Aktif"
                          : volcanoCapability.capability === "eruption" ||
                              volcanoCapability.capability === "both"
                            ? "Tercatat"
                            : "Tenang"}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg font-bold ${
                          volcanoCapability.capability === "quake" ||
                          volcanoCapability.capability === "both"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        Gempa Vulkanik:{" "}
                        {volcanoCapability.capability === "quake" ||
                        volcanoCapability.capability === "both"
                          ? "Tercatat"
                          : "Tenang"}
                      </span>
                    </div>
                  )}

                  {officialVarReport?.laporan_terakhir.rekomendasi ? (
                    <div className="space-y-1">
                      <div className="font-extrabold text-[#141920] text-sm">
                        Rekomendasi Resmi PVMBG
                      </div>
                      <p className="text-slate-800 leading-relaxed whitespace-pre-line bg-slate-50 rounded-xl p-3">
                        {stripHtmlToText(officialVarReport.laporan_terakhir.rekomendasi)}
                      </p>
                    </div>
                  ) : (
                    <p className="text-slate-600">
                      Memuat rekomendasi resmi laporan aktivitas (VAR)…
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    {(officialVarReport?.share?.url || officialVolcano.url) && (
                      <a
                        href={officialVarReport?.share?.url ?? officialVolcano.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white font-bold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Buka di MAGMA</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => selectNavTab("directory")}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#141920] font-bold cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Semua Gunung Api</span>
                    </button>
                  </div>
                </>
              )}

              {volcanoTab === "visual" && (
                <div className="space-y-3">
                  {officialVarReport?.laporan_terakhir.visual?.deskripsi && (
                    <div>
                      <div className="font-extrabold text-[#141920] mb-0.5">
                        Pengamatan Visual
                      </div>
                      <p className="text-slate-700 leading-relaxed">
                        {stripHtmlToText(officialVarReport.laporan_terakhir.visual.deskripsi)}
                      </p>
                    </div>
                  )}

                  {officialVarReport?.laporan_terakhir.klimatologi?.deskripsi && (
                    <div className="pt-2 border-t border-slate-100">
                      <div className="font-extrabold text-[#141920] flex items-center gap-1 mb-0.5">
                        <Compass className="w-3.5 h-3.5 text-[#c2410c]" />
                        <span>Cuaca & Arah Angin</span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">
                        {stripHtmlToText(
                          officialVarReport.laporan_terakhir.klimatologi.deskripsi
                        )}
                      </p>
                    </div>
                  )}

                  {matchingVona && (
                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      <div className="font-extrabold text-[#c2410c]">
                        Detail VONA Penerbangan · Kode {matchingVona.cu_code ?? "—"}
                      </div>
                      {(matchingVona.vch_summit || matchingVona.vch_asl) && (
                        <p className="text-slate-700 font-mono-tabular">
                          Tinggi kolom abu:{" "}
                          {matchingVona.vch_summit
                            ? `${matchingVona.vch_summit} m di atas puncak`
                            : "—"}
                          {matchingVona.vch_asl
                            ? ` (${matchingVona.vch_asl} mdpl)`
                            : ""}
                        </p>
                      )}
                      {matchingVona.description && (
                        <p className="text-slate-700 leading-relaxed">
                          {stripHtmlToText(matchingVona.description)}
                        </p>
                      )}
                    </div>
                  )}

                  {(officialVarReport?.laporan_terakhir.visual?.foto ||
                    matchingVisuals.length > 0) && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="font-extrabold text-[#141920] inline-flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-[#c2410c]" />
                        <span>Foto Visual & CCTV Pos Pengamatan</span>
                      </div>
                      {officialVarReport?.laporan_terakhir.visual?.foto && (
                        <img
                          src={officialVarReport.laporan_terakhir.visual.foto}
                          alt={`Visual Gunung ${officialVolcano.ga_nama_gapi}`}
                          loading="lazy"
                          className="w-full h-44 object-cover rounded-xl bg-slate-100"
                        />
                      )}
                      {matchingVisuals.slice(0, 2).map((vis) => (
                        <div key={vis.id} className="space-y-1">
                          <div className="text-slate-600 font-semibold">
                            {vis.sensor} Stasiun {vis.station} ({formatWibDateTime(vis.captured_at)})
                          </div>
                          {vis.urls?.[0] && (
                            <img
                              src={vis.urls[0]}
                              alt={`Pantauan ${vis.sensor} Gunung ${vis.volcano_name}`}
                              loading="lazy"
                              className="w-full h-44 object-cover rounded-xl bg-slate-100"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {!officialVarReport?.laporan_terakhir.visual?.deskripsi &&
                    !officialVarReport?.laporan_terakhir.klimatologi?.deskripsi &&
                    !matchingVona &&
                    matchingVisuals.length === 0 && (
                      <p className="text-slate-600">
                        Data pengamatan visual dan cuaca belum tersedia untuk gunung ini.
                      </p>
                    )}
                </div>
              )}

              {volcanoTab === "kegempaan" && (
                <div className="space-y-3">
                  {Array.isArray(officialVarReport?.laporan_terakhir.gempa?.deskripsi) &&
                  officialVarReport.laporan_terakhir.gempa.deskripsi.length > 0 ? (
                    <div className="space-y-1.5">
                      <div className="font-extrabold text-[#141920]">
                        Catatan Kegempaan Vulkanik (VAR)
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 leading-relaxed">
                        {officialVarReport.laporan_terakhir.gempa.deskripsi.map((line, i) => (
                          <li key={i}>{stripHtmlToText(line)}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-slate-600">
                      Belum ada catatan kegempaan vulkanik pada laporan terbaru.
                    </p>
                  )}

                  {officialVarReport?.laporan_terakhir.gempa?.grafik && (
                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      <div className="font-extrabold text-[#141920]">
                        Grafik Kegempaan Laporan
                      </div>
                      <img
                        src={officialVarReport.laporan_terakhir.gempa.grafik}
                        alt={`Grafik kegempaan Gunung ${officialVolcano.ga_nama_gapi}`}
                        loading="lazy"
                        className="w-full rounded-xl bg-slate-50"
                      />
                    </div>
                  )}

                  {matchingHelicorders.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      {matchingHelicorders.slice(0, 2).map((heli) => (
                        <div key={heli.id} className="space-y-1">
                          <div className="font-semibold text-slate-700">
                            Seismogram Helicorder • {heli.scnl}
                          </div>
                          {heli.preview?.url && (
                            <img
                              src={heli.preview.url}
                              alt={`Seismogram ${heli.volcano_name} stasiun ${heli.station}`}
                              loading="lazy"
                              className="w-full h-36 object-contain rounded-xl bg-white"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {volcanoTab === "riwayat" && (
                <EventHistory
                  key={officialVolcano.ga_code}
                  kind="volcano"
                  code={officialVolcano.ga_code}
                  latitude={officialVolcano.ga_lat_gapi}
                  longitude={officialVolcano.ga_lon_gapi}
                />
              )}

              {volcanoTab === "simulasi" && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-amber-50 p-3 text-amber-900 space-y-1">
                    <div className="font-extrabold">
                      Modul Riset & Demo — Bukan Status Resmi
                    </div>
                    <p>
                      {volcanoCapability?.reason ??
                        "Status aktivitas MAGMA tidak memprediksi bahwa gempa atau erupsi akan terjadi."}
                    </p>
                  </div>

                  {matchedDemoForOfficial ? (
                    <div className="space-y-1.5">
                      <div className="font-extrabold text-[#141920] inline-flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-[#c2410c]" />
                        <span>Forecasting Kegempaan LSTM 24j (Studi Kasus Demo)</span>
                      </div>
                      <LstmForecastChart
                        series={matchedDemoForOfficial.lstmForecast}
                        volcanoName={matchedDemoForOfficial.name}
                        height={170}
                      />
                    </div>
                  ) : (
                    <p className="text-slate-600">
                      Studi kasus grafik LSTM demo tidak tersedia untuk gunung ini.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2A UNAVAILABLE STATE */}
        {panelContext === "volcano-detail" && !officialVolcano && (
          <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-2 text-xs text-slate-700">
            <div className="font-extrabold text-[#141920]">Data Resmi Gunung Api Belum Tersedia</div>
            <p>
              Backend MAGMA belum mengembalikan daftar gunung api resmi. Periksa koneksi backend atau buka Info Terkini untuk melihat ketersediaan data.
            </p>
          </div>
        )}

        {/* 2B. EARTHQUAKE DETAIL (TABBED & WIDER) */}
        {panelContext === "earthquake" && (officialQuake || selectedBmkgQuake) && (() => {
          const isBmkg = Boolean(selectedBmkgQuake);
          const sourceName = isBmkg ? "BMKG" : (officialEarthquakes?.source ?? "MAGMA Indonesia, PVMBG");
          const magVal = isBmkg ? selectedBmkgQuake!.magnitude : officialQuake?.magnitude ?? null;
          const depthVal = isBmkg ? selectedBmkgQuake!.depth_km : officialQuake?.kedalaman ?? null;
          const tsunamiText = isBmkg
            ? selectedBmkgQuake!.potential ?? "Tidak berpotensi tsunami"
            : officialQuake?.berpotensi_tsunami
              ? "Berpotensi Tsunami"
              : "Tidak Berpotensi Tsunami";
          const quakeTitle = isBmkg
            ? selectedBmkgQuake!.region ?? "Gempa Tektonik BMKG"
            : officialQuake!.judul;
          const quakeTime = isBmkg
            ? selectedBmkgQuake!.datetime
              ? formatWibDateTime(selectedBmkgQuake!.datetime)
              : "Waktu tidak tersedia"
            : officialQuake?.local_datetime
              ? `${officialQuake.local_datetime} ${officialQuake.time_zone ?? "WIB"}`
              : "Waktu tidak tersedia";
          const latVal = isBmkg ? selectedBmkgQuake!.latitude : officialQuake?.latitude;
          const lonVal = isBmkg ? selectedBmkgQuake!.longitude : officialQuake?.longitude;
          const imageUrl = isBmkg ? selectedBmkgQuake!.shakemap_url : officialQuake?.thumbnail;
          const imageCaption = isBmkg
            ? "Peta guncangan ShakeMap resmi BMKG."
            : `Peta kajian resmi PVMBG untuk ${quakeTitle}.`;

          return (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              {/* Attribution strip */}
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-1">
                <span>
                  <strong className="text-slate-900">{sourceName}</strong> • {quakeTime}
                </span>
                <span>Bukan kanal peringatan resmi.</span>
              </div>

              {/* Header & 2-Column Metadata Grid */}
              <div className="p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <TectonicQuakeSvg size={44} variant={isBmkg ? "bmkg" : "magma"} />
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-[#141920]">
                      {quakeTitle}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Gempa Tektonik •{" "}
                      {isBmkg
                        ? "Data Real-time BMKG"
                        : officialQuake?.kota_terdekat ?? officialQuake?.lokasi ?? "Indonesia"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2.5 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">Magnitudo</div>
                    <div className="font-extrabold text-[#dc2626] font-mono-tabular">
                      {Number.isFinite(magVal) ? `M${magVal!.toFixed(1)}` : "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Kedalaman</div>
                    <div className="font-bold text-slate-900 font-mono-tabular">
                      {Number.isFinite(depthVal) ? `${depthVal} km` : "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Status Tsunami</div>
                    <div className="font-bold text-slate-900">{tsunamiText}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Koordinat Episentrum</div>
                    <div className="font-bold text-slate-900 font-mono-tabular">
                      {Number.isFinite(latVal) && Number.isFinite(lonVal)
                        ? `${latVal!.toFixed(3)}, ${lonVal!.toFixed(3)}`
                        : "—"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Horizontal Scrollable Category Tabs */}
              <div
                role="tablist"
                aria-label="Kategori Detail Gempa Tektonik"
                className="flex items-center gap-1 overflow-x-auto px-3 border-b border-slate-200 bg-slate-50/70"
              >
                {(
                  [
                    { id: "ringkasan", label: "Ringkasan" },
                    { id: "shakemap", label: "ShakeMap" },
                    { id: "analisis", label: "Analisis" },
                    { id: "riwayat", label: "Riwayat" },
                  ] as const
                ).map((t) => {
                  const active = quakeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setQuakeTab(t.id)}
                      className={`whitespace-nowrap px-3 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                        active
                          ? "border-[#c2410c] text-[#c2410c]"
                          : "border-transparent text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* Tab Content */}
              <div className="p-4 text-xs space-y-3">
                {quakeTab === "ringkasan" && (
                  <>
                    {isBmkg && selectedBmkgQuake!.felt_mmi && (
                      <div>
                        <div className="font-extrabold text-[#141920] mb-0.5">
                          Wilayah Dirasakan (MMI)
                        </div>
                        <p className="text-slate-700 leading-relaxed">
                          {selectedBmkgQuake!.felt_mmi}
                        </p>
                      </div>
                    )}

                    {!isBmkg && officialQuake?.rekomendasi && (
                      <div>
                        <div className="font-extrabold text-[#141920] mb-0.5">
                          Rekomendasi Resmi PVMBG
                        </div>
                        <p className="text-slate-800 bg-slate-50 rounded-xl p-3 leading-relaxed whitespace-pre-line">
                          {stripHtmlToText(officialQuake.rekomendasi)}
                        </p>
                      </div>
                    )}

                    <p className="rounded-xl bg-amber-50 p-2.5 text-amber-900">
                      Ini data gempa tektonik yang telah terjadi, bukan prediksi gempa berikutnya.
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {Number.isFinite(latVal) && Number.isFinite(lonVal) && (
                        <button
                          type="button"
                          onClick={() =>
                            isBmkg
                              ? startImpactEvent({
                                  kind: "earthquake",
                                  id: selectedBmkgQuake!.id,
                                  latitude: selectedBmkgQuake!.latitude,
                                  longitude: selectedBmkgQuake!.longitude,
                                  time: selectedBmkgQuake!.datetime,
                                  source: "BMKG",
                                  magnitude: selectedBmkgQuake!.magnitude,
                                  feltMmi: selectedBmkgQuake!.felt_mmi,
                                })
                              : startImpactEvent({
                                  kind: "earthquake",
                                  id: officialQuake!.id,
                                  latitude: officialQuake!.latitude!,
                                  longitude: officialQuake!.longitude!,
                                  time: officialQuake!.local_datetime
                                    ? officialQuake!.local_datetime.includes("T")
                                      ? officialQuake!.local_datetime
                                      : officialQuake!.local_datetime.replace(" ", "T") + "+07:00"
                                    : null,
                                  source: "MAGMA Indonesia, PVMBG",
                                  magnitude: officialQuake!.magnitude ?? null,
                                })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-3.5 py-2 font-bold text-white cursor-pointer"
                        >
                          <Waves className="w-3.5 h-3.5" />
                          <span>Demo Guncangan di Peta</span>
                        </button>
                      )}

                      {!isBmkg && officialQuake?.share?.url && (
                        <a
                          href={officialQuake.share.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#141920] hover:bg-slate-800 px-3 py-2 font-bold text-white"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Buka di MAGMA</span>
                        </a>
                      )}
                    </div>
                  </>
                )}

                {quakeTab === "shakemap" && (
                  <div className="space-y-2">
                    {imageUrl ? (
                      <figure className="space-y-1.5">
                        <img
                          src={imageUrl}
                          alt={imageCaption}
                          loading="lazy"
                          className="w-full rounded-xl bg-slate-100"
                        />
                        <figcaption className="text-slate-600">{imageCaption}</figcaption>
                      </figure>
                    ) : (
                      <p className="text-slate-600">
                        Gambar ShakeMap belum tersedia untuk kejadian gempa ini.
                      </p>
                    )}
                  </div>
                )}

                {quakeTab === "analisis" && (
                  <div className="space-y-2.5">
                    {!isBmkg && officialQuake?.deskripsi ? (
                      <>
                        <div className="font-extrabold text-[#141920]">
                          Analisis Geologi Resmi PVMBG
                        </div>
                        <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                          {stripHtmlToText(officialQuake.deskripsi)}
                        </p>
                      </>
                    ) : isBmkg ? (
                      <div className="space-y-1.5 text-slate-700">
                        <p>
                          <strong>Wilayah:</strong> {selectedBmkgQuake!.region ?? "—"}
                        </p>
                        <p>
                          <strong>Potensi:</strong> {selectedBmkgQuake!.potential ?? "—"}
                        </p>
                        <p>
                          <strong>Skala MMI Dirasakan:</strong>{" "}
                          {selectedBmkgQuake!.felt_mmi ?? "Tidak dilaporkan"}
                        </p>
                      </div>
                    ) : (
                      <p className="text-slate-600">
                        Uraian analisis geologi belum tersedia untuk kejadian ini.
                      </p>
                    )}
                  </div>
                )}

                {quakeTab === "riwayat" && (
                  <EventHistory
                    key={isBmkg ? selectedBmkgQuake!.id : officialQuake!.id}
                    kind="earthquake"
                    latitude={latVal}
                    longitude={lonVal}
                  />
                )}
              </div>
            </div>
          );
        })()}

        {panelContext === "earthquake" && !officialQuake && !selectedBmkgQuake && (
          <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-2 text-xs text-slate-700">
            <div className="font-extrabold text-[#141920]">Data Resmi Kajian Gempa Belum Tersedia</div>
            <p>
              Backend MAGMA belum mengembalikan daftar kajian gempa resmi (/api/v2/earthquake-tsunami).
            </p>
          </div>
        )}

        {/* 2C. USER LOCATION SUMMARY */}
        {panelContext === "location" && activeScenario && impactEvent && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
            <div className="font-extrabold">Analisis lokasi untuk kejadian terpilih</div>
            <p>{impactEvent.kind === "eruption" ? `Erupsi ${impactEvent.volcano}` : `Gempa ${impactEvent.magnitude !== null ? `M${impactEvent.magnitude.toFixed(1)}` : "terpilih"}`} pada {impactEvent.time ? formatWibDateTime(impactEvent.time) : "waktu belum tersedia"} ({impactEvent.source}).</p>
            <p>{impactEvent.kind === "eruption" ? "Lintasan angin bukan peta deposisi abu; paparan di titik Anda tidak dapat ditentukan dari data ini." : "Kontur atau titik intensitas wilayah tidak cukup untuk menetapkan intensitas tepat di titik Anda. Lihat visualisasi dan keterangan sumber pada peta."}</p>
            <p>SuaraBumi bukan kanal peringatan resmi PVMBG/BMKG.</p>
          </div>
        )}
        {panelContext === "location" && activeScenario && !impactEvent && (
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
                  Data kerawanan hanya ditampilkan jika pemeriksaan resmi MAGMA tersedia. SuaraBumi bukan kanal peringatan resmi PVMBG.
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

            <div className="flex justify-end">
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

            {activeScenario.safetyStatus === "unknown" ? (
              <div className="bg-slate-100 border border-slate-300 rounded-xl p-3 text-xs text-slate-700">
                Data resmi belum cukup untuk menyatakan lokasi aman atau terdampak, termasuk paparan abu.
              </div>
            ) : threatened ? (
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
        {panelContext === "route" && <LiveExitRoutePanel />}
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
