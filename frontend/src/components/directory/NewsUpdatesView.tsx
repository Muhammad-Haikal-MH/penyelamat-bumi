"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  BellRing,
  Clock,
  FileText,
  Flame,
  MapPin,
  Newspaper,
  Play,
  Radio,
  ShieldCheck,
  Volume2,
  Wind,
} from "lucide-react";
import {
  useDisasterFeedQuery,
  useMagmaAviationQuery,
  useMagmaCapFeedQuery,
  useMagmaEarthquakesQuery,
  useMagmaEruptionsQuery,
  useMagmaLatestEruptionQuery,
  useMagmaPressReleaseDetailQuery,
  useMagmaPressReleasesQuery,
  useMagmaStatisticsQuery,
} from "@/hooks/useDisasterQueries";
import {
  buildOfficialQuakeBroadcast,
  formatWibDateTime,
  stripHtmlToText,
} from "@/lib/magmaHelpers";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

type NewsFilter = "all" | "alerts" | "eruptions" | "earthquakes" | "press" | "demo";

interface NewsUpdatesViewProps {
  onSelectPresenterScript: (heading: string, sub: string, sentences: string[]) => void;
}

export default function NewsUpdatesView({
  onSelectPresenterScript,
}: NewsUpdatesViewProps) {
  const [filter, setFilter] = useState<NewsFilter>("all");
  const [expandedPressRoute, setExpandedPressRoute] = useState<string | null>(null);

  const selectOfficialQuake = useSuaraBumiStore((s) => s.selectOfficialQuake);
  const startEruptionSimulation = useSuaraBumiStore((s) => s.startEruptionSimulation);
  const startEarthquakeSimulation = useSuaraBumiStore((s) => s.startEarthquakeSimulation);

  const { data: stats } = useMagmaStatisticsQuery(true, 7);
  const { data: capFeed } = useMagmaCapFeedQuery();
  const latestVenId =
    capFeed?.data.entries
      .find((entry) => entry.id?.startsWith("urn:magma:ven:"))
      ?.id?.split(":")
      .at(-1) ?? null;
  const { data: capEruption } = useMagmaLatestEruptionQuery(latestVenId);
  const { data: eruptions } = useMagmaEruptionsQuery(true);
  const { data: aviation } = useMagmaAviationQuery(true);
  const { data: earthquakes } = useMagmaEarthquakesQuery(true);
  const { data: pressReleases } = useMagmaPressReleasesQuery(true);
  const { data: pressDetail, isFetching: loadingPressDetail } =
    useMagmaPressReleaseDetailQuery(expandedPressRoute);
  const { data: demoFeed } = useDisasterFeedQuery();

  const eruptionItems = useMemo(() => eruptions?.data?.data ?? [], [eruptions]);
  const aviationItems = useMemo(() => aviation?.data?.data ?? [], [aviation]);
  const quakeItems = useMemo(() => earthquakes?.data?.data ?? [], [earthquakes]);
  const pressItems = useMemo(() => pressReleases?.data?.data ?? [], [pressReleases]);

  const filterTabs: { id: NewsFilter; label: string }[] = [
    { id: "all", label: "Semua Berita Resmi" },
    { id: "alerts", label: "Peringatan Aktif" },
    { id: "eruptions", label: "Letusan & Abu" },
    { id: "earthquakes", label: "Gempa Bumi" },
    { id: "press", label: "Klarifikasi Hoaks & Laporan" },
    { id: "demo", label: "Simulasi Prediksi (Demo)" },
  ];

  const hasAnyOfficial =
    Boolean(capFeed || capEruption || eruptions || aviation || earthquakes || pressReleases);

  return (
    <div className="space-y-4">
      {/* Summary & Attribution Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold text-[#c2410c] uppercase tracking-wide">
              Berita & Peringatan Resmi MAGMA Indonesia, PVMBG
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Ringkasan aktivitas terkini gunung api dan gempa bumi. SuaraBumi bukan kanal peringatan resmi PVMBG.
            </p>
          </div>
          {stats?.data && (
            <div className="flex items-center gap-2 text-xs font-mono-tabular">
              <span className="px-2.5 py-1 rounded-lg bg-[#f4f6f8] font-bold">
                VAR 7h: {stats.data.var ?? "—"}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#f4f6f8] font-bold">
                VEN: {stats.data.ven ?? "—"}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#f4f6f8] font-bold">
                VONA: {stats.data.vona ?? "—"}
              </span>
            </div>
          )}
        </div>

        {/* Clean Filter Pills */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 text-xs font-bold">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                filter === tab.id
                  ? tab.id === "demo"
                    ? "bg-[#c2410c] text-white"
                    : "bg-[#141920] text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!hasAnyOfficial && filter !== "demo" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 text-sm text-slate-600">
          Berita resmi MAGMA belum tersedia saat ini. Anda masih dapat membuka tab{" "}
          <strong>Simulasi Prediksi (Demo)</strong> untuk melihat skenario simulasi.
        </div>
      )}

      {/* 1. PERINGATAN AKTIF CAP */}
      {(filter === "all" || filter === "alerts") && capEruption && (
        <article className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full ${
                  capEruption.stale
                    ? "bg-amber-100 text-amber-900"
                    : capEruption.active
                    ? "bg-[#dc2626] text-white"
                    : "bg-slate-200 text-slate-800"
                }`}
              >
                <BellRing className="w-3.5 h-3.5" />
                {capEruption.stale
                  ? "DATA LAMA"
                  : capEruption.active
                  ? "PERINGATAN AKTIF"
                  : "ARSIP LAPORAN"}
              </span>
              <span className="text-slate-600 font-semibold">
                {capEruption.data.sent_at
                  ? formatWibDateTime(capEruption.data.sent_at)
                  : formatWibDateTime(capEruption.fetched_at)}
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                onSelectPresenterScript(
                  capEruption.data.headline ?? "Peringatan Erupsi MAGMA",
                  `${capEruption.source} • ${capEruption.data.status ?? "Resmi"}`,
                  [
                    `Berita resmi MAGMA Indonesia PVMBG: ${capEruption.data.headline ?? "Laporan Erupsi"}.`,
                    stripHtmlToText(capEruption.data.description) ||
                      "Laporan letusan tercatat oleh pos pengamatan PVMBG.",
                    capEruption.data.recommendation
                      ? `Rekomendasi resmi: ${stripHtmlToText(capEruption.data.recommendation).split("\n")[0]}`
                      : "Ikuti arahan resmi petugas di lapangan.",
                  ]
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#141920] text-xs font-bold cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#c2410c]" />
              <span>Bacakan Berita</span>
            </button>
          </div>

          <h2 className="text-base font-extrabold text-[#141920]">
            {capEruption.data.headline}
          </h2>

          {capEruption.data.description && (
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              {stripHtmlToText(capEruption.data.description)}
            </p>
          )}

          {Number(capEruption.data.parameters.ash_height_m) > 0 && (
            <p className="text-xs font-bold text-[#c2410c]">
              Tinggi kolom abu di atas puncak: {capEruption.data.parameters.ash_height_m} meter
            </p>
          )}

          {capEruption.data.recommendation && (
            <div className="rounded-xl bg-[#f4f6f8] p-3 text-xs text-slate-800 whitespace-pre-line">
              <strong>Rekomendasi resmi:</strong>{" "}
              {stripHtmlToText(capEruption.data.recommendation)}
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            {capEruption.source} • Diambil {formatWibDateTime(capEruption.fetched_at)} •{" "}
            {capEruption.disclaimer}
          </p>
        </article>
      )}

      {/* Feed CAP Ringkas saat filter alerts */}
      {filter === "alerts" && capFeed && (
        <div className="space-y-2.5">
          {capFeed.data.entries.slice(0, 8).map((entry, idx) => (
            <article
              key={entry.id ?? idx}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <span className="font-bold text-[#c2410c]">
                  {capFeed.stale ? "Arsip Feed MAGMA" : "Feed Resmi MAGMA"}
                </span>
                <span>{formatWibDateTime(entry.updated_at)}</span>
              </div>
              <h3 className="text-sm font-extrabold text-[#141920]">{entry.title}</h3>
              {entry.summary && (
                <p className="text-xs text-slate-700 leading-relaxed">{entry.summary}</p>
              )}
            </article>
          ))}
        </div>
      )}

      {/* 2. LETUSAN (VEN) & ABU PENERBANGAN (VONA) */}
      {(filter === "all" || filter === "eruptions") && (eruptionItems.length > 0 || aviationItems.length > 0) && (
        <div className="space-y-3">
          {eruptionItems.slice(0, filter === "eruptions" ? 8 : 3).map((e) => {
            const descText =
              typeof e.deskripsi === "string"
                ? stripHtmlToText(e.deskripsi)
                : [e.deskripsi?.visual, e.deskripsi?.instrumental].filter(Boolean).join(" ");
            return (
              <article
                key={e.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-100 text-[#9a3412]">
                      <Flame className="w-3.5 h-3.5" />
                      Laporan Letusan (VEN)
                    </span>
                    {e.tingkat_aktivitas && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800">
                        {e.tingkat_aktivitas}
                      </span>
                    )}
                    <span className="text-slate-600">
                      {e.local_datetime ? `${e.local_datetime} ${e.time_zone ?? "WIB"}` : formatWibDateTime(e.iso_datetime)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onSelectPresenterScript(
                        `Laporan Letusan Gunung ${e.nama_gunung_api}`,
                        `${e.tingkat_aktivitas ?? "MAGMA Indonesia, PVMBG"}`,
                        [
                          `Laporan letusan resmi Gunung ${e.nama_gunung_api}, ${e.tingkat_aktivitas ?? ""}.`,
                          descText || "Erupsi terekam pada seismograf pos pengamatan PVMBG.",
                          e.rekomendasi
                            ? `Rekomendasi: ${stripHtmlToText(e.rekomendasi).split("\n")[0]}`
                            : "Patuhi radius aman yang ditetapkan PVMBG.",
                        ]
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#c2410c]" />
                    <span>Bacakan</span>
                  </button>
                </div>

                <h3 className="text-sm sm:text-base font-extrabold text-[#141920]">
                  Gunung {e.nama_gunung_api}
                </h3>
                {descText && <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{descText}</p>}
                {e.rekomendasi && (
                  <p className="text-xs text-slate-700 bg-[#f4f6f8] rounded-xl p-2.5 whitespace-pre-line">
                    <strong>Rekomendasi resmi:</strong> {stripHtmlToText(e.rekomendasi)}
                  </p>
                )}
                <p className="text-[11px] text-slate-500">
                  {eruptions?.source ?? "MAGMA Indonesia, PVMBG"} •{" "}
                  {eruptions?.stale ? "Data lama (arsip cache)" : `Diambil ${formatWibDateTime(eruptions?.fetched_at)}`} •{" "}
                  {eruptions?.disclaimer ?? "SuaraBumi bukan kanal peringatan resmi."}
                </p>
              </article>
            );
          })}

          {aviationItems.slice(0, filter === "eruptions" ? 6 : 2).map((v) => (
            <article
              key={v.uuid}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-[#141920]">
                  <Wind className="w-3.5 h-3.5 text-[#c2410c]" />
                  VONA Penerbangan • Kode {v.cu_code ?? "—"}
                </span>
                <span className="text-slate-600">{formatWibDateTime(v.issued_utc)}</span>
              </div>
              <h3 className="text-sm font-extrabold text-[#141920]">Gunung {v.volcano}</h3>
              <p className="text-xs text-slate-700">
                Tinggi kolom abu: {v.vch_summit ?? 0} m di atas puncak ({v.vch_asl ?? 0} m dpl).{" "}
                {v.description ?? v.vas ?? ""}
              </p>
              <p className="text-[11px] text-slate-500">
                {aviation?.source ?? "MAGMA Indonesia, PVMBG"} •{" "}
                {aviation?.stale ? "Data lama (arsip cache)" : `Diambil ${formatWibDateTime(aviation?.fetched_at)}`}
              </p>
            </article>
          ))}
        </div>
      )}

      {/* 3. KAJIAN GEMPA BUMI */}
      {(filter === "all" || filter === "earthquakes") && quakeItems.length > 0 && (
        <div className="space-y-3">
          {quakeItems.slice(0, filter === "earthquakes" ? 8 : 3).map((q) => (
            <article
              key={q.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-[#991b1b]">
                    <Activity className="w-3.5 h-3.5" />
                    {Number.isFinite(q.magnitude) ? `M${q.magnitude!.toFixed(1)}` : "Gempa"} •{" "}
                    {Number.isFinite(q.kedalaman) ? `${q.kedalaman} km` : "—"}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {q.berpotensi_tsunami ? "Berpotensi Tsunami" : "Tidak Berpotensi Tsunami"}
                  </span>
                  <span className="text-slate-600">
                    {q.local_datetime ? `${q.local_datetime} ${q.time_zone ?? "WIB"}` : "Waktu tidak tersedia"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectPresenterScript(
                        q.judul,
                        `Kajian Gempa MAGMA • M${q.magnitude?.toFixed(1) ?? "—"}`,
                        buildOfficialQuakeBroadcast(q)
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#c2410c]" />
                    <span>Bacakan</span>
                  </button>
                  {Number.isFinite(q.longitude) && Number.isFinite(q.latitude) && (
                    <button
                      type="button"
                      onClick={() => selectOfficialQuake(q.id, [q.longitude!, q.latitude!], true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#141920] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Peta</span>
                    </button>
                  )}
                </div>
              </div>

              <h3 className="text-sm sm:text-base font-extrabold text-[#141920]">{q.judul}</h3>
              {q.kota_terdekat && (
                <p className="text-xs font-semibold text-slate-600">Lokasi: {q.kota_terdekat}</p>
              )}
              {q.deskripsi && (
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed line-clamp-4">
                  {stripHtmlToText(q.deskripsi)}
                </p>
              )}
              <p className="text-[11px] text-slate-500">
                {earthquakes?.source ?? "MAGMA Indonesia, PVMBG"} •{" "}
                {earthquakes?.stale ? "Data lama (arsip cache)" : `Diambil ${formatWibDateTime(earthquakes?.fetched_at)}`} •{" "}
                {earthquakes?.disclaimer ?? "SuaraBumi bukan kanal peringatan resmi."}
              </p>
            </article>
          ))}
        </div>
      )}

      {/* 4. KLARIFIKASI HOAKS & LAPORAN KHUSUS */}
      {(filter === "all" || filter === "press") && pressItems.length > 0 && (
        <div className="space-y-3">
          {pressItems.slice(0, filter === "press" ? 10 : 3).map((item) => {
            const isExpanded = expandedPressRoute === item.route;
            const detailData =
              isExpanded && pressDetail?.data?.data?.route === item.route
                ? pressDetail.data.data
                : null;
            const detailText = stripHtmlToText(detailData?.content);

            return (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1d4ed8]">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Klarifikasi & Laporan Khusus
                    </span>
                    {item.letter_number && (
                      <span className="text-slate-600 font-mono-tabular">{item.letter_number}</span>
                    )}
                    <span className="text-slate-600">{formatWibDateTime(item.date)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPressRoute(isExpanded ? null : item.route)
                    }
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#141920] text-xs font-bold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#1d4ed8]" />
                    <span>{isExpanded ? "Tutup Isi" : "Baca Lengkap"}</span>
                  </button>
                </div>

                <div className="flex gap-3 items-start">
                  {item.thumbnail && (
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      loading="lazy"
                      className="w-20 h-16 rounded-lg object-cover border border-slate-200 shrink-0 hidden sm:block"
                    />
                  )}
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-[#141920]">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {item.volcano?.name ? `Gunung ${item.volcano.name} • ` : ""}
                      {item.author ? `Penulis: ${item.author}` : "PVMBG"}
                    </p>
                  </div>
                </div>

                {isExpanded && (
                  <div className="rounded-xl bg-[#f4f6f8] p-3.5 space-y-2 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                    {loadingPressDetail && !detailData ? (
                      <span>Memuat isi laporan resmi…</span>
                    ) : detailText ? (
                      <>
                        <div>{detailText}</div>
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPresenterScript(
                              item.title,
                              "Laporan Khusus MAGMA Indonesia, PVMBG",
                              [
                                `Klarifikasi dan laporan khusus MAGMA Indonesia PVMBG: ${item.title}.`,
                                ...detailText.split("\n\n").slice(0, 2),
                              ]
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141920] text-white text-xs font-bold cursor-pointer"
                        >
                          <Newspaper className="w-3.5 h-3.5" />
                          <span>Bacakan Ringkasan di Presenter</span>
                        </button>
                      </>
                    ) : (
                      <span>Isi detail laporan tidak tersedia.</span>
                    )}
                  </div>
                )}

                <p className="text-[11px] text-slate-500">
                  {pressReleases?.source ?? "MAGMA Indonesia, PVMBG"} •{" "}
                  {pressReleases?.stale
                    ? "Data lama (arsip cache)"
                    : `Diambil ${formatWibDateTime(pressReleases?.fetched_at)}`} •{" "}
                  {pressReleases?.disclaimer ?? "SuaraBumi bukan kanal peringatan resmi."}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {/* 5. SIMULASI PREDIKSI (DEMO) */}
      {filter === "demo" && (
        <div className="space-y-3">
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs font-bold text-amber-900">
            Bagian ini adalah skenario simulasi & prediksi demo SuaraBumi (bukan data atau peringatan resmi MAGMA Indonesia, PVMBG).
          </div>
          {(demoFeed ?? []).map((item) => {
            const isOngoing = item.timing === "ongoing";
            return (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full ${
                        isOngoing
                          ? "bg-red-50 text-[#b91c1c]"
                          : "bg-amber-50 text-amber-900"
                      }`}
                    >
                      {isOngoing ? (
                        <Radio className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {isOngoing ? "SIMULASI TERJADI" : "PREDIKSI DEMO 24J"}
                    </span>
                    <span className="text-slate-600 font-semibold">{item.timeWindow}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-[#141920]">{item.title}</h3>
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
                      startEruptionSimulation(item.targetSimulation.volcanoId);
                    } else {
                      startEarthquakeSimulation(item.targetSimulation.quakeId);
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
      )}
    </div>
  );
}
