"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  CornerUpLeft,
  CornerUpRight,
  MapPin,
  Navigation,
  Plane,
  ShieldCheck,
  TrendingUp,
  Wind,
  X,
} from "lucide-react";
import { VolcanoAnimatedSvg } from "@/components/icons/VolcanoAnimatedIcon";
import VirtualPresenter3D from "@/components/presenter/VirtualPresenter3D";
import {
  AFFECTED_AIRPORTS,
  AFFECTED_DISTRICTS,
  ASH_TRAJECTORY_FRAMES,
  ATMOSPHERIC_WINDS,
  EARTHQUAKES,
  MAGMA_STATUS_SUMMARY,
  USER_LOCATION_SCENARIOS,
  VOLCANO_LEVEL_META,
  VOLCANOES,
} from "@/data/mockGeohazard";
import { isScenarioThreatened, resolveActiveScenario } from "@/lib/geoUtils";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function UnifiedSidePanel() {
  const [hoveredLstmIdx, setHoveredLstmIdx] = useState<number | null>(null);
  const [ashTab, setAshTab] = useState<"districts" | "airports">("districts");
  const [volcanoLevelFilter, setVolcanoLevelFilter] = useState<number | "all">(
    "all"
  );

  const activeNavTab = useSuaraBumiStore((s) => s.activeNavTab);
  const selectNavTab = useSuaraBumiStore((s) => s.selectNavTab);
  const isPanelOpen = useSuaraBumiStore((s) => s.isPanelOpen);
  const closePanel = useSuaraBumiStore((s) => s.closePanel);
  const openPanelFor = useSuaraBumiStore((s) => s.openPanelFor);
  const panelContext = useSuaraBumiStore((s) => s.panelContext);
  const userMode = useSuaraBumiStore((s) => s.userMode);
  const selectedLocationId = useSuaraBumiStore((s) => s.selectedLocationId);
  const locationSource = useSuaraBumiStore((s) => s.locationSource);
  const customGpsScenario = useSuaraBumiStore((s) => s.customGpsScenario);
  const setSelectedLocationId = useSuaraBumiStore(
    (s) => s.setSelectedLocationId
  );
  const clearLocation = useSuaraBumiStore((s) => s.clearLocation);
  const selectedVolcanoId = useSuaraBumiStore((s) => s.selectedVolcanoId);
  const setSelectedVolcanoId = useSuaraBumiStore((s) => s.setSelectedVolcanoId);
  const viewVolcanoOnMap = useSuaraBumiStore((s) => s.viewVolcanoOnMap);
  const selectedQuakeId = useSuaraBumiStore((s) => s.selectedQuakeId);
  const setSelectedQuakeId = useSuaraBumiStore((s) => s.setSelectedQuakeId);
  const forecastHourIndex = useSuaraBumiStore((s) => s.forecastHourIndex);
  const focusMapOn = useSuaraBumiStore((s) => s.focusMapOn);

  const activeScenario = useMemo(
    () => resolveActiveScenario(selectedLocationId, customGpsScenario),
    [selectedLocationId, customGpsScenario]
  );

  const threatened = isScenarioThreatened(activeScenario);

  const activeVolcano = useMemo(
    () => VOLCANOES.find((v) => v.id === selectedVolcanoId) ?? VOLCANOES[0],
    [selectedVolcanoId]
  );

  const activeQuake = useMemo(
    () => EARTHQUAKES.find((q) => q.id === selectedQuakeId) ?? EARTHQUAKES[0],
    [selectedQuakeId]
  );

  const activeAshFrame =
    ASH_TRAJECTORY_FRAMES[forecastHourIndex] ?? ASH_TRAJECTORY_FRAMES[2];

  // Contextual broadcast script & readable summary for top of panel
  const contextMeta = useMemo(() => {
    if (panelContext === "volcano-detail") {
      const meta = VOLCANO_LEVEL_META[activeVolcano.level];
      return {
        badge: `LV ${activeVolcano.level} ${meta.label.toUpperCase()}`,
        badgeBg: meta.color,
        badgeText: activeVolcano.level === 2 ? "#141920" : "#ffffff",
        title: activeVolcano.name,
        subtitle: `${activeVolcano.province} • Elevasi ${activeVolcano.elevationM.toLocaleString(
          "id-ID"
        )} mdpl`,
        quickRead: `${activeVolcano.visualSummary} Rekomendasi: ${activeVolcano.officialRecommendation}`,
        sentences: activeVolcano.broadcastScript,
      };
    }
    if (panelContext === "eruption-list") {
      return {
        badge: `MAGMA • ${MAGMA_STATUS_SUMMARY.totalMonitored} GUNUNG API`,
        badgeBg: "#dc2626",
        badgeText: "#ffffff",
        title: "Pemantauan Erupsi Gunung Api Indonesia",
        subtitle: `Lv IV Awas (${MAGMA_STATUS_SUMMARY.level4Count}) • Lv III Siaga (${MAGMA_STATUS_SUMMARY.level3Count}) • Lv II (${MAGMA_STATUS_SUMMARY.level2Count}) • Lv I (${MAGMA_STATUS_SUMMARY.level1Count})`,
        quickRead:
          "Pilih salah satu gunung api di daftar bawah (atau klik langsung ikon gunung di peta 3D) untuk melihat detail laporan visual, radius aman, siaran presenter, dan prediksi LSTM 24 jam khusus gunung tersebut.",
        sentences: VOLCANOES[0].broadcastScript,
      };
    }
    if (panelContext === "earthquake") {
      return {
        badge: `M${activeQuake.magnitude.toFixed(1)} • ${activeQuake.mmiMax}`,
        badgeBg: "#dc2626",
        badgeText: "#ffffff",
        title: activeQuake.title,
        subtitle: `${activeQuake.timeWib} • Kedalaman ${activeQuake.depthKm} km`,
        quickRead: activeQuake.summary,
        sentences: activeQuake.broadcastScript,
      };
    }
    if (panelContext === "ash") {
      return {
        badge: `${activeAshFrame.label}`,
        badgeBg: "#c2410c",
        badgeText: "#ffffff",
        title: "Sebaran Abu Vulkanik 3D & Dampak Wilayah",
        subtitle: `${activeAshFrame.affectedDistrictCount} Kecamatan • ${activeAshFrame.closedAirportCount} Bandara Terdampak`,
        quickRead: `${activeAshFrame.headline} Secara keseluruhan, kasus Anak Krakatau September 2026 berdampak pada 15 kecamatan, 8 bandara, sekitar 2.300 penerbangan, dan 270.337 penumpang.`,
        sentences: [
          activeAshFrame.headline,
          "Delapan bandara di koridor Lampung, Jabodetabek, hingga Bandung Raya mengalami penutupan sementara atau pembatasan sektor.",
          "Gunakan masker pelindung abu dan pantau jadwal penerbangan resmi.",
        ],
      };
    }
    if (panelContext === "route" && activeScenario) {
      return {
        badge: `RUTE AMAN • ${activeScenario.route.dijkstra.durationMin} MENIT`,
        badgeBg: "#15803d",
        badgeText: "#ffffff",
        title: `Evakuasi dari ${activeScenario.route.originLabel}`,
        subtitle: `Tujuan: ${activeScenario.route.shelterLabel}`,
        quickRead: `Rute Dijkstra (${activeScenario.route.dijkstra.distanceKm} km, skor risiko ${activeScenario.route.dijkstra.riskScore}) menghindari jalan pesisir rawan longsor dibandingkan jalur terpendek biasa (skor risiko ${activeScenario.route.shortestPath.riskScore}).`,
        sentences: [
          `Panduan rute evakuasi aman dari ${activeScenario.route.originLabel} menuju ${activeScenario.route.shelterLabel}.`,
          `Ikuti jalur hijau Dijkstra sepanjang ${activeScenario.route.dijkstra.distanceKm} kilometer dengan estimasi waktu ${activeScenario.route.dijkstra.durationMin} menit.`,
          "Hindari jalur merah putus-putus karena melintasi koridor pesisir yang rawan retakan pascagempa.",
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
      return {
        badge: `${activeScenario.safetyBadge}${srcTag}`,
        badgeBg: bg,
        badgeText: "#ffffff",
        title: activeScenario.name,
        subtitle: `${activeScenario.distanceFromVolcanoKm} km dari kawah • ${activeScenario.mmiExpected}`,
        quickRead:
          userMode === "citizen"
            ? activeScenario.citizenSummary
            : activeScenario.analystSummary,
        sentences: activeScenario.broadcastSentences,
      };
    }
    // Fallback when no active location
    const krakatau = VOLCANOES[0];
    const meta = VOLCANO_LEVEL_META[krakatau.level];
    return {
      badge: `LV ${krakatau.level} ${meta.label.toUpperCase()}`,
      badgeBg: meta.color,
      badgeText: "#ffffff",
      title: krakatau.name,
      subtitle: `${krakatau.province} • Elevasi ${krakatau.elevationM.toLocaleString(
        "id-ID"
      )} mdpl`,
      quickRead: `${krakatau.visualSummary} Rekomendasi: ${krakatau.officialRecommendation}`,
      sentences: krakatau.broadcastScript,
    };
  }, [
    panelContext,
    activeVolcano,
    activeQuake,
    activeAshFrame,
    activeScenario,
    locationSource,
    userMode,
  ]);

  // DirectoryPortal renders on eruption/earthquake/ash so only one VirtualPresenter3D is mounted
  if (activeNavTab !== "map" && activeNavTab !== "route") {
    return null;
  }

  // Clean, uncluttered resting bar: quick simulation presets on top-left, active status/national CTA on top-right
  if (!isPanelOpen) {
    return (
      <div className="fixed top-[122px] lg:top-[76px] left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        {/* Demo location simulation chips on left (desktop) */}
        <div className="pointer-events-auto hidden lg:flex items-center gap-1 rounded-full bg-[#141920]/90 text-white px-2.5 py-1 shadow-md">
          <span className="text-xs font-semibold text-slate-300 px-1.5">
            Simulasi Lokasi:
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
              aria-label="Lepas simulasi atau lokasi aktif"
              title="Lepas lokasi aktif"
              className="ml-1 px-2 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Lepas</span>
            </button>
          )}
        </div>

        {/* Active Status OR Idle National Monitor CTA aligned cleanly on right */}
        {activeScenario ? (
          <div className="pointer-events-auto ml-auto w-full lg:w-auto inline-flex items-center justify-between lg:justify-start gap-2.5 rounded-full bg-[#ffffff]/95 text-[#141920] px-3.5 py-1.5 shadow-[0_10px_28px_rgba(15,23,42,0.2)]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  activeScenario.safetyStatus === "danger"
                    ? "bg-[#dc2626]"
                    : activeScenario.safetyStatus === "caution"
                    ? "bg-[#ca8a04]"
                    : "bg-[#15803d]"
                }`}
              />
              <span className="text-xs sm:text-sm font-bold truncate max-w-[155px] sm:max-w-[220px]">
                {activeScenario.name}
              </span>
              <span className="hidden xl:inline text-xs text-slate-600 truncate max-w-[200px]">
                •{" "}
                {threatened
                  ? activeScenario.ashRiskLabel
                  : "Aman — Tidak Perlu Evakuasi"}
              </span>
            </div>
            <button
              type="button"
              data-primary-action="true"
              onClick={() => openPanelFor("location")}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
            >
              <span>Ringkasan & Presenter</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="pointer-events-auto ml-auto w-full lg:w-auto inline-flex items-center justify-between lg:justify-start gap-2.5 rounded-full bg-[#ffffff]/95 text-[#141920] px-3.5 py-1.5 shadow-[0_10px_28px_rgba(15,23,42,0.2)]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#dc2626] shrink-0" />
              <span className="text-xs sm:text-sm font-bold truncate max-w-[200px] sm:max-w-[290px]">
                Pantauan Nasional • Anak Krakatau Lv IV
              </span>
            </div>
            <button
              type="button"
              data-primary-action="true"
              onClick={() =>
                viewVolcanoOnMap("anak-krakatau", VOLCANOES[0].coordinates)
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
            >
              <span>Ringkasan Erupsi</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <aside
      aria-label="Panel Informasi dan Presenter SuaraBumi"
      className="fixed z-30 bottom-[58px] left-2 right-2 md:left-auto md:top-[76px] md:bottom-[64px] md:right-3 md:w-[416px] max-h-[68vh] md:max-h-none rounded-2xl bg-[#f4f6f8] text-[#141920] shadow-[0_18px_44px_rgba(15,23,42,0.34)] flex flex-col overflow-hidden"
    >
      {/* Mobile Bottom-Sheet Drag Handle */}
      <div className="md:hidden flex justify-center pt-2 pb-1 bg-[#ffffff]">
        <span className="w-10 h-1 rounded-full bg-slate-300" />
      </div>

      {/* 1. TOP PRIORITY: Context Title + Status + Quick-Read Summary (always visible first!) */}
      <div className="bg-[#ffffff] px-4 pt-3 pb-3.5 border-b border-slate-200 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span
            style={{
              backgroundColor: contextMeta.badgeBg,
              color: contextMeta.badgeText,
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {contextMeta.badge}
          </span>

          <button
            type="button"
            onClick={closePanel}
            aria-label="Tutup panel informasi"
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h1 className="text-base sm:text-lg font-extrabold leading-snug text-[#141920]">
          {contextMeta.title}
        </h1>
        <p className="text-xs font-semibold text-slate-600 mt-0.5 mb-2">
          {contextMeta.subtitle}
        </p>

        {/* Short Text Explanation for readers who prefer reading without audio */}
        <p className="text-xs sm:text-[13px] leading-relaxed text-[#334155]">
          {contextMeta.quickRead}
        </p>
      </div>

      {/* Scrollable Body: Virtual Presenter + Context-Specific Details */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* 2. EMBEDDED VIRTUAL NEWS PRESENTER 3D */}
        <VirtualPresenter3D
          sentences={contextMeta.sentences}
          contextLabel={contextMeta.title}
        />

        {/* 3. CONTEXTUAL DETAILS */}
        {panelContext === "location" && activeScenario && (
          <div className="space-y-3">
            {/* Switch simulated location directly or release active location */}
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

            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-2 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#15803d]" />
                Langkah Mitigasi di Lokasi Anda
              </h2>
              <ol className="divide-y divide-slate-200 bg-white rounded-xl overflow-hidden">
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
                      <div className="text-xs font-bold text-[#141920]">
                        {step.title}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {threatened ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  data-primary-action="true"
                  onClick={() => {
                    openPanelFor("route");
                    focusMapOn(activeScenario.route.originCoords);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-4 h-4" />
                  Buka Rute Evakuasi GMap
                </button>
                <button
                  type="button"
                  onClick={() => selectNavTab("ash")}
                  className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 text-[#141920] text-xs font-bold cursor-pointer"
                >
                  15 Kec • 8 Bandara
                </button>
              </div>
            ) : (
              <div className="bg-[#f0fdf4] border border-[#15803d] rounded-xl p-3 space-y-2">
                <div className="text-xs font-extrabold text-[#14532d] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
                  <span>Lokasi Anda Aman — Evakuasi Tidak Diperlukan</span>
                </div>
                <button
                  type="button"
                  data-primary-action="true"
                  onClick={() => selectNavTab("ash")}
                  className="w-full py-2 px-3 rounded-lg bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Pantau Direktori Sebaran Abu Nasional
                </button>
              </div>
            )}
          </div>
        )}

        {panelContext === "eruption-list" && (
          <div className="space-y-4">
            {/* MAGMA Level I-IV Filter Strip */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                  Filter Status Gunung Api MAGMA
                </h2>
                <span className="font-mono-tabular text-xs font-bold text-slate-600">
                  {MAGMA_STATUS_SUMMARY.totalMonitored} Terpantau
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setVolcanoLevelFilter("all")}
                  className={`py-1.5 rounded-lg cursor-pointer ${
                    volcanoLevelFilter === "all"
                      ? "bg-[#141920] text-white"
                      : "bg-white text-slate-700"
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setVolcanoLevelFilter(4)}
                  className={`py-1.5 rounded-lg cursor-pointer ${
                    volcanoLevelFilter === 4
                      ? "bg-[#dc2626] text-white"
                      : "bg-white text-[#dc2626]"
                  }`}
                >
                  Lv IV ({MAGMA_STATUS_SUMMARY.level4Count})
                </button>
                <button
                  type="button"
                  onClick={() => setVolcanoLevelFilter(3)}
                  className={`py-1.5 rounded-lg cursor-pointer ${
                    volcanoLevelFilter === 3
                      ? "bg-[#c2410c] text-white"
                      : "bg-white text-[#c2410c]"
                  }`}
                >
                  Lv III ({MAGMA_STATUS_SUMMARY.level3Count})
                </button>
                <button
                  type="button"
                  onClick={() => setVolcanoLevelFilter(2)}
                  className={`py-1.5 rounded-lg cursor-pointer ${
                    volcanoLevelFilter === 2
                      ? "bg-[#eab308] text-[#141920]"
                      : "bg-white text-[#854d0e]"
                  }`}
                >
                  Lv II ({MAGMA_STATUS_SUMMARY.level2Count})
                </button>
                <button
                  type="button"
                  onClick={() => setVolcanoLevelFilter(1)}
                  className={`py-1.5 rounded-lg cursor-pointer ${
                    volcanoLevelFilter === 1
                      ? "bg-[#15803d] text-white"
                      : "bg-white text-[#15803d]"
                  }`}
                >
                  Lv I ({MAGMA_STATUS_SUMMARY.level1Count})
                </button>
              </div>
            </div>

            {/* Volcano Directory */}
            <div className="divide-y divide-slate-200 bg-white rounded-xl overflow-hidden">
              {VOLCANOES.filter(
                (v) =>
                  volcanoLevelFilter === "all" || v.level === volcanoLevelFilter
              ).map((v) => {
                const meta = VOLCANO_LEVEL_META[v.level];
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVolcanoId(v.id, true);
                      focusMapOn(v.coordinates);
                    }}
                    className="w-full text-left p-3 flex items-center gap-3 cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <VolcanoAnimatedSvg level={v.level} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#141920] truncate">
                          {v.name}
                        </span>
                        <span
                          style={{
                            backgroundColor: meta.color,
                            color: v.level === 2 ? "#141920" : "#ffffff",
                          }}
                          className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-full shrink-0"
                        >
                          Lv {v.level} {meta.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {v.province} • Radius aman {v.safeRadiusKm} km
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {panelContext === "volcano-detail" && (
          <div className="space-y-3.5">
            {/* Focused Single-Volcano Telemetry (No unrelated volcanoes below!) */}
            <div className="grid grid-cols-3 gap-2 bg-white rounded-xl p-3 text-center">
              <div>
                <div className="font-mono-tabular text-sm font-extrabold text-[#141920]">
                  {activeVolcano.safeRadiusKm} km
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  Radius Aman
                </div>
              </div>
              <div>
                <div className="font-mono-tabular text-sm font-extrabold text-[#141920]">
                  {activeVolcano.ashColumnHeightM > 0
                    ? `${activeVolcano.ashColumnHeightM.toLocaleString("id-ID")} m`
                    : "Nihil"}
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  Kolom Abu
                </div>
              </div>
              <div>
                <div className="font-mono-tabular text-sm font-extrabold text-[#c2410c]">
                  {activeVolcano.aviationColor}
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  Kode VONA
                </div>
              </div>
            </div>

            {/* Volcano-Specific LSTM 24-Hour Forecasting */}
            <div className="bg-white rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#c2410c]" />
                  LSTM 24j: {activeVolcano.name.replace("Gunung ", "")}
                </h2>
                <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                  {activeVolcano.lastUpdated.split("•")[1]?.trim() ?? "Terkini"}
                </span>
              </div>

              {(() => {
                const series = activeVolcano.lstmForecast;
                const w = 344;
                const h = 138;
                const padL = 28;
                const padR = 10;
                const padT = 12;
                const padB = 22;
                const peakInSeries = Math.max(
                  10,
                  ...series.map((d) =>
                    Math.max(d.observed ?? 0, d.predicted ?? 0)
                  )
                );
                const maxVal = Math.ceil((peakInSeries * 1.15) / 10) * 10;
                const xFor = (i: number) =>
                  padL + (i / (series.length - 1)) * (w - padL - padR);
                const yFor = (v: number) =>
                  padT + (1 - v / maxVal) * (h - padT - padB);

                const obsPoints = series
                  .map((d, i) =>
                    d.observed !== null ? `${xFor(i)},${yFor(d.observed)}` : null
                  )
                  .filter(Boolean)
                  .join(" ");

                const predPoints = series
                  .map((d, i) =>
                    d.predicted !== null
                      ? `${xFor(i)},${yFor(d.predicted)}`
                      : null
                  )
                  .filter(Boolean)
                  .join(" ");

                const ticks = [0, Math.round(maxVal / 2), maxVal];

                return (
                  <svg
                    viewBox={`0 0 ${w} ${h}`}
                    className="w-full h-auto overflow-visible"
                    role="img"
                    aria-label={`Grafik prediksi LSTM 24 jam untuk ${activeVolcano.name}`}
                  >
                    {ticks.map((tick) => (
                      <g key={tick}>
                        <line
                          x1={padL}
                          x2={w - padR}
                          y1={yFor(tick)}
                          y2={yFor(tick)}
                          stroke="#e2e8f0"
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 4}
                          y={yFor(tick) + 3}
                          textAnchor="end"
                          fontSize="10"
                          fill="#475569"
                        >
                          {tick}
                        </text>
                      </g>
                    ))}
                    <line
                      x1={xFor(6)}
                      x2={xFor(6)}
                      y1={padT}
                      y2={h - padB}
                      stroke="#dc2626"
                      strokeDasharray="3 3"
                    />
                    <polyline
                      fill="none"
                      stroke="#141920"
                      strokeWidth="2.4"
                      points={obsPoints}
                    />
                    <polyline
                      fill="none"
                      stroke="#c2410c"
                      strokeWidth="2.4"
                      strokeDasharray="4 2"
                      points={predPoints}
                    />
                    {series.map((pt, idx) => {
                      const val = pt.observed ?? pt.predicted ?? 0;
                      return (
                        <g key={pt.hourLabel}>
                          <circle
                            cx={xFor(idx)}
                            cy={yFor(val)}
                            r={hoveredLstmIdx === idx ? 5 : 3}
                            fill={pt.observed !== null ? "#141920" : "#c2410c"}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredLstmIdx(idx)}
                            onMouseLeave={() => setHoveredLstmIdx(null)}
                          />
                          {idx % 2 === 0 && (
                            <text
                              x={xFor(idx)}
                              y={h - 4}
                              textAnchor="middle"
                              fontSize="10"
                              fill="#475569"
                            >
                              {pt.hourLabel}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}

              {hoveredLstmIdx !== null &&
                activeVolcano.lstmForecast[hoveredLstmIdx] && (
                  <div className="text-xs font-mono-tabular text-slate-700 bg-slate-100 px-2.5 py-1.5 rounded-lg">
                    {activeVolcano.lstmForecast[hoveredLstmIdx].hourLabel}:{" "}
                    {activeVolcano.lstmForecast[hoveredLstmIdx].observed ??
                      activeVolcano.lstmForecast[hoveredLstmIdx].predicted}{" "}
                    kejadian
                  </div>
                )}

              {userMode === "analyst" && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 font-mono-tabular text-xs">
                  <div>
                    <div className="text-slate-500">MAE</div>
                    <div className="font-extrabold">
                      {activeVolcano.lstmMetrics.mae}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Poisson Dev.</div>
                    <div className="font-extrabold">
                      {activeVolcano.lstmMetrics.poissonDeviance}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Total 24j</div>
                    <div className="font-extrabold text-[#c2410c]">
                      {activeVolcano.lstmMetrics.expectedNext24hTotal}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => openPanelFor("eruption-list")}
              className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 text-[#141920] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Lihat Daftar Semua Gunung Api (MAGMA)
            </button>
          </div>
        )}

        {panelContext === "earthquake" && (
          <div className="space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-[#dc2626]" />
              Kejadian Gempa & Intensitas ShakeMap (BMKG)
            </h2>
            <div className="divide-y divide-slate-200 bg-white rounded-xl overflow-hidden">
              {EARTHQUAKES.map((eq) => (
                <button
                  key={eq.id}
                  type="button"
                  onClick={() => {
                    setSelectedQuakeId(eq.id, true);
                    focusMapOn(eq.coordinates);
                  }}
                  className={`w-full text-left p-3 cursor-pointer transition-colors ${
                    eq.id === activeQuake.id ? "bg-red-50" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#141920]">
                      {eq.title}
                    </span>
                    <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-full bg-[#dc2626] text-white">
                      M{eq.magnitude.toFixed(1)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    {eq.timeWib} • Kedalaman {eq.depthKm} km • {eq.mmiMax}
                  </div>
                  <div className="text-xs text-slate-700 mt-1">
                    Gunung terdekat: {eq.nearestVolcano}
                  </div>
                </button>
              ))}
            </div>

            <div className="bg-white rounded-xl p-3 space-y-2">
              <div className="text-xs font-bold text-[#141920]">
                Distribusi Guncangan ({activeQuake.title})
              </div>
              {activeQuake.shakeContours.map((c) => (
                <div
                  key={c.mmi}
                  className="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-100 last:border-0"
                >
                  <span className="font-bold" style={{ color: c.color }}>
                    {c.mmi} (Radius {c.radiusKm} km)
                  </span>
                  <span className="text-slate-600 text-right">{c.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {panelContext === "ash" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-center bg-white rounded-xl p-3">
              <div>
                <div className="font-mono-tabular text-lg font-extrabold text-[#c2410c]">
                  2.300
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  Penerbangan Terganggu
                </div>
              </div>
              <div>
                <div className="font-mono-tabular text-lg font-extrabold text-[#141920]">
                  270.337
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  Penumpang Terdampak
                </div>
              </div>
            </div>

            {userMode === "analyst" && (
              <div className="bg-white rounded-xl p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold mb-1">
                  <Wind className="w-4 h-4 text-blue-700" />
                  <span>Profil Angin Atmosfer (Open-Meteo)</span>
                </div>
                {ATMOSPHERIC_WINDS.map((w) => (
                  <div
                    key={w.pressureHpa}
                    className="flex justify-between text-xs font-mono-tabular py-1 border-b border-slate-100 last:border-0"
                  >
                    <span>
                      {w.altitudeM.toLocaleString("id-ID")} m ({w.pressureHpa} hPa)
                    </span>
                    <span className="font-bold">
                      {w.speedKmh} km/j {w.directionCardinal}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1.5 bg-slate-200 p-1 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setAshTab("districts")}
                className={`flex-1 py-1.5 rounded-lg cursor-pointer ${
                  ashTab === "districts"
                    ? "bg-white text-[#141920]"
                    : "text-slate-700"
                }`}
              >
                15 Kecamatan
              </button>
              <button
                type="button"
                onClick={() => setAshTab("airports")}
                className={`flex-1 py-1.5 rounded-lg cursor-pointer ${
                  ashTab === "airports"
                    ? "bg-white text-[#141920]"
                    : "text-slate-700"
                }`}
              >
                8 Bandara
              </button>
            </div>

            <div className="divide-y divide-slate-200 bg-white rounded-xl overflow-hidden">
              {ashTab === "districts"
                ? AFFECTED_DISTRICTS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => focusMapOn(d.coordinates)}
                      className="w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-orange-50 cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#141920]">
                          Kec. {d.name}
                        </div>
                        <div className="text-xs text-slate-600">
                          {d.regency}, {d.province}
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular text-xs">
                        <span className="font-bold text-[#c2410c]">
                          Abu {d.ashIntensity}
                        </span>
                        <div className="text-slate-600">{d.mmiScale}</div>
                      </div>
                    </button>
                  ))
                : AFFECTED_AIRPORTS.map((ap) => (
                    <button
                      key={ap.iata}
                      type="button"
                      onClick={() => focusMapOn(ap.coordinates)}
                      className="w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-orange-50 cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#141920] flex items-center gap-1.5">
                          <Plane className="w-3.5 h-3.5 text-[#c2410c]" />
                          {ap.name} ({ap.iata})
                        </div>
                        <div className="text-xs text-slate-600">{ap.city}</div>
                      </div>
                      <div className="text-right font-mono-tabular text-xs">
                        <span className="font-bold text-[#dc2626]">
                          {ap.status}
                        </span>
                        <div className="text-slate-600">
                          {ap.impactedFlights.toLocaleString("id-ID")} flight
                        </div>
                      </div>
                    </button>
                  ))}
            </div>
          </div>
        )}

        {panelContext === "route" && activeScenario && threatened && (
          <div className="space-y-3">
            {/* Google Maps-style Route Comparison Cards */}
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

              {/* Turn-by-turn navigation steps */}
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
                      <span className="font-mono-tabular font-bold shrink-0">
                        {step.distanceText}
                      </span>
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
    </aside>
  );
}
