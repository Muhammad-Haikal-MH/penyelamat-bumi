import { EARTHQUAKES, INARISK_REGION_ZONES, USER_LOCATION_SCENARIOS } from "@/data/mockGeohazard";
import {
  ActiveSimulation,
  InaRiskTier,
  UserLocationScenario,
} from "@/types/disaster";

export function evaluateLocationAgainstSimulation(
  coords: [number, number] | null,
  simulation: ActiveSimulation
): {
  affected: boolean;
  riskTier: InaRiskTier;
  title: string;
  detail: string;
} {
  if (!coords || !simulation) {
    return {
      affected: false,
      riskTier: "aman",
      title: "Lokasi Belum Terdeteksi",
      detail: "Aktifkan GPS atau cari alamat untuk memeriksa apakah lokasi Anda terdampak.",
    };
  }

  const targetId = simulation.quakeId;

  // Check if user lies inside any administrative inaRISK region polygon for this event
  for (const zone of INARISK_REGION_ZONES) {
    const impact = zone.impacts[targetId];
    if (impact && pointInPolygon(coords, zone.polygon)) {
      if (impact.risk === "aman") {
        return {
          affected: false,
          riskTier: "aman",
          title: `Aman — Tidak Terkena (${zone.name})`,
          detail: impact.detail,
        };
      }
      return {
        affected: true,
        riskTier: impact.risk,
        title: `Terdampak (${impact.label}) — ${zone.name}`,
        detail: impact.detail,
      };
    }
  }

  if (simulation.kind === "earthquake") {
    const q = EARTHQUAKES.find((item) => item.id === simulation.quakeId);
    if (q) {
      const dist = haversineKm(coords, q.coordinates);
      const maxRadius = q.shakeContours[q.shakeContours.length - 1]?.radiusKm ?? 40;
      if (dist <= maxRadius) {
        return {
          affected: true,
          riskTier: dist <= 25 ? "tinggi" : "sedang",
          title: `Masuk Zona Guncangan ${q.title}`,
          detail: `Jarak ${Math.round(dist)} km dari episentrum (${q.mmiMax}).`,
        };
      }
      return {
        affected: false,
        riskTier: "aman",
        title: "Aman — Tidak Terkena Guncangan Signifikan",
        detail: `Lokasi Anda berjarak ±${Math.round(dist)} km di luar kontur guncangan utama.`,
      };
    }
  }

  return {
    affected: false,
    riskTier: "aman",
    title: "Aman — Di Luar Area Simulasi",
    detail: "Lokasi Anda tidak terdampak oleh simulasi aktif.",
  };
}

export function resolveActiveScenario(
  selectedLocationId: string | null,
  customGpsScenario: UserLocationScenario | null
): UserLocationScenario | null {
  if (!selectedLocationId) return null;
  if (selectedLocationId === "custom-gps") {
    return customGpsScenario;
  }
  const preset = USER_LOCATION_SCENARIOS.find((l) => l.id === selectedLocationId);
  return preset ? buildScenarioFromCoords(preset.name, preset.coordinates) : null;
}

export function isScenarioThreatened(
  scenario: UserLocationScenario | null
): boolean {
  return scenario !== null && (scenario.safetyStatus === "caution" || scenario.safetyStatus === "danger");
}

export function haversineKm(
  [lng1, lat1]: [number, number],
  [lng2, lat2]: [number, number]
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function pointInPolygon(
  point: [number, number],
  polygon: [number, number][]
): boolean {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Menyimpan konteks koordinat tanpa menyimpulkan risiko dari data simulasi.
 */
export function buildScenarioFromCoords(
  label: string,
  coords: [number, number]
): UserLocationScenario {
  const placeholderRoute = {
    label: "Rute belum tersedia",
    distanceKm: 0,
    durationMin: 0,
    riskScore: 0,
    coordinates: [coords],
  };

  return {
    id: "custom-gps",
    name: label,
    regionLabel: "Koordinat Lokasi Anda",
    coordinates: coords,
    safetyStatus: "unknown",
    safetyBadge: "DATA RESMI BELUM TERSEDIA",
    headline: "Dampak di titik ini belum dapat dipastikan",
    citizenSummary:
      "Informasi dampak untuk lokasi ini belum tersedia; pantau laporan resmi MAGMA.",
    analystSummary:
      "Koordinat: " + coords[1].toFixed(3) + ", " + coords[0].toFixed(3) +
      ". Belum ada analisis dampak berbasis kejadian resmi.",
    distanceFromVolcanoKm: null,
    mmiExpected: "Belum tersedia",
    ashRiskLabel: "Simulasi dinonaktifkan",
    mitigationSteps: [
      {
        id: "gps-official-data",
        title: "Pantau informasi resmi MAGMA",
        detail:
          "Status bahaya untuk titik ini belum dapat ditentukan dari data resmi yang tersedia.",
        priority: "info",
      },
    ],
    broadcastSentences: [
      "Dampak bahaya untuk lokasi ini belum dapat dipastikan.",
      "Ikuti informasi dan arahan resmi dari MAGMA Indonesia, PVMBG, serta pemerintah daerah.",
    ],
    route: {
      originLabel: label,
      shelterLabel: "Belum tersedia",
      originCoords: coords,
      shelterCoords: coords,
      dijkstra: {
        ...placeholderRoute,
        label: "Rute belum tersedia",
        notes: ["Belum dihitung dari data kejadian resmi."],
        turnByTurn: [],
      },
      shortestPath: {
        ...placeholderRoute,
        label: "Rute belum tersedia",
        hazardWarning: "Belum dihitung dari data kejadian resmi.",
      },
    },
  };
}
export async function searchIndonesianPlace(
  query: string
): Promise<{ name: string; coords: [number, number] } | null> {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  const preset = USER_LOCATION_SCENARIOS.find((s) =>
    s.name.toLowerCase().includes(q)
  );
  if (preset) {
    return { name: preset.name, coords: preset.coordinates };
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&countrycodes=id&limit=1&q=${encodeURIComponent(
        query
      )}`,
      { headers: { "Accept-Language": "id" } }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      display_name: string;
      lon: string;
      lat: string;
    }[];
    if (!data.length) return null;
    const first = data[0];
    const shortName = first.display_name.split(",").slice(0, 2).join(", ");
    return {
      name: shortName,
      coords: [parseFloat(first.lon), parseFloat(first.lat)],
    };
  } catch {
    return null;
  }
}
