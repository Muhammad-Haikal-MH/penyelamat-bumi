import { useQuery } from "@tanstack/react-query";
import {
  getMagmaAviation,
  getMagmaCapEruption,
  getMagmaCapFeed,
  getMagmaEarthquakes,
  getMagmaEruptions,
  getMagmaReports,
  getMagmaStatusLevels,
  getMagmaVolcanoes,
} from "@/services/magma";
import {
  AFFECTED_AIRPORTS,
  AFFECTED_DISTRICTS,
  ASH_TRAJECTORY_FRAMES,
  ATMOSPHERIC_WINDS,
  DISASTER_FEED_ITEMS,
  EARTHQUAKES,
  INARISK_REGION_ZONES,
  MAGMA_STATUS_SUMMARY,
  VOLCANOES,
} from "@/data/mockGeohazard";

/**
 * TanStack Query hooks untuk data kebencanaan SuaraBumi.
 * Query MAGMA resmi memakai API internal FastAPI. Query lain masih data demo.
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

export function useAshTrajectoryQuery() {
  return useQuery({
    queryKey: ["suarabumi", "ash-trajectory"],
    queryFn: async () => ({
      frames: ASH_TRAJECTORY_FRAMES,
      winds: ATMOSPHERIC_WINDS,
      districts: AFFECTED_DISTRICTS,
      airports: AFFECTED_AIRPORTS,
      inaRiskZones: INARISK_REGION_ZONES,
    }),
    initialData: {
      frames: ASH_TRAJECTORY_FRAMES,
      winds: ATMOSPHERIC_WINDS,
      districts: AFFECTED_DISTRICTS,
      airports: AFFECTED_AIRPORTS,
      inaRiskZones: INARISK_REGION_ZONES,
    },
  });
}

export function useMagmaCapFeedQuery() {
  return useQuery({
    queryKey: ["suarabumi", "magma", "cap-feed"],
    queryFn: getMagmaCapFeed,
    staleTime: 300_000,
    refetchInterval: 300_000,
    retry: false,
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
  return { enabled, staleTime: 600_000, refetchInterval: 600_000, retry: false };
}

export function useMagmaVolcanoesQuery(enabled: boolean) {
  return useQuery({ queryKey: ["suarabumi", "magma", "volcanoes"], queryFn: getMagmaVolcanoes, ...officialQueryOptions(enabled) });
}

export function useMagmaStatusLevelsQuery(enabled: boolean) {
  return useQuery({ queryKey: ["suarabumi", "magma", "status-levels"], queryFn: getMagmaStatusLevels, ...officialQueryOptions(enabled) });
}

export function useMagmaReportsQuery(enabled: boolean) {
  return useQuery({ queryKey: ["suarabumi", "magma", "reports"], queryFn: getMagmaReports, ...officialQueryOptions(enabled) });
}

export function useMagmaEruptionsQuery(enabled: boolean) {
  return useQuery({ queryKey: ["suarabumi", "magma", "eruptions"], queryFn: getMagmaEruptions, ...officialQueryOptions(enabled) });
}

export function useMagmaAviationQuery(enabled: boolean) {
  return useQuery({ queryKey: ["suarabumi", "magma", "aviation"], queryFn: getMagmaAviation, ...officialQueryOptions(enabled) });
}

export function useMagmaEarthquakesQuery(enabled: boolean) {
  return useQuery({ queryKey: ["suarabumi", "magma", "earthquakes"], queryFn: getMagmaEarthquakes, ...officialQueryOptions(enabled) });
}
