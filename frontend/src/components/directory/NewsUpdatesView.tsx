"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Filter,
  Flame,
  MapPin,
  RotateCcw,
  Search,
  Volume2,
  Wind,
} from "lucide-react";
import {
  useMagmaAviationQuery,
  useMagmaCapFeedQuery,
  useMagmaEarthquakesFilterQuery,
  useMagmaEarthquakesQuery,
  useMagmaEruptionsFilterQuery,
  useMagmaEruptionsQuery,
  useMagmaLatestEruptionQuery,
  useMagmaPressReleaseDetailQuery,
  useMagmaPressReleasesQuery,
  useMagmaReportsFilterQuery,
  useMagmaReportsQuery,
  useMagmaStatisticsQuery,
  useMagmaVolcanoesQuery,
} from "@/hooks/useDisasterQueries";
import {
  WIB_PERIOD_OPTIONS,
  type WibPeriodKey,
  buildOfficialQuakeBroadcast,
  buildOfficialVolcanoBroadcast,
  extractReportDateAndWibPeriod,
  formatWibDateTime,
  getLevelLabel,
  stripHtmlToText,
} from "@/lib/magmaHelpers";
import type {
  MagmaEarthquake,
  MagmaPage,
  MagmaVarReport,
  MagmaVen,
  MagmaVolcano,
} from "@/services/magma";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

type NewsTab = "volcano" | "earthquake" | "press";
type VolcanoReportKind = "all" | "var" | "ven" | "vona";
type TsunamiFilter = "all" | "yes" | "no";

interface AppliedFilterState {
  volcanoCode: string;
  volcanoKind: VolcanoReportKind;
  startDate: string;
  endDate: string;
  wibPeriod: "all" | Exclude<WibPeriodKey, "unknown">;
  quakeSearch: string;
  tsunami: TsunamiFilter;
  pressSearch: string;
}

const DEFAULT_FILTER: AppliedFilterState = {
  volcanoCode: "",
  volcanoKind: "all",
  startDate: "",
  endDate: "",
  wibPeriod: "all",
  quakeSearch: "",
  tsunami: "all",
  pressSearch: "",
};

interface TimelineItem {
  id: string;
  sortMs: number;
  dateKey: string;
  dateLabel: string;
  periodKey: WibPeriodKey;
  periodLabel: string;
  reporter: string;
  timestampLabel: string;
  title: string;
  badgeText: string;
  badgeClass: string;
  summary: string;
  detailLines: string[];
  broadcastHeading: string;
  broadcastSub: string;
  broadcastSentences: string[];
  mapAction?: {
    label: string;
    onClick: () => void;
  };
  pressRoute?: string;
}

interface NewsUpdatesViewProps {
  onSelectPresenterScript: (heading: string, sub: string, sentences: string[]) => void;
}

function unwrapPageItems<T>(payload: MagmaPage<T> | T[] | undefined): T[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  return Array.isArray(payload.data) ? payload.data : [];
}

function levelBadgeClass(level: number): string {
  switch (level) {
    case 4:
      return "bg-red-600 text-white";
    case 3:
      return "bg-orange-600 text-white";
    case 2:
      return "bg-amber-500 text-slate-950";
    default:
      return "bg-emerald-600 text-white";
  }
}

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function NewsUpdatesView({
  onSelectPresenterScript,
}: NewsUpdatesViewProps) {
  const [activeTab, setActiveTab] = useState<NewsTab>("volcano");
  const [draft, setDraft] = useState<AppliedFilterState>(DEFAULT_FILTER);
  const [applied, setApplied] = useState<AppliedFilterState>(DEFAULT_FILTER);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [expandedPressRoute, setExpandedPressRoute] = useState<string | null>(null);

  const selectOfficialVolcano = useSuaraBumiStore((s) => s.selectOfficialVolcano);
  const selectOfficialQuake = useSuaraBumiStore((s) => s.selectOfficialQuake);

  const todayUtc = useMemo(() => getTodayUtcDate(), []);

  // Backend strict_prior_day=True requires code + startDate + endDate < todayUtc
  const canUseVolcanoBackendFilter =
    activeTab === "volcano" &&
    Boolean(applied.volcanoCode) &&
    Boolean(applied.startDate) &&
    Boolean(applied.endDate) &&
    applied.startDate <= applied.endDate &&
    applied.endDate < todayUtc;

  const canUseQuakeBackendFilter =
    activeTab === "earthquake" &&
    Boolean(applied.startDate) &&
    Boolean(applied.endDate) &&
    applied.startDate <= applied.endDate;

  const { data: volcanoesEnv } = useMagmaVolcanoesQuery(true);
  const { data: statsEnv } = useMagmaStatisticsQuery(true, 7);
  const { data: capFeedEnv } = useMagmaCapFeedQuery();

  const latestVenId = useMemo(
    () =>
      capFeedEnv?.data?.entries
        ?.find((entry) => entry.id?.startsWith("urn:magma:ven:"))
        ?.id?.split(":")
        .at(-1) ?? null,
    [capFeedEnv]
  );
  const { data: capEruptionEnv } = useMagmaLatestEruptionQuery(latestVenId);

  const { data: reportsEnv, isFetching: fetchingReports } = useMagmaReportsQuery(
    activeTab === "volcano" && !canUseVolcanoBackendFilter
  );
  const { data: eruptionsEnv, isFetching: fetchingEruptions } = useMagmaEruptionsQuery(
    activeTab === "volcano" && !canUseVolcanoBackendFilter
  );
  const { data: aviationEnv, isFetching: fetchingAviation } = useMagmaAviationQuery(
    activeTab === "volcano"
  );

  const { data: reportsFilterEnv, isFetching: fetchingReportsFilter } =
    useMagmaReportsFilterQuery(
      {
        code: applied.volcanoCode,
        startDate: applied.startDate,
        endDate: applied.endDate,
        page: 1,
      },
      canUseVolcanoBackendFilter &&
        (applied.volcanoKind === "all" || applied.volcanoKind === "var")
    );

  const { data: eruptionsFilterEnv, isFetching: fetchingEruptionsFilter } =
    useMagmaEruptionsFilterQuery(
      {
        code: applied.volcanoCode,
        startDate: applied.startDate,
        endDate: applied.endDate,
        page: 1,
      },
      canUseVolcanoBackendFilter &&
        (applied.volcanoKind === "all" || applied.volcanoKind === "ven")
    );

  const { data: earthquakesEnv, isFetching: fetchingQuakes } = useMagmaEarthquakesQuery(
    activeTab === "earthquake" && !canUseQuakeBackendFilter
  );
  const { data: earthquakesFilterEnv, isFetching: fetchingQuakesFilter } =
    useMagmaEarthquakesFilterQuery(
      {
        startDate: applied.startDate,
        endDate: applied.endDate,
        search: applied.quakeSearch || undefined,
        page: 1,
      },
      canUseQuakeBackendFilter
    );

  const { data: pressEnv, isFetching: fetchingPress } = useMagmaPressReleasesQuery(
    activeTab === "press",
    applied.volcanoCode || undefined,
    applied.pressSearch || undefined
  );
  const { data: pressDetailEnv, isFetching: fetchingPressDetail } =
    useMagmaPressReleaseDetailQuery(expandedPressRoute);

  const volcanoes = useMemo(() => volcanoesEnv?.data ?? [], [volcanoesEnv]);
  const volcanoByCode = useMemo(() => {
    const map = new Map<string, MagmaVolcano>();
    for (const v of volcanoes) map.set(v.ga_code, v);
    return map;
  }, [volcanoes]);

  const sortedVolcanoOptions = useMemo(
    () => [...volcanoes].sort((a, b) => a.ga_nama_gapi.localeCompare(b.ga_nama_gapi, "id")),
    [volcanoes]
  );

  const applyFilter = () => {
    setApplied({ ...draft });
    setExpandedItemId(null);
  };

  const resetFilter = () => {
    setDraft(DEFAULT_FILTER);
    setApplied(DEFAULT_FILTER);
    setExpandedItemId(null);
    setExpandedPressRoute(null);
  };

  // Build normalized timeline items for the active tab
  const timelineItems = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [];

    if (activeTab === "volcano") {
      // 1. VAR Reports
      if (applied.volcanoKind === "all" || applied.volcanoKind === "var") {
        const varList: MagmaVarReport[] = canUseVolcanoBackendFilter
          ? unwrapPageItems(reportsFilterEnv?.data)
          : reportsEnv?.data ?? [];

        for (const r of varList) {
          const code = r.gunung_api?.code ?? "";
          if (applied.volcanoCode && code !== applied.volcanoCode) continue;

          const rawTime = r.laporan_terakhir?.tanggal ?? null;
          const timeMeta = extractReportDateAndWibPeriod(rawTime);
          const volcano = volcanoByCode.get(code);
          const localSeismicArchive = canUseVolcanoBackendFilter && reportsFilterEnv?.archive_kind === "seismic_daily";
          const varEnvelope = canUseVolcanoBackendFilter ? reportsFilterEnv : reportsEnv;
          const statusLevel = r.gunung_api?.status ?? volcano?.ga_status ?? 1;
          const statusLabel = localSeismicArchive ? "Arsip kegempaan 24 jam" : `Level ${statusLevel} (${getLevelLabel(statusLevel)})`;
          const archiveLabel = varEnvelope?.stale ? `Arsip MAGMA Indonesia, PVMBG · diambil ${formatWibDateTime(varEnvelope.fetched_at)} · bukan data terkini atau kanal peringatan resmi.` : null;
          const visualDesc = stripHtmlToText(r.laporan_terakhir?.visual?.deskripsi ?? "");
          const klimatologi = stripHtmlToText(r.laporan_terakhir?.klimatologi?.deskripsi ?? "");
          const rekomendasi = stripHtmlToText(r.laporan_terakhir?.rekomendasi ?? "");
          const quakeLines = (r.laporan_terakhir?.gempa?.deskripsi ?? []).map(stripHtmlToText);

          const summary =
            [visualDesc, klimatologi].filter(Boolean).join(" ") ||
            quakeLines[0] ||
            "Laporan aktivitas gunung api resmi dari MAGMA Indonesia.";

          const broadcastSentences = archiveLabel
            ? [archiveLabel, summary]
            : volcano
            ? buildOfficialVolcanoBroadcast(volcano, r)
            : [
                `Laporan aktivitas Gunung ${r.gunung_api?.nama ?? code}, Level ${statusLevel} ${getLevelLabel(statusLevel)}.`,
                summary,
                rekomendasi || "Ikuti rekomendasi resmi PVMBG.",
              ];

          items.push({
            id: `var-${code}-${rawTime ?? "latest"}`,
            sortMs: rawTime ? Date.parse(rawTime) || 0 : 0,
            dateKey: timeMeta.dateKey,
            dateLabel: timeMeta.dateLabel,
            periodKey: timeMeta.periodKey,
            periodLabel: timeMeta.periodLabel,
            reporter: r.laporan_terakhir?.dibuat_oleh
              ? `${r.laporan_terakhir.dibuat_oleh} • VAR Gunung ${r.gunung_api?.nama ?? code}`
              : `Pos Pengamatan Gunung ${r.gunung_api?.nama ?? code} (VAR)`,
            timestampLabel: `Diperbarui pada ${timeMeta.timeLabel}`,
            title: `Gunung Api ${r.gunung_api?.nama ?? code}`,
            badgeText: varEnvelope?.stale ? `Arsip · ${statusLabel}` : statusLabel,
            badgeClass: varEnvelope?.stale ? "bg-amber-100 text-amber-950" : levelBadgeClass(statusLevel),
            summary,
            detailLines: [
              archiveLabel ?? "",
              visualDesc ? `Visual: ${visualDesc}` : "",
              klimatologi ? `Klimatologi: ${klimatologi}` : "",
              ...quakeLines.slice(0, 3).map((q) => `Kegempaan: ${q}`),
              rekomendasi ? `Rekomendasi PVMBG: ${rekomendasi}` : "",
            ].filter(Boolean),
            broadcastHeading: `Gunung Api ${r.gunung_api?.nama ?? code}`,
            broadcastSub: `${statusLabel} • VAR MAGMA`,
            broadcastSentences,
            mapAction: volcano
              ? {
                  label: "Lihat di Peta",
                  onClick: () =>
                    selectOfficialVolcano(
                      volcano.ga_code,
                      [volcano.ga_lon_gapi, volcano.ga_lat_gapi],
                      true
                    ),
                }
              : undefined,
          });
        }
      }

      // 2. VEN Eruptions
      if (applied.volcanoKind === "all" || applied.volcanoKind === "ven") {
        const venList: MagmaVen[] = canUseVolcanoBackendFilter
          ? unwrapPageItems(eruptionsFilterEnv?.data)
          : eruptionsEnv?.data?.data ?? [];

        for (const e of venList) {
          const code = e.code_ga ?? "";
          if (applied.volcanoCode && code !== applied.volcanoCode) continue;

          const rawTime = e.iso_datetime ?? e.local_datetime ?? null;
          const timeMeta = extractReportDateAndWibPeriod(rawTime);
          const volcanoName = e.nama_gunung_api ?? code;
          const matchedVolcano = code ? volcanoByCode.get(code) : undefined;
          const visualRaw =
            typeof e.deskripsi === "string"
              ? e.deskripsi
              : [e.deskripsi?.visual, e.deskripsi?.instrumental].filter(Boolean).join(" ");
          const ashDesc = stripHtmlToText(visualRaw);
          const recText = stripHtmlToText(e.rekomendasi ?? "");

          const summary =
            ashDesc || "Laporan kejadian letusan (VEN) resmi dari MAGMA Indonesia.";

          items.push({
            id: `ven-${e.id}`,
            sortMs: rawTime ? Date.parse(rawTime) || 0 : 0,
            dateKey: timeMeta.dateKey,
            dateLabel: timeMeta.dateLabel,
            periodKey: timeMeta.periodKey,
            periodLabel: timeMeta.periodLabel,
            reporter: `${e.pelapor ?? "Pengamat PVMBG"} • Laporan Letusan (VEN)`,
            timestampLabel: `Terjadi pada ${timeMeta.timeLabel}`,
            title: `Erupsi Gunung Api ${volcanoName}`,
            badgeText: e.tingkat_aktivitas ?? "Laporan Erupsi (VEN)",
            badgeClass: "bg-orange-600 text-white",
            summary,
            detailLines: [
              ashDesc ? `Keterangan Visual & Instrumental: ${ashDesc}` : "",
              recText ? `Rekomendasi Resmi: ${recText}` : "",
            ].filter(Boolean),
            broadcastHeading: `Erupsi Gunung ${volcanoName}`,
            broadcastSub: `Laporan Letusan (VEN) • MAGMA Indonesia`,
            broadcastSentences: [
              `Laporan kejadian letusan Gunung ${volcanoName} dari MAGMA Indonesia PVMBG.`,
              summary,
              recText || "Masyarakat diminta mematuhi radius rekomendasi resmi PVMBG.",
            ],
            mapAction: matchedVolcano
              ? {
                  label: "Lihat di Peta",
                  onClick: () =>
                    selectOfficialVolcano(
                      matchedVolcano.ga_code,
                      [matchedVolcano.ga_lon_gapi, matchedVolcano.ga_lat_gapi],
                      true
                    ),
                }
              : undefined,
          });
        }

        // Latest CAP Eruption if available and no specific volcano filter is active
        const capData = capEruptionEnv?.data;
        if (capData?.headline && !applied.volcanoCode) {
          const timeMeta = extractReportDateAndWibPeriod(capData.sent_at);
          const capSummary = stripHtmlToText(capData.description ?? "");
          const capInstruction = stripHtmlToText(capData.recommendation ?? "");
          items.push({
            id: `cap-ven-${capData.id ?? capData.sent_at ?? "latest"}`,
            sortMs: capData.sent_at ? Date.parse(capData.sent_at) || 0 : 0,
            dateKey: timeMeta.dateKey,
            dateLabel: timeMeta.dateLabel,
            periodKey: timeMeta.periodKey,
            periodLabel: timeMeta.periodLabel,
            reporter: "PVMBG • Feed CAP Publik",
            timestampLabel: `Pembaruan CAP ${timeMeta.timeLabel}`,
            title: capData.headline,
            badgeText: capEruptionEnv?.active ? "CAP Aktif" : "Arsip CAP",
            badgeClass: capEruptionEnv?.active
              ? "bg-red-600 text-white"
              : "bg-slate-600 text-white",
            summary: capSummary || "Ringkasan informasi letusan CAP PVMBG.",
            detailLines: [
              capSummary,
              capInstruction ? `Instruksi Resmi: ${capInstruction}` : "",
            ].filter(Boolean),
            broadcastHeading: capData.headline,
            broadcastSub: "CAP PVMBG • MAGMA Indonesia",
            broadcastSentences: [
              capData.headline,
              capSummary,
              capInstruction,
            ].filter(Boolean),
          });
        }
      }

      // 3. VONA Aviation
      if (applied.volcanoKind === "all" || applied.volcanoKind === "vona") {
        const vonaList = aviationEnv?.data?.data ?? [];
        for (const v of vonaList) {
          if (applied.volcanoCode && v.code_id !== applied.volcanoCode) continue;

          const rawVonaTime = v.issued_utc ?? v.issued ?? null;
          const timeMeta = extractReportDateAndWibPeriod(rawVonaTime);
          const matchedVolcano = v.code_id ? volcanoByCode.get(v.code_id) : undefined;
          const desc = stripHtmlToText(
            v.description ?? v.vas ?? "Informasi pengamatan abu vulkanik untuk penerbangan."
          );

          items.push({
            id: `vona-${v.uuid}`,
            sortMs: v.issued_utc ? Date.parse(v.issued_utc) || 0 : 0,
            dateKey: timeMeta.dateKey,
            dateLabel: timeMeta.dateLabel,
            periodKey: timeMeta.periodKey,
            periodLabel: timeMeta.periodLabel,
            reporter: "VONA Penerbangan • MAGMA Indonesia",
            timestampLabel: `Terbit ${timeMeta.timeLabel}`,
            title: `Gunung Api ${v.volcano}`,
            badgeText: `VONA ${v.cu_code ?? "INFO"}`,
            badgeClass:
              v.cu_code?.toUpperCase() === "RED"
                ? "bg-red-600 text-white"
                : v.cu_code?.toUpperCase() === "ORANGE"
                  ? "bg-orange-600 text-white"
                  : "bg-amber-600 text-white",
            summary: desc,
            detailLines: [desc, v.vas ? `Status Abu (VAS): ${v.vas}` : ""].filter(Boolean),
            broadcastHeading: `VONA Gunung ${v.volcano}`,
            broadcastSub: `Kode Penerbangan ${v.cu_code ?? "—"} • MAGMA`,
            broadcastSentences: [
              `Pemberitahuan VONA untuk Gunung ${v.volcano} dengan kode warna ${v.cu_code ?? "tidak tersedia"}.`,
              desc,
            ],
            mapAction: matchedVolcano
              ? {
                  label: "Lihat di Peta",
                  onClick: () =>
                    selectOfficialVolcano(
                      matchedVolcano.ga_code,
                      [matchedVolcano.ga_lon_gapi, matchedVolcano.ga_lat_gapi],
                      true
                    ),
                }
              : undefined,
          });
        }
      }
    }

    if (activeTab === "earthquake") {
      const quakeList: MagmaEarthquake[] = canUseQuakeBackendFilter
        ? unwrapPageItems(earthquakesFilterEnv?.data)
        : earthquakesEnv?.data?.data ?? [];

      const qSearch = applied.quakeSearch.trim().toLowerCase();

      for (const q of quakeList) {
        if (applied.tsunami === "yes" && !q.berpotensi_tsunami) continue;
        if (applied.tsunami === "no" && q.berpotensi_tsunami) continue;
        if (qSearch) {
          const hay = `${q.judul} ${q.kota_terdekat ?? ""} ${q.deskripsi ?? ""}`.toLowerCase();
          if (!hay.includes(qSearch)) continue;
        }

        const timeMeta = extractReportDateAndWibPeriod(q.local_datetime);
        const descText = stripHtmlToText(q.deskripsi ?? "");
        const recText = stripHtmlToText(q.rekomendasi ?? "");
        const magStr = Number.isFinite(q.magnitude) ? `M${q.magnitude!.toFixed(1)}` : "Gempa";
        const depthStr = Number.isFinite(q.kedalaman) ? `${q.kedalaman} km` : "—";

        items.push({
          id: `quake-${q.id}`,
          sortMs: q.local_datetime ? Date.parse(q.local_datetime) || 0 : 0,
          dateKey: timeMeta.dateKey,
          dateLabel: timeMeta.dateLabel,
          periodKey: timeMeta.periodKey,
          periodLabel: timeMeta.periodLabel,
          reporter: "Kajian Gempa Bumi • PVMBG",
          timestampLabel: q.local_datetime
            ? `Terjadi ${timeMeta.timeLabel}`
            : "Waktu kejadian tidak tersedia",
          title: q.judul,
          badgeText: `${magStr} • ${depthStr}`,
          badgeClass:
            (q.magnitude ?? 0) >= 6
              ? "bg-red-700 text-white"
              : "bg-red-100 text-red-900",
          summary:
            [q.kota_terdekat ? `Lokasi terdekat: ${q.kota_terdekat}.` : "", descText]
              .filter(Boolean)
              .join(" ") || "Kajian geologi gempa bumi resmi dari MAGMA Indonesia.",
          detailLines: [
            q.kota_terdekat ? `Kota Terdekat: ${q.kota_terdekat}` : "",
            `Status Tsunami: ${q.berpotensi_tsunami ? "Berpotensi Tsunami" : "Tidak Berpotensi Tsunami"}`,
            descText ? `Kajian Teknis: ${descText}` : "",
            recText ? `Rekomendasi PVMBG: ${recText}` : "",
          ].filter(Boolean),
          broadcastHeading: q.judul,
          broadcastSub: `Kajian Gempa MAGMA • ${magStr}`,
          broadcastSentences: buildOfficialQuakeBroadcast(q),
          mapAction:
            Number.isFinite(q.longitude) && Number.isFinite(q.latitude)
              ? {
                  label: "Lihat di Peta",
                  onClick: () => selectOfficialQuake(q.id, [q.longitude!, q.latitude!], true),
                }
              : undefined,
        });
      }
    }

    if (activeTab === "press") {
      const pressList = pressEnv?.data?.data ?? [];
      for (const p of pressList) {
        const rawTime = p.date ?? null;
        const timeMeta = extractReportDateAndWibPeriod(rawTime);
        const volcanoLabel = p.volcano?.name ?? "PVMBG";

        items.push({
          id: `press-${p.id}`,
          sortMs: rawTime ? Date.parse(rawTime) || 0 : 0,
          dateKey: timeMeta.dateKey,
          dateLabel: timeMeta.dateLabel,
          periodKey: timeMeta.periodKey,
          periodLabel: timeMeta.periodLabel,
          reporter: `${volcanoLabel} • ${p.author ?? "PVMBG"}`,
          timestampLabel: `Diterbitkan ${timeMeta.timeLabel}`,
          title: p.title,
          badgeText: p.letter_number ? `Laporan Khusus • ${p.letter_number}` : "Laporan Khusus",
          badgeClass: "bg-slate-900 text-white",
          summary: "Klik Lihat Detail untuk membaca isi lengkap Laporan Khusus PVMBG.",
          detailLines: [],
          broadcastHeading: p.title,
          broadcastSub: "Laporan Khusus • MAGMA Indonesia, PVMBG",
          broadcastSentences: [
            `Laporan Khusus MAGMA Indonesia PVMBG berjudul ${p.title}.`,
            "Silakan buka detail laporan untuk membaca keterangan resmi lengkapnya.",
          ],
          pressRoute: p.route,
        });
      }
    }

    // Apply client-side date range & WIB 6-hour period filtering uniformly
    return items
      .filter((item) => {
        if (applied.startDate && item.dateKey !== "unknown" && item.dateKey < applied.startDate) {
          return false;
        }
        if (applied.endDate && item.dateKey !== "unknown" && item.dateKey > applied.endDate) {
          return false;
        }
        if (
          activeTab === "volcano" &&
          applied.wibPeriod !== "all" &&
          item.periodKey !== applied.wibPeriod
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.sortMs - a.sortMs);
  }, [
    activeTab,
    applied,
    canUseVolcanoBackendFilter,
    canUseQuakeBackendFilter,
    reportsEnv,
    reportsFilterEnv,
    eruptionsEnv,
    eruptionsFilterEnv,
    aviationEnv,
    capEruptionEnv,
    earthquakesEnv,
    earthquakesFilterEnv,
    pressEnv,
    volcanoByCode,
    selectOfficialVolcano,
    selectOfficialQuake,
  ]);

  // Group timeline items by Indonesian date header
  const groupedTimeline = useMemo(() => {
    const groups: { dateKey: string; dateLabel: string; items: TimelineItem[] }[] = [];
    const indexByDate = new Map<string, number>();

    for (const item of timelineItems) {
      const existingIdx = indexByDate.get(item.dateKey);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(item);
      } else {
        indexByDate.set(item.dateKey, groups.length);
        groups.push({
          dateKey: item.dateKey,
          dateLabel: item.dateLabel,
          items: [item],
        });
      }
    }
    return groups;
  }, [timelineItems]);

  const activeEnvelopes = [
    reportsEnv,
    reportsFilterEnv,
    eruptionsEnv,
    eruptionsFilterEnv,
    aviationEnv,
    capFeedEnv,
    capEruptionEnv,
    earthquakesEnv,
    earthquakesFilterEnv,
    pressEnv,
  ].filter(Boolean);

  const anyStale = activeEnvelopes.some((env) => env?.stale);
  const latestFetchedAt = activeEnvelopes.find((env) => env?.fetched_at)?.fetched_at ?? null;
  const isFetchingActive =
    (activeTab === "volcano" &&
      (fetchingReports ||
        fetchingEruptions ||
        fetchingAviation ||
        fetchingReportsFilter ||
        fetchingEruptionsFilter)) ||
    (activeTab === "earthquake" && (fetchingQuakes || fetchingQuakesFilter)) ||
    (activeTab === "press" && fetchingPress);

  const tabs: { id: NewsTab; label: string; icon: typeof Flame }[] = [
    { id: "volcano", label: "Gunung Api & Erupsi", icon: Flame },
    { id: "earthquake", label: "Gempa Bumi", icon: Activity },
    { id: "press", label: "Laporan Khusus", icon: FileText },
  ];

  const handleToggleDetail = (item: TimelineItem) => {
    const nextOpen = expandedItemId === item.id ? null : item.id;
    setExpandedItemId(nextOpen);
    if (item.pressRoute) {
      setExpandedPressRoute(nextOpen ? item.pressRoute : null);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Segmented Tabs + Single Official Attribution Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Kategori Info Terkini"
            className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setExpandedItemId(null);
                    setExpandedPressRoute(null);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#141920] text-white"
                      : "text-slate-700 hover:bg-white/80 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {statsEnv?.data && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
              <span className="px-2.5 py-1 rounded-lg bg-[#f4f6f8] text-slate-800 font-bold">
                7 Hari · VAR {statsEnv.data.var ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#f4f6f8] text-slate-800 font-bold">
                VEN {statsEnv.data.ven ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#f4f6f8] text-slate-800 font-bold">
                VONA {statsEnv.data.vona ?? 0}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
          <p>
            Sumber: <strong className="text-slate-900">MAGMA Indonesia, PVMBG</strong> •{" "}
            {anyStale
              ? "Status: Data lama (arsip cache)"
              : latestFetchedAt
                ? `Diperbarui ${formatWibDateTime(latestFetchedAt)}`
                : "Menunggu sinkronisasi backend"}
          </p>
          <p className="text-slate-600">
            SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG.
          </p>
        </div>
      </div>

      {/* 2. MAGMA-style 2-Column Layout: Sticky Left Filter + Right Chronological Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5 items-start">
        {/* Left Sticky Filter Card */}
        <aside
          aria-label="Filter Data Laporan"
          className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 lg:sticky lg:top-4"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Filter className="w-4 h-4 text-[#c2410c]" />
            <div>
              <h2 className="text-sm font-extrabold text-[#141920]">Filter Data Laporan</h2>
              <p className="text-xs text-slate-500">
                {activeTab === "volcano"
                  ? "Saring laporan aktivitas & erupsi"
                  : activeTab === "earthquake"
                    ? "Saring kajian gempa bumi PVMBG"
                    : "Saring Laporan Khusus PVMBG"}
              </p>
            </div>
          </div>

          {activeTab === "volcano" && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="filter-volcano-select"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Pilih Gunung Api
                </label>
                <select
                  id="filter-volcano-select"
                  value={draft.volcanoCode}
                  onChange={(e) => setDraft((d) => ({ ...d, volcanoCode: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                >
                  <option value="">Semua Gunung Api</option>
                  {sortedVolcanoOptions.map((v) => (
                    <option key={v.ga_code} value={v.ga_code}>
                      {v.ga_nama_gapi} ({v.ga_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1">
                  Jenis Laporan
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "all", label: "Semua" },
                      { id: "var", label: "Aktivitas (VAR)" },
                      { id: "ven", label: "Letusan (VEN)" },
                      { id: "vona", label: "Penerbangan" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, volcanoKind: opt.id }))}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        draft.volcanoKind === opt.id
                          ? "bg-[#c2410c] text-white"
                          : "bg-[#f4f6f8] text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "earthquake" && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="filter-quake-search"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Cari Wilayah / Kata Kunci
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="filter-quake-search"
                    type="text"
                    value={draft.quakeSearch}
                    onChange={(e) => setDraft((d) => ({ ...d, quakeSearch: e.target.value }))}
                    placeholder="Contoh: Sunda, Maluku..."
                    className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] pl-8 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="filter-tsunami"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Potensi Tsunami
                </label>
                <select
                  id="filter-tsunami"
                  value={draft.tsunami}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, tsunami: e.target.value as TsunamiFilter }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                >
                  <option value="all">Semua Kejadian</option>
                  <option value="yes">Berpotensi Tsunami</option>
                  <option value="no">Tidak Berpotensi Tsunami</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === "press" && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="filter-press-volcano"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Pilih Gunung Api
                </label>
                <select
                  id="filter-press-volcano"
                  value={draft.volcanoCode}
                  onChange={(e) => setDraft((d) => ({ ...d, volcanoCode: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                >
                  <option value="">Semua Gunung Api</option>
                  {sortedVolcanoOptions.map((v) => (
                    <option key={v.ga_code} value={v.ga_code}>
                      {v.ga_nama_gapi} ({v.ga_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-press-search"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Cari Topik / Judul
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="filter-press-search"
                    type="text"
                    value={draft.pressSearch}
                    onChange={(e) => setDraft((d) => ({ ...d, pressSearch: e.target.value }))}
                    placeholder="Kata kunci laporan..."
                    className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] pl-8 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Shared Date Filters for Volcano & Earthquake */}
          {activeTab !== "press" && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="filter-start-date"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Pilih Tanggal Awal
                </label>
                <input
                  id="filter-start-date"
                  type="date"
                  value={draft.startDate}
                  max={todayUtc}
                  onChange={(e) => setDraft((d) => ({ ...d, startDate: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] px-3 py-2 text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                />
              </div>

              <div>
                <label
                  htmlFor="filter-end-date"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Pilih Tanggal Akhir
                </label>
                <input
                  id="filter-end-date"
                  type="date"
                  value={draft.endDate}
                  max={todayUtc}
                  onChange={(e) => setDraft((d) => ({ ...d, endDate: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] px-3 py-2 text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
                />
              </div>
            </div>
          )}

          {activeTab === "volcano" && (
            <div>
              <label
                htmlFor="filter-wib-period"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Periode Waktu (WIB)
              </label>
              <select
                id="filter-wib-period"
                value={draft.wibPeriod}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    wibPeriod: e.target.value as AppliedFilterState["wibPeriod"],
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-[#f4f6f8] px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c2410c]"
              >
                <option value="all">Semua Periode Waktu</option>
                {WIB_PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={resetFilter}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Set Ulang</span>
            </button>
            <button
              type="button"
              onClick={applyFilter}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#141920] hover:bg-slate-800 px-3 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <span>Terapkan Filter</span>
            </button>
          </div>
        </aside>

        {/* Right Chronological Timeline */}
        <section aria-label="Linimasa Laporan Resmi" className="space-y-5">
          {isFetchingActive && timelineItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
              Memuat data laporan resmi MAGMA Indonesia...
            </div>
          ) : groupedTimeline.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
              <p className="text-sm font-bold text-slate-900">
                Belum ada laporan yang cocok dengan filter saat ini.
              </p>
              <p className="text-xs text-slate-600">
                Ubah rentang tanggal, periode waktu, atau klik Set Ulang untuk menampilkan laporan terbaru.
              </p>
            </div>
          ) : (
            groupedTimeline.map((group) => (
              <div key={group.dateKey} className="space-y-3">
                {/* Date Header Pill */}
                <div className="inline-flex items-center gap-2 rounded-xl bg-slate-200/80 px-3.5 py-1.5 text-xs font-bold text-slate-900">
                  <Calendar className="w-3.5 h-3.5 text-[#c2410c]" />
                  <span>{group.dateLabel}</span>
                </div>

                {/* Vertical Timeline Rail */}
                <div className="relative ml-2 sm:ml-3 pl-5 sm:pl-6 border-l-2 border-slate-200 space-y-4">
                  {group.items.map((item) => {
                    const isExpanded = expandedItemId === item.id;
                    const pressDetailHtml =
                      item.pressRoute && expandedPressRoute === item.pressRoute
                        ? pressDetailEnv?.data?.data?.content
                        : null;

                    return (
                      <article
                        key={item.id}
                        className="relative bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5"
                      >
                        {/* Timeline Node Dot */}
                        <span
                          aria-hidden="true"
                          className="absolute -left-[27px] sm:-left-[31px] top-5 w-3 h-3 rounded-full bg-[#c2410c] ring-4 ring-[#f4f6f8]"
                        />

                        {/* Reporter + Period Badge + Timestamp */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#c2410c] truncate">
                              {item.reporter}
                            </p>
                            <p className="text-xs text-slate-500 font-mono-tabular">
                              {item.timestampLabel}
                            </p>
                          </div>

                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold font-mono-tabular text-slate-700">
                            <Clock className="w-3 h-3 text-slate-500" />
                            <span>{item.periodLabel}</span>
                          </span>
                        </div>

                        {/* Title + Status / Magnitude Pill */}
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="text-base font-extrabold text-[#141920]">
                            {item.title}
                          </h3>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold font-mono-tabular ${item.badgeClass}`}
                          >
                            {item.badgeText}
                          </span>
                        </div>

                        {/* Summary */}
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed line-clamp-3">
                          {item.summary}
                        </p>

                        {/* Action Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onSelectPresenterScript(
                                  item.broadcastHeading,
                                  item.broadcastSub,
                                  item.broadcastSentences
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-900 cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5 text-[#c2410c]" />
                              <span>Bacakan</span>
                            </button>

                            {item.mapAction && (
                              <button
                                type="button"
                                onClick={item.mapAction.onClick}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#141920] hover:bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                <span>{item.mapAction.label}</span>
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleDetail(item)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#c2410c] hover:underline cursor-pointer"
                          >
                            <span>{isExpanded ? "Tutup Detail" : "Lihat Detail"}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        {/* Inline Expanded Detail */}
                        {isExpanded && (
                          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-700 leading-relaxed">
                            {item.pressRoute ? (
                              fetchingPressDetail ? (
                                <p className="text-slate-500">Memuat isi lengkap laporan...</p>
                              ) : (
                                <p className="whitespace-pre-line">
                                  {stripHtmlToText(pressDetailHtml) ||
                                    "Isi lengkap laporan khusus belum tersedia."}
                                </p>
                              )
                            ) : item.detailLines.length > 0 ? (
                              item.detailLines.map((line, idx) => (
                                <p key={idx}>{line}</p>
                              ))
                            ) : (
                              <p>{item.summary}</p>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
