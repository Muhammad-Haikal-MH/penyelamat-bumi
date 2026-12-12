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
  evaluateLocationAgainstSimulation,
  isScenarioThreatened,
  resolveActiveScenario,
} from "@/lib/geoUtils";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function UnifiedSidePanel() {
  const activeNavTab = useSuaraBumiStore((s) => s.activeNavTab);
  const selectNavTab = useSuaraBumiStore((s) => s.selectNavTab);
  const isPanelOpen = useSuaraBumiStore((s) => s.isPanelOpen);
  const closePanel = useSuaraBumiStore((s) => s.closePanel);
  const openPanelFor = useSuaraBumiStore((s) => s.openPanelFor);
  const panelContext = useSuaraBumiStore((s) => s.panelContext);
  const activeSimulation = useSuaraBumiStore((s) => s.activeSimulation);
  const startEruptionSimulation = useSuaraBumiStore(
    (s) => s.startEruptionSimulation
  );
  const startEarthquakeSimulation = useSuaraBumiStore(
    (s) => s.startEarthquakeSimulation
  );
  const stopSimulation = useSuaraBumiStore((s) => s.stopSimulation);

  const userMode = useSuaraBumiStore((s) => s.userMode);
  const selectedLocationId = useSuaraBumiStore((s) => s.selectedLocationId);
  const locationSource = useSuaraBumiStore((s) => s.locationSource);
  const customGpsScenario = useSuaraBumiStore((s) => s.customGpsScenario);
  const setSelectedLocationId = useSuaraBumiStore(
    (s) => s.setSelectedLocationId
  );
  const clearLocation = useSuaraBumiStore((s) => s.clearLocation);
  const selectedVolcanoId = useSuaraBumiStore((s) => s.selectedVolcanoId);
  const selectedQuakeId = useSuaraBumiStore((s) => s.selectedQuakeId);
  const viewVolcanoOnMap = useSuaraBumiStore((s) => s.viewVolcanoOnMap);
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

  const locationEvalForVolcano = useMemo(
    () =>
      activeScenario
        ? evaluateLocationAgainstSimulation(activeScenario.coordinates, {
            kind: "eruption",
            volcanoId: activeVolcano.id,
          })
        : null,
    [activeScenario, activeVolcano.id]
  );

  const locationEvalForQuake = useMemo(
    () =>
      activeScenario
        ? evaluateLocationAgainstSimulation(activeScenario.coordinates, {
            kind: "earthquake",
            quakeId: activeQuake.id,
          })
        : null,
    [activeScenario, activeQuake.id]
  );

  const locationEvalForSim = useMemo(
    () =>
      activeScenario && activeSimulation
        ? evaluateLocationAgainstSimulation(
            activeScenario.coordinates,
            activeSimulation
          )
        : null,
    [activeScenario, activeSimulation]
  );

  const contextMeta = useMemo(() => {
    if (panelContext === "volcano-detail") {
      const meta = VOLCANO_LEVEL_META[activeVolcano.level];
      return {
        badge: `LV ${activeVolcano.level} ${meta.label.toUpperCase()}`,
        badgeBg: meta.color,
        badgeText: activeVolcano.level === 2 ? "#141920" : "#ffffff",
        title: activeVolcano.name,
        subtitle: `${activeVolcano.province} • ${activeVolcano.elevationM.toLocaleString(
          "id-ID"
        )} mdpl`,
        sentences: activeVolcano.broadcastScript,
      };
    }
    if (panelContext === "earthquake") {
      return {
        badge: `M${activeQuake.magnitude.toFixed(1)} • ${
          activeQuake.sourceType === "vulkanik" ? "VULKANIK" : "TEKTONIK"
        }`,
        badgeBg: activeQuake.sourceType === "vulkanik" ? "#c2410c" : "#dc2626",
        badgeText: "#ffffff",
        title: activeQuake.title,
        subtitle: `${activeQuake.timeWib} • Kedalaman ${activeQuake.depthKm} km`,
        sentences: activeQuake.broadcastScript,
      };
    }
    if (panelContext === "route" && activeScenario) {
      return {
        badge: `RUTE AMAN • ${activeScenario.route.dijkstra.durationMin} MENIT`,
        badgeBg: "#15803d",
        badgeText: "#ffffff",
        title: `Evakuasi dari ${activeScenario.route.originLabel}`,
        subtitle: `Tujuan: ${activeScenario.route.shelterLabel}`,
        sentences: [
          `Panduan rute evakuasi aman dari ${activeScenario.route.originLabel} menuju ${activeScenario.route.shelterLabel}.`,
          `Ikuti jalur hijau Dijkstra sepanjang ${activeScenario.route.dijkstra.distanceKm} kilometer dengan estimasi waktu ${activeScenario.route.dijkstra.durationMin} menit.`,
          "Hindari jalur merah putus-putus karena melintasi koridor rawan retakan pascagempa.",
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
        sentences: activeScenario.broadcastSentences,
      };
    }
    const v = VOLCANOES[0];
    return {
      badge: `LV ${v.level} ${v.levelLabel.toUpperCase()}`,
      badgeBg: VOLCANO_LEVEL_META[v.level].color,
      badgeText: "#ffffff",
      title: v.name,
      subtitle: v.province,
      sentences: v.broadcastScript,
    };
  }, [
    panelContext,
    activeVolcano,
    activeQuake,
    activeScenario,
    locationSource,
  ]);

  // DirectoryPortal renders on updates/directory so only ONE VirtualPresenter3D exists
  if (activeNavTab !== "map" && activeNavTab !== "route") {
    return null;
  }

  // Clean resting bar over initial/live map
  if (!isPanelOpen) {
    return (
      <div className="fixed top-[122px] lg:top-[76px] left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        {/* Left: Simulation location presets for demo + stop simulation chip */}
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

        {/* Right Status / CTA Bar */}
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
              <span className="hidden xl:inline text-xs text-slate-600 truncate max-w-[220px]">
                •{" "}
                {locationEvalForSim
                  ? locationEvalForSim.affected
                    ? "Terdampak Simulasi"
                    : "Aman — Tidak Terkena"
                  : threatened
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
            ) : (
              <button
                type="button"
                data-primary-action="true"
                onClick={() =>
                  viewVolcanoOnMap("anak-krakatau", VOLCANOES[0].coordinates)
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
              >
                <span>Info Krakatau</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const isSimulatingThisVolcano =
    (activeVolcano.eruptionPotential.simKind === "eruption" &&
      activeSimulation?.kind === "eruption" &&
      activeSimulation.volcanoId === activeVolcano.id) ||
    (activeVolcano.eruptionPotential.simKind === "quake" &&
      activeSimulation?.kind === "earthquake" &&
      activeSimulation.quakeId ===
        (activeVolcano.eruptionPotential.linkedQuakeId ?? ""));

  const isSimulatingThisQuake =
    activeSimulation?.kind === "earthquake" &&
    activeSimulation.quakeId === activeQuake.id;

  return (
    <motion.aside
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      aria-label="Panel Presenter dan Detail Informasi Kebencanaan"
      className="fixed z-30 bottom-[58px] left-2 right-2 md:left-auto md:top-[76px] md:bottom-[64px] md:right-3 md:w-[424px] max-h-[70vh] md:max-h-none rounded-2xl bg-[#f4f6f8] text-[#141920] shadow-[0_18px_44px_rgba(15,23,42,0.34)] flex flex-col overflow-hidden"
    >
      {/* Mobile Bottom-Sheet Handle */}
      <div className="md:hidden flex justify-center pt-2 pb-1 bg-[#ffffff]">
        <span className="w-10 h-1 rounded-full bg-slate-300" />
      </div>

      {/* Minimal Header Bar (Level/Status Badge + Title + Close) */}
      <div className="bg-[#ffffff] px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            style={{
              backgroundColor: contextMeta.badgeBg,
              color: contextMeta.badgeText,
            }}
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

      {/* Scrollable Body: PRESENTER AT VERY TOP, MAGMA/BMKG INFO IMMEDIATELY BELOW */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Skenario dan prediksi di panel ini adalah simulasi, bukan status atau rekomendasi resmi MAGMA Indonesia, PVMBG.
        </p>
        {/* 1. VIRTUAL PRESENTER ALWAYS AT THE TOP */}
        <VirtualPresenter3D
          sentences={contextMeta.sentences}
          contextLabel={contextMeta.title}
        />

        {/* 2A. VOLCANO DETAIL (MAGMA STYLE + POTENTIAL + SIMULATION CTA) */}
        {panelContext === "volcano-detail" && (
          <div className="space-y-3">
            {/* GPS Safety Evaluation Banner against this volcano */}
            {activeScenario && locationEvalForVolcano && (
              <div
                className={`rounded-xl p-3 border text-xs ${
                  locationEvalForVolcano.affected
                    ? "bg-[#fef2f2] border-[#dc2626] text-[#7f1d1d]"
                    : "bg-[#f0fdf4] border-[#15803d] text-[#14532d]"
                }`}
              >
                <div className="font-extrabold flex items-center gap-1.5">
                  {locationEvalForVolcano.affected ? (
                    <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#15803d] shrink-0" />
                  )}
                  <span>{locationEvalForVolcano.title}</span>
                </div>
                <p className="mt-1 leading-relaxed">
                  {locationEvalForVolcano.detail}
                </p>
              </div>
            )}

            {/* MAGMA Identity & Metrics Card */}
            <div className="bg-white rounded-xl p-3.5 space-y-3 border border-slate-200">
              <div className="flex items-center gap-2.5">
                <VolcanoAnimatedSvg level={activeVolcano.level} size={42} />
                <div>
                  <div className="text-sm font-extrabold text-[#141920]">
                    {activeVolcano.name}
                  </div>
                  <div className="text-xs text-slate-600">
                    {activeVolcano.province} •{" "}
                    {activeVolcano.elevationM.toLocaleString("id-ID")} mdpl
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-[#f4f6f8] rounded-xl p-2.5 text-center font-mono-tabular">
                <div>
                  <div className="text-xs font-extrabold text-[#141920]">
                    {activeVolcano.safeRadiusKm} km
                  </div>
                  <div className="text-xs text-slate-600">Radius Demo</div>
                </div>
                <div>
                  <div className="text-xs font-extrabold text-[#141920]">
                    {activeVolcano.ashColumnHeightM > 0
                      ? `${activeVolcano.ashColumnHeightM.toLocaleString("id-ID")} m`
                      : "Nihil"}
                  </div>
                  <div className="text-xs text-slate-600">Kolom Abu</div>
                </div>
                <div>
                  <div className="text-xs font-extrabold text-[#c2410c]">
                    {activeVolcano.aviationColor}
                  </div>
                  <div className="text-xs text-slate-600">VONA</div>
                </div>
              </div>

              {/* Potential Eruption OR Volcanic Quake OR Stable Status */}
              <div
                className={`rounded-xl p-3 space-y-1.5 text-xs border ${
                  activeVolcano.eruptionPotential.simKind === "none"
                    ? "bg-[#f0fdf4] border-[#15803d]/40"
                    : "bg-orange-50/80 border-orange-200"
                }`}
              >
                <div
                  className={`font-extrabold flex items-center justify-between gap-2 ${
                    activeVolcano.eruptionPotential.simKind === "none"
                      ? "text-[#14532d]"
                      : "text-[#9a3412]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    {activeVolcano.eruptionPotential.simKind === "quake" ? (
                      <Activity className="w-3.5 h-3.5" />
                    ) : activeVolcano.eruptionPotential.simKind === "none" ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Flame className="w-3.5 h-3.5" />
                    )}
                    Prakiraan: {activeVolcano.eruptionPotential.status}
                  </span>
                  {activeVolcano.eruptionPotential.simKind === "eruption" && (
                    <span className="inline-flex items-center gap-1">
                      <Compass className="w-3.5 h-3.5" />
                      {activeVolcano.eruptionPotential.windHeadingLabel}
                    </span>
                  )}
                </div>
                <p className="text-slate-700 leading-relaxed">
                  {activeVolcano.eruptionPotential.next24hSummary}
                </p>
                {activeVolcano.eruptionPotential.simKind === "eruption" && (
                  <div className="text-slate-700 font-semibold">
                    Arah sebaran abu:{" "}
                    {activeVolcano.eruptionPotential.predictedAffectedCities.join(
                      ", "
                    )}
                  </div>
                )}
              </div>

              {/* Single Focused Demo Simulation CTA matching what the volcano predicts */}
              {activeVolcano.eruptionPotential.simKind === "none" ? (
                <div className="w-full py-2.5 px-3 rounded-xl bg-[#f0fdf4] border border-[#15803d] text-[#14532d] text-xs font-bold inline-flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
                  <span>Simulasi Status Normal (Stabil)</span>
                </div>
              ) : isSimulatingThisVolcano ? (
                <button
                  type="button"
                  data-primary-action="true"
                  onClick={stopSimulation}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>
                    {activeVolcano.eruptionPotential.simKind === "quake"
                      ? "Hentikan Simulasi Gempa Vulkanik"
                      : "Hentikan Simulasi Erupsi & Arah Abu"}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  data-primary-action="true"
                  onClick={() => {
                    if (activeVolcano.eruptionPotential.simKind === "quake") {
                      startEarthquakeSimulation(
                        activeVolcano.eruptionPotential.linkedQuakeId ??
                          "eq-vulkanik-merapi"
                      );
                    } else {
                      startEruptionSimulation(activeVolcano.id);
                    }
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {activeVolcano.eruptionPotential.simKind === "quake"
                      ? "Demo Simulasi Gempa Vulkanik di Peta"
                      : "Demo Simulasi Erupsi & Arah Asap di Peta"}
                  </span>
                </button>
              )}

              {/* Official MAGMA Observation & Recommendation */}
              <div className="space-y-1.5 text-xs pt-1 border-t border-slate-100">
                <div className="font-extrabold text-slate-700">
                  Pengamatan Visual (Skenario Demo):
                </div>
                <p className="text-slate-700 leading-relaxed">
                  {activeVolcano.visualSummary}
                </p>
                <div className="font-extrabold text-slate-700 pt-1">
                  Rekomendasi Skenario Demo:
                </div>
                <p className="text-slate-800 bg-slate-100 rounded-lg p-2.5 leading-relaxed font-medium">
                  {activeVolcano.officialRecommendation}
                </p>
              </div>
            </div>

            {/* Recharts LSTM 24-Hour Forecasting */}
            <div className="bg-white rounded-xl p-3.5 space-y-2 border border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#c2410c]" />
                  Prediksi Gempa Vulkanik LSTM 24j
                </h2>
                <span className="font-mono-tabular text-xs font-bold text-[#c2410c]">
                  {activeVolcano.lstmMetrics.expectedNext24hTotal} kejadian
                </span>
              </div>

              <LstmForecastChart
                series={activeVolcano.lstmForecast}
                volcanoName={activeVolcano.name}
                height={150}
              />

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
              onClick={() => selectNavTab("directory")}
              className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-[#141920] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Lihat Semua Gunung Api & Sebaran Abu</span>
            </button>
          </div>
        )}

        {/* 2B. EARTHQUAKE DETAIL (TEKTONIK VS VULKANIK + INARISK SIMULATION CTA) */}
        {panelContext === "earthquake" && (
          <div className="space-y-3">
            {activeScenario && locationEvalForQuake && (
              <div
                className={`rounded-xl p-3 border text-xs ${
                  locationEvalForQuake.affected
                    ? "bg-[#fef2f2] border-[#dc2626] text-[#7f1d1d]"
                    : "bg-[#f0fdf4] border-[#15803d] text-[#14532d]"
                }`}
              >
                <div className="font-extrabold flex items-center gap-1.5">
                  {locationEvalForQuake.affected ? (
                    <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#15803d] shrink-0" />
                  )}
                  <span>{locationEvalForQuake.title}</span>
                </div>
                <p className="mt-1 leading-relaxed">
                  {locationEvalForQuake.detail}
                </p>
              </div>
            )}

            <div className="bg-white rounded-xl p-3.5 space-y-3 border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                    activeQuake.sourceType === "vulkanik"
                      ? "bg-orange-100 text-[#9a3412]"
                      : "bg-red-100 text-[#991b1b]"
                  }`}
                >
                  {activeQuake.sourceLabel}
                </span>
                <span className="text-xs font-mono-tabular font-bold text-slate-600">
                  {activeQuake.mmiMax}
                </span>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">
                {activeQuake.summary}
              </p>

              {/* Simulation Toggle CTA */}
              {isSimulatingThisQuake ? (
                <button
                  type="button"
                  data-primary-action="true"
                  onClick={stopSimulation}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Hentikan Simulasi Zona Wilayah inaRISK</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-primary-action="true"
                  onClick={() => startEarthquakeSimulation(activeQuake.id)}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Demo Simulasi Zona Wilayah inaRISK di Peta</span>
                </button>
              )}

              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-[#dc2626]" />
                  Sebaran Intensitas Guncangan (ShakeMap):
                </div>
                {activeQuake.shakeContours.map((c) => (
                  <div
                    key={c.mmi}
                    className="flex items-center justify-between text-xs bg-[#f4f6f8] rounded-lg px-2.5 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: c.color }}
                        className="w-3 h-3 rounded-full shrink-0"
                      />
                      <span className="font-bold text-[#141920]">{c.mmi}</span>
                    </div>
                    <span className="font-mono-tabular text-slate-700 font-semibold">
                      ±{c.radiusKm} km
                    </span>
                  </div>
                ))}
              </div>

              {activeQuake.linkedVolcanoId && (
                <button
                  type="button"
                  onClick={() => {
                    const v = VOLCANOES.find(
                      (item) => item.id === activeQuake.linkedVolcanoId
                    );
                    if (v) viewVolcanoOnMap(v.id, v.coordinates);
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#9a3412] text-xs font-bold cursor-pointer"
                >
                  Lihat Gunung Api Terkait ({activeQuake.nearestVolcano})
                </button>
              )}
            </div>
          </div>
        )}

        {/* 2C. USER LOCATION SUMMARY */}
        {panelContext === "location" && activeScenario && (
          <div className="space-y-3">
            <div className="bg-white rounded-xl p-3.5 border border-slate-200 space-y-2">
              <div className="text-xs font-extrabold text-[#141920]">
                {activeScenario.headline}
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {userMode === "citizen"
                  ? activeScenario.citizenSummary
                  : activeScenario.analystSummary}
              </p>
            </div>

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
                <span>Langkah Mitigasi di Lokasi Anda</span>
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
                <span>Buka Rute Evakuasi Aman</span>
              </button>
            ) : (
              <div className="bg-[#f0fdf4] border border-[#15803d] rounded-xl p-3 space-y-2">
                <div className="text-xs font-extrabold text-[#14532d] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
                  <span>Lokasi Anda Aman — Tidak Akan Terkena Dampak</span>
                </div>
                <button
                  type="button"
                  data-primary-action="true"
                  onClick={() => selectNavTab("updates")}
                  className="w-full py-2 px-3 rounded-lg bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Pantau Info Terkini Nasional
                </button>
              </div>
            )}
          </div>
        )}

        {/* 2D. CONDITIONAL EVACUATION ROUTE */}
        {panelContext === "route" && activeScenario && threatened && (
          <div className="space-y-3">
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
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs text-[#14532d]"
                  >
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
    </motion.aside>
  );
}
