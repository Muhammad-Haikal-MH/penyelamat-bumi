"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Building2,
  CloudFog,
  Flame,
  MapPin,
  Plane,
  Play,
  ShieldAlert,
  TrendingUp,
  Wind,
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
  VOLCANO_LEVEL_META,
  VOLCANOES,
} from "@/data/mockGeohazard";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function DirectoryPortal() {
  const [volcanoFilter, setVolcanoFilter] = useState<number | "all">("all");
  const [ashSection, setAshSection] = useState<"districts" | "airports">(
    "districts"
  );

  const activeNavTab = useSuaraBumiStore((s) => s.activeNavTab);
  const selectNavTab = useSuaraBumiStore((s) => s.selectNavTab);
  const selectedVolcanoId = useSuaraBumiStore((s) => s.selectedVolcanoId);
  const setSelectedVolcanoId = useSuaraBumiStore((s) => s.setSelectedVolcanoId);
  const selectedQuakeId = useSuaraBumiStore((s) => s.selectedQuakeId);
  const setSelectedQuakeId = useSuaraBumiStore((s) => s.setSelectedQuakeId);
  const forecastHourIndex = useSuaraBumiStore((s) => s.forecastHourIndex);
  const userMode = useSuaraBumiStore((s) => s.userMode);

  const viewVolcanoOnMap = useSuaraBumiStore((s) => s.viewVolcanoOnMap);
  const simulateEruptionOnMap = useSuaraBumiStore(
    (s) => s.simulateEruptionOnMap
  );
  const viewQuakeOnMap = useSuaraBumiStore((s) => s.viewQuakeOnMap);
  const viewAshOnMap = useSuaraBumiStore((s) => s.viewAshOnMap);
  const simulateAshTimeline = useSuaraBumiStore((s) => s.simulateAshTimeline);

  const isDirectoryOpen =
    activeNavTab === "eruption" ||
    activeNavTab === "earthquake" ||
    activeNavTab === "ash";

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

  const filteredVolcanoes = useMemo(
    () =>
      volcanoFilter === "all"
        ? VOLCANOES
        : VOLCANOES.filter((v) => v.level === volcanoFilter),
    [volcanoFilter]
  );

  const presenterData = useMemo(() => {
    if (activeNavTab === "earthquake") {
      return {
        heading: `Buletin Gempa: ${activeQuake.title}`,
        sub: `${activeQuake.timeWib} • Magnitudo ${activeQuake.magnitude.toFixed(
          1
        )} • Kedalaman ${activeQuake.depthKm} km`,
        sentences: activeQuake.broadcastScript,
      };
    }
    if (activeNavTab === "ash") {
      return {
        heading: "Buletin Sebaran Abu Vulkanik Nasional",
        sub: `${activeAshFrame.label} • 15 Kecamatan & 8 Bandara Terdampak`,
        sentences: [
          activeAshFrame.headline,
          "Sebaran abu Anak Krakatau bergerak ke timur-tenggara menuju Banten, Jabodetabek, hingga Bandung Raya sesuai pola angin atmosfer Open-Meteo.",
          "Sebanyak 8 bandara terdampak dengan gangguan sekitar 2.300 penerbangan. Masyarakat di wilayah terpapar diimbau memakai masker N95.",
        ],
      };
    }
    return {
      heading: `Buletin Erupsi: ${activeVolcano.name}`,
      sub: `Level ${activeVolcano.level} ${activeVolcano.levelLabel} • ${activeVolcano.province}`,
      sentences: activeVolcano.broadcastScript,
    };
  }, [activeNavTab, activeQuake, activeAshFrame, activeVolcano]);

  if (!isDirectoryOpen) return null;

  return (
    <section
      aria-label="Direktori Pemantauan Kebencanaan Indonesia"
      className="fixed inset-0 z-20 bg-[#f4f6f8] text-[#141920] pt-[122px] lg:pt-[76px] pb-[64px] overflow-y-auto"
    >
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-4 space-y-5">
        {/* Directory Header Band */}
        <div className="bg-white rounded-2xl border border-slate-200 px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#141920] flex items-center gap-2">
              {activeNavTab === "eruption" && (
                <>
                  <Flame className="w-5 h-5 text-[#c2410c] shrink-0" />
                  <span>Pemantauan Gunung Api Indonesia (MAGMA)</span>
                </>
              )}
              {activeNavTab === "earthquake" && (
                <>
                  <Activity className="w-5 h-5 text-[#dc2626] shrink-0" />
                  <span>Kegempaan Nasional & Peta Guncangan (BMKG)</span>
                </>
              )}
              {activeNavTab === "ash" && (
                <>
                  <CloudFog className="w-5 h-5 text-[#c2410c] shrink-0" />
                  <span>Prakiraan Sebaran Abu Vulkanik & Dampak Wilayah</span>
                </>
              )}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {activeNavTab === "eruption" &&
                "Ringkasan status tingkat aktivitas Level I–IV se-Indonesia, rekomendasi resmi, dan prediksi kegempaan 24 jam. Pilih gunung untuk melihat atau mensimulasikan di peta 3D."}
              {activeNavTab === "earthquake" &&
                "Informasi gempa terkini beserta estimasi intensitas guncangan (MMI) dan keterkaitannya dengan aktivitas gunung api."}
              {activeNavTab === "ash" &&
                "Pemodelan lintasan abu atmosferik pada ketinggian 1.500–9.000 mdpl beserta daftar kecamatan dan bandara terdampak."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeNavTab === "ash" && (
              <button
                type="button"
                onClick={simulateAshTimeline}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Simulasikan di Peta 3D</span>
              </button>
            )}
            <button
              type="button"
              data-primary-action="true"
              onClick={() => selectNavTab("map")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Peta 3D</span>
            </button>
          </div>
        </div>

        {/* Main 2-Column Responsive Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 8 Columns: Structured Directory Data */}
          <div className="lg:col-span-8 space-y-4">
            {/* 1. ERUPTION DIRECTORY */}
            {activeNavTab === "eruption" && (
              <>
                {/* MAGMA Status Summary Filter Bar */}
                <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setVolcanoFilter("all")}
                      className={`px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                        volcanoFilter === "all"
                          ? "bg-[#141920] text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      Semua ({MAGMA_STATUS_SUMMARY.totalMonitored} Terpantau)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVolcanoFilter(4)}
                      className={`px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                        volcanoFilter === 4
                          ? "bg-[#dc2626] text-white"
                          : "bg-red-50 text-[#b91c1c] hover:bg-red-100"
                      }`}
                    >
                      Lv IV Awas ({MAGMA_STATUS_SUMMARY.level4Count})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVolcanoFilter(3)}
                      className={`px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                        volcanoFilter === 3
                          ? "bg-[#c2410c] text-white"
                          : "bg-orange-50 text-[#c2410c] hover:bg-orange-100"
                      }`}
                    >
                      Lv III Siaga ({MAGMA_STATUS_SUMMARY.level3Count})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVolcanoFilter(2)}
                      className={`px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                        volcanoFilter === 2
                          ? "bg-[#eab308] text-[#141920]"
                          : "bg-amber-50 text-amber-900 hover:bg-amber-100"
                      }`}
                    >
                      Lv II Waspada ({MAGMA_STATUS_SUMMARY.level2Count})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVolcanoFilter(1)}
                      className={`px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                        volcanoFilter === 1
                          ? "bg-[#15803d] text-white"
                          : "bg-emerald-50 text-[#15803d] hover:bg-emerald-100"
                      }`}
                    >
                      Lv I Normal ({MAGMA_STATUS_SUMMARY.level1Count})
                    </button>
                  </div>
                </div>

                {/* Volcano Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredVolcanoes.map((v) => {
                    const meta = VOLCANO_LEVEL_META[v.level];
                    const isSelected = activeVolcano.id === v.id;
                    return (
                      <article
                        key={v.id}
                        className={`bg-white rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-shadow ${
                          isSelected
                            ? "border-[#c2410c] shadow-md"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <VolcanoAnimatedSvg level={v.level} size={46} />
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

                          {/* Key Technical Metrics */}
                          <div className="grid grid-cols-3 gap-2 text-center bg-[#f4f6f8] rounded-xl p-2 font-mono-tabular">
                            <div>
                              <div className="text-xs font-extrabold text-[#141920]">
                                {v.safeRadiusKm} km
                              </div>
                              <div className="text-xs text-slate-600">
                                Radius Aman
                              </div>
                            </div>
                            <div>
                              <div className="text-xs font-extrabold text-[#141920]">
                                {v.ashColumnHeightM > 0
                                  ? `${v.ashColumnHeightM.toLocaleString(
                                      "id-ID"
                                    )} m`
                                  : "Nihil"}
                              </div>
                              <div className="text-xs text-slate-600">
                                Kolom Abu
                              </div>
                            </div>
                            <div>
                              <div className="text-xs font-extrabold text-[#c2410c]">
                                {v.lstmMetrics.expectedNext24hTotal}
                              </div>
                              <div className="text-xs text-slate-600">
                                Prediksi 24j
                              </div>
                            </div>
                          </div>

                          <p className="text-xs text-slate-700 leading-relaxed">
                            {v.visualSummary}
                          </p>
                          <p className="text-xs font-semibold text-[#141920] bg-slate-100 rounded-lg px-3 py-2">
                            Rekomendasi: {v.officialRecommendation}
                          </p>

                          {userMode === "analyst" && (
                            <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-600 pt-1">
                              <span>VONA: {v.aviationColor}</span>
                              <span>MAE LSTM: {v.lstmMetrics.mae}</span>
                              <span>
                                Poisson: {v.lstmMetrics.poissonDeviance}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Clear Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() =>
                              viewVolcanoOnMap(v.id, v.coordinates)
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Lihat di Peta</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              simulateEruptionOnMap(v.id, v.coordinates)
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Simulasikan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedVolcanoId(v.id, false)
                            }
                            title="Baca & dengarkan buletin gunung ini"
                            className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer transition-colors"
                          >
                            <TrendingUp className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {/* 2. EARTHQUAKE DIRECTORY */}
            {activeNavTab === "earthquake" && (
              <div className="space-y-4">
                {EARTHQUAKES.map((q) => {
                  const selected = activeQuake.id === q.id;
                  return (
                    <article
                      key={q.id}
                      onClick={() => setSelectedQuakeId(q.id, false)}
                      className={`bg-white rounded-2xl border p-4 sm:p-5 space-y-3 cursor-pointer transition-shadow ${
                        selected
                          ? "border-[#dc2626] shadow-md"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-14 h-14 rounded-2xl bg-[#dc2626] text-white flex flex-col items-center justify-center shrink-0 font-mono-tabular">
                            <span className="text-base font-extrabold leading-none">
                              M{q.magnitude.toFixed(1)}
                            </span>
                            <span className="text-xs opacity-90 mt-1">
                              {q.depthKm} km
                            </span>
                          </div>
                          <div>
                            <h2 className="text-base font-extrabold text-[#141920]">
                              {q.title}
                            </h2>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {q.timeWib} • Dekat {q.nearestVolcano}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-full bg-red-50 text-[#b91c1c] text-xs font-extrabold">
                            Puncak {q.mmiMax}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-[#15803d] text-xs font-extrabold">
                            {q.tsunamiPotential
                              ? "Potensi Tsunami"
                              : "Tidak Tsunami"}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {q.summary}
                      </p>

                      {/* ShakeMap Contours */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {q.shakeContours.map((c) => (
                          <div
                            key={c.mmi}
                            className="bg-[#f4f6f8] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                style={{ backgroundColor: c.color }}
                                className="w-3 h-3 rounded-full shrink-0"
                              />
                              <span className="font-bold text-[#141920]">
                                {c.mmi} ({c.label})
                              </span>
                            </div>
                            <span className="font-mono-tabular font-bold text-slate-700">
                              ±{c.radiusKm} km
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            viewQuakeOnMap(q.id, q.coordinates);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Lihat ShakeMap di Peta</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* 3. ASH DISPERSION DIRECTORY */}
            {activeNavTab === "ash" && (
              <div className="space-y-4">
                {/* Executive Impact KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular">
                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                    <div className="text-lg font-extrabold text-[#141920]">
                      15
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Kecamatan Terdampak
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                    <div className="text-lg font-extrabold text-[#c2410c]">
                      8
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Bandara Terdampak
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                    <div className="text-lg font-extrabold text-[#141920]">
                      ~2.300
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Penerbangan Terganggu
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                    <div className="text-lg font-extrabold text-[#b91c1c]">
                      270.337
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Penumpang Terdampak
                    </div>
                  </div>
                </div>

                {/* Open-Meteo Wind Layers */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                    <Wind className="w-4 h-4 text-[#c2410c]" />
                    Profil Angin Atmosfer (Open-Meteo Multi-Ketinggian)
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono-tabular">
                    {ATMOSPHERIC_WINDS.map((w) => (
                      <div
                        key={w.altitudeM}
                        className="bg-[#f4f6f8] rounded-xl p-3 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-extrabold text-[#141920]">
                            {w.altitudeM.toLocaleString("id-ID")} mdpl
                          </div>
                          <div className="text-slate-600">
                            {w.pressureHpa} hPa
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-extrabold text-[#c2410c]">
                            {w.speedKmh} km/j
                          </div>
                          <div className="text-slate-600">
                            {w.directionCardinal}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Switch between 15 Districts & 8 Airports */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setAshSection("districts")}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                          ashSection === "districts"
                            ? "bg-[#141920] text-white"
                            : "text-slate-700"
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>15 Kecamatan Terdampak</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAshSection("airports")}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                          ashSection === "airports"
                            ? "bg-[#141920] text-white"
                            : "text-slate-700"
                        }`}
                      >
                        <Plane className="w-3.5 h-3.5" />
                        <span>8 Bandara Terdampak</span>
                      </button>
                    </div>
                  </div>

                  {ashSection === "districts" ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {AFFECTED_DISTRICTS.map((d) => (
                        <div
                          key={d.id}
                          className="bg-[#f4f6f8] rounded-xl p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[#141920] truncate">
                              Kec. {d.name}
                            </div>
                            <div className="text-xs text-slate-600 truncate">
                              {d.regency} • {d.province}
                            </div>
                            <div className="text-xs text-slate-700 font-mono-tabular mt-1">
                              Abu: <strong>{d.ashIntensity}</strong> •{" "}
                              {d.mmiScale} • T+{d.onsetHour}j
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              viewAshOnMap(
                                d.coordinates,
                                Math.min(4, Math.floor(d.onsetHour / 3))
                              )
                            }
                            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Peta</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {AFFECTED_AIRPORTS.map((ap) => (
                        <div
                          key={ap.iata}
                          className="bg-[#f4f6f8] rounded-xl p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-[#b91c1c] text-white font-mono-tabular text-xs font-extrabold">
                                {ap.iata}
                              </span>
                              <span className="text-xs font-extrabold text-[#141920] truncate">
                                {ap.name}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 mt-1">
                              {ap.city} •{" "}
                              <strong className="text-[#c2410c]">
                                {ap.status}
                              </strong>
                            </div>
                            <div className="text-xs font-mono-tabular text-slate-700 mt-0.5">
                              {ap.impactedFlights.toLocaleString("id-ID")}{" "}
                              penerbangan •{" "}
                              {ap.impactedPassengers.toLocaleString("id-ID")}{" "}
                              penumpang
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => viewAshOnMap(ap.coordinates)}
                            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Peta</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right 4 Columns: Sticky Virtual Presenter Studio & Bulletin */}
          <aside className="lg:col-span-4 lg:sticky lg:top-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#141920] flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-[#c2410c]" />
                    <span>{presenterData.heading}</span>
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {presenterData.sub}
                  </p>
                </div>
              </div>

              <VirtualPresenter3D
                sentences={presenterData.sentences}
                contextLabel={presenterData.heading}
              />
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
