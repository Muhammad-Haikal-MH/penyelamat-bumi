import { useQuery } from "@tanstack/react-query";
import {
  getBmkgFeltEarthquakes,
  getBmkgRecentEarthquakes,
  getMagmaAviation,
  getMagmaCapEruption,
  getMagmaCapFeed,
  getMagmaEarthquakes,
  getMagmaEarthquakesFilter,
  getMagmaEruptions,
  getMagmaEruptionsFilter,
  getMagmaHelicorders,
  getMagmaPressReleaseDetail,
  getMagmaPressReleases,
  getMagmaReports,
  getMagmaReportsFilter,
  getMagmaStatistics,
  getMagmaStatusLevels,
  getMagmaVisuals,
  getMagmaVolcanoReportsByCode,
  getMagmaVolcanoes,
} from "@/services/magma";
import {
  DISASTER_FEED_ITEMS,
  EARTHQUAKES,
  MAGMA_STATUS_SUMMARY,
  VOLCANOES,
} from "@/data/mockGeohazard";

/**
 * TanStack Query hooks untuk data kebencanaan SuaraBumi.
 * Query MAGMA resmi memakai API internal FastAPI. Query lain adalah skenario demo frontend.
 */
export function useVolcanoesQuery() {
  return useQuery({
    queryKey: ["suarabumi", "volcanoes"],
    queryFn: async () => ({
      volcanoes: VOLCANOES,
      summary: MAGMA_STATUS_SUMMARY,
    }),
    initialData: {
      volcanoes: VOLCANOES,
      summary: MAGMA_STATUS_SUMMARY,
    },
  });
}

export function useEarthquakesQuery() {
  return useQuery({
    queryKey: ["suarabumi", "earthquakes"],
    queryFn: async () => EARTHQUAKES,
    initialData: EARTHQUAKES,
  });
}

export function useDisasterFeedQuery() {
  return useQuery({
    queryKey: ["suarabumi", "feed"],
    queryFn: async () => DISASTER_FEED_ITEMS,
    initialData: DISASTER_FEED_ITEMS,
  });
}

export function useMagmaCapFeedQuery() {
  return useQuery({
    queryKey: ["suarabumi", "magma", "cap-feed"],
    queryFn: getMagmaCapFeed,
    ...officialQueryOptions(true),
    staleTime: 300_000,
    refetchInterval: 300_000,
  });
}

export function useMagmaLatestEruptionQuery(identifier: string | null) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "cap-eruption", identifier],
    queryFn: () => getMagmaCapEruption(identifier!),
    enabled: Boolean(identifier),
    staleTime: 21_600_000,
    retry: false,
  });
}

function officialQueryOptions(enabled: boolean) {
  return {
    enabled,
    networkMode: "always" as const,
    staleTime: 600_000,
    refetchInterval: 600_000,
    refetchOnReconnect: "always" as const,
    retry: false,
  };
}

export function useMagmaVolcanoesQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "volcanoes"],
    queryFn: getMagmaVolcanoes,
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaStatusLevelsQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "status-levels"],
    queryFn: getMagmaStatusLevels,
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaReportsQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "reports"],
    queryFn: getMagmaReports,
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaVolcanoReportQuery(code: string | null) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "volcano-report", code],
    queryFn: () => getMagmaVolcanoReportsByCode(code!),
    ...officialQueryOptions(Boolean(code)),
  });
}

export function useMagmaEruptionsQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "eruptions"],
    queryFn: getMagmaEruptions,
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaAviationQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "aviation"],
    queryFn: getMagmaAviation,
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaEarthquakesQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "earthquakes"],
    queryFn: getMagmaEarthquakes,
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaPressReleasesQuery(enabled: boolean, volcode?: string, search?: string) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "press-releases", volcode ?? "all", search ?? ""],
    queryFn: () => getMagmaPressReleases({ page: 1, limit: 10, volcode, search }),
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaPressReleaseDetailQuery(route: string | null) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "press-release-detail", route],
    queryFn: () => getMagmaPressReleaseDetail(route!),
    enabled: Boolean(route),
    staleTime: 3_600_000,
    retry: false,
  });
}

export function useMagmaVisualsQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "visuals"],
    queryFn: getMagmaVisuals,
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaHelicordersQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "helicorders"],
    queryFn: getMagmaHelicorders,
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaStatisticsQuery(enabled: boolean, period = 7) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "statistics", period],
    queryFn: () => getMagmaStatistics(period),
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaReportsFilterQuery(
  params: { code: string; startDate: string; endDate: string; page?: number },
  enabled: boolean
) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "reports-filter", params],
    queryFn: () => getMagmaReportsFilter(params),
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaEruptionsFilterQuery(
  params: { code: string; startDate: string; endDate: string; page?: number },
  enabled: boolean
) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "eruptions-filter", params],
    queryFn: () => getMagmaEruptionsFilter(params),
    ...officialQueryOptions(enabled),
  });
}

export function useMagmaEarthquakesFilterQuery(
  params: { startDate: string; endDate: string; search?: string; page?: number },
  enabled: boolean
) {
  return useQuery({
    queryKey: ["suarabumi", "magma", "earthquakes-filter", params],
    queryFn: () => getMagmaEarthquakesFilter(params),
    ...officialQueryOptions(enabled),
  });
}

export function useBmkgFeltEarthquakesQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "bmkg", "earthquakes-felt"],
    queryFn: getBmkgFeltEarthquakes,
    staleTime: 300_000,
    retry: false,
    enabled,
  });
}

export function useBmkgRecentEarthquakesQuery(enabled: boolean) {
  return useQuery({
    queryKey: ["suarabumi", "bmkg", "earthquakes-recent"],
    queryFn: getBmkgRecentEarthquakes,
    staleTime: 300_000,
    retry: false,
    enabled,
  });
}
