import { useQuery } from "@tanstack/react-query";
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
 * Saat backend FastAPI (MAGMA, BMKG, Open-Meteo, inaRISK) terhubung,
 * cukup arahkan queryFn ke endpoint API tanpa mengubah komponen UI.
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
