import {
  ASH_TRAJECTORY_FRAMES,
  EARTHQUAKES,
  INARISK_REGION_ZONES,
  USER_LOCATION_SCENARIOS,
  VOLCANOES,
} from "@/data/mockGeohazard";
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

  const targetId =
    simulation.kind === "eruption" ? simulation.volcanoId : simulation.quakeId;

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

  if (simulation.kind === "eruption") {
    const v = VOLCANOES.find((item) => item.id === simulation.volcanoId);
    if (v) {
      const dist = haversineKm(coords, v.coordinates);
      if (dist <= v.safeRadiusKm) {
        return {
          affected: true,
          riskTier: "tinggi",
          title: `Masuk Radius Bahaya ${v.name}`,
          detail: `Jarak Anda ${Math.round(dist)} km (batas aman ${v.safeRadiusKm} km).`,
        };
      }
      return {
        affected: false,
        riskTier: "aman",
        title: `Aman — Lokasi Anda Tidak Terkena Erupsi ${v.name.replace("Gunung ", "")}`,
        detail: `Posisi Anda berjarak ±${Math.round(dist)} km dan berada di luar jalur abu simulasi.`,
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

export function createDirectionalConePolygon(
  origin: [number, number],
  lengthKm: number,
  spreadWidthKm: number,
  bearingDeg: number,
  steps = 20
): [number, number][] {
  const [lng0, lat0] = origin;
  const radBearing = ((90 - bearingDeg) * Math.PI) / 180;
  const kmPerLat = 110.574;
  const kmPerLng = 111.32 * Math.cos((lat0 * Math.PI) / 180);

  const centerOffsetLng = (Math.cos(radBearing) * (lengthKm * 0.5)) / kmPerLng;
  const centerOffsetLat = (Math.sin(radBearing) * (lengthKm * 0.5)) / kmPerLat;
  const cLng = lng0 + centerOffsetLng;
  const cLat = lat0 + centerOffsetLat;

  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const lx = (lengthKm / 2) * Math.cos(theta);
    const ly = (spreadWidthKm / 2) * Math.sin(theta);
    const rx = lx * Math.cos(radBearing) - ly * Math.sin(radBearing);
    const ry = lx * Math.sin(radBearing) + ly * Math.cos(radBearing);
    pts.push([cLng + rx / kmPerLng, cLat + ry / kmPerLat]);
  }
  return pts;
}

export function resolveActiveScenario(
  selectedLocationId: string | null,
  customGpsScenario: UserLocationScenario | null
): UserLocationScenario | null {
  if (!selectedLocationId) return null;
  if (selectedLocationId === "custom-gps") {
    return customGpsScenario;
  }
  return USER_LOCATION_SCENARIOS.find((l) => l.id === selectedLocationId) ?? null;
}

export function isScenarioThreatened(
  scenario: UserLocationScenario | null
): boolean {
  return scenario !== null && scenario.safetyStatus !== "safe";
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
 * Menghitung skenario keselamatan dinamis berdasarkan koordinat GPS atau hasil pencarian alamat.
 */
export function buildScenarioFromCoords(
  label: string,
  coords: [number, number],
  hourIndex: number
): UserLocationScenario {
  const krakatau = VOLCANOES[0];
  const mainQuake = EARTHQUAKES[0];
  const distKrakatau = Math.round(haversineKm(coords, krakatau.coordinates));
  const distQuake = Math.round(haversineKm(coords, mainQuake.coordinates));

  const frame = ASH_TRAJECTORY_FRAMES[hourIndex] ?? ASH_TRAJECTORY_FRAMES[2];
  const inAshCore = pointInPolygon(coords, frame.innerCoreCoords);
  const inAshOuter = pointInPolygon(coords, frame.polygonCoords);

  const safetyStatus: "safe" | "caution" | "danger" =
    distKrakatau <= 25 || inAshCore
      ? "danger"
      : inAshOuter || distQuake <= 135
      ? "caution"
      : "safe";

  const safetyBadge =
    safetyStatus === "danger"
      ? "ZONA BAHAYA & ABU TEBAL"
      : safetyStatus === "caution"
      ? "WASPADA ABU / GUNCANGAN"
      : "ZONA AMAN TERPANTAU";

  const mmiExpected =
    distQuake <= 25
      ? "VI–VII MMI"
      : distQuake <= 65
      ? "V–VI MMI"
      : distQuake <= 145
      ? "III–IV MMI"
      : "I–II MMI (Tidak Terasa)";

  const ashRiskLabel = inAshCore
    ? "Paparan Abu Pekat"
    : inAshOuter
    ? "Paparan Abu Sedang–Tipis"
    : "Di Luar Jalur Abu Aktif";

  // Nearest safe inland shelter shifted northeast away from Selat Sunda
  const shelterCoords: [number, number] = [
    Number((coords[0] + 0.045).toFixed(4)),
    Number((coords[1] + 0.052).toFixed(4)),
  ];
  const mid1: [number, number] = [
    Number((coords[0] + 0.012).toFixed(4)),
    Number((coords[1] + 0.021).toFixed(4)),
  ];
  const mid2: [number, number] = [
    Number((coords[0] + 0.03).toFixed(4)),
    Number((coords[1] + 0.036).toFixed(4)),
  ];
  const directDist = Math.max(2.8, Number(haversineKm(coords, shelterCoords).toFixed(1)));
  const dijkstraDist = Number((directDist * 1.18).toFixed(1));

  return {
    id: "custom-gps",
    name: label,
    regionLabel: "Koordinat Lokasi Anda",
    coordinates: coords,
    safetyStatus,
    safetyBadge,
    headline:
      safetyStatus === "danger"
        ? "Segera Gunakan Masker & Menjauh ke Posko Tinggi"
        : safetyStatus === "caution"
        ? "Aman dari Awan Panas, Waspadai Abu & Gempa Susulan"
        : "Lokasi Anda Relatif Aman dari Dampak Langsung",
    citizenSummary:
      safetyStatus === "safe"
        ? `Posisi Anda (${label}) berjarak ${distKrakatau} km dari Gunung Anak Krakatau dan berada di luar jalur abu aktif saat ini. Tetap ikuti informasi resmi.`
        : `Posisi Anda (${label}) berjarak ${distKrakatau} km dari Anak Krakatau dengan status ${ashRiskLabel} dan estimasi guncangan ${mmiExpected}. Ikuti rute hijau menuju titik aman terdekat.`,
    analystSummary: `Analisis spasial koordinat [${coords[1].toFixed(3)}, ${coords[0].toFixed(3)}]: jarak episentrum ${distQuake} km (${mmiExpected}), status poligon trajektori ${ashRiskLabel} pada ${frame.label}.`,
    distanceFromVolcanoKm: distKrakatau,
    mmiExpected,
    ashRiskLabel,
    mitigationSteps: [
      {
        id: "gps-1",
        title:
          safetyStatus === "safe"
            ? "Pantau Pembaruan Status Gunung Api"
            : "Lindungi Pernapasan dengan Masker",
        detail:
          safetyStatus === "safe"
            ? "Pastikan anggota keluarga dan rencana perjalanan udara tidak melintasi 8 bandara terdampak."
            : "Gunakan masker N95 atau medis rangkap, tutup ventilasi, dan amankan sumber air bersih.",
        priority: safetyStatus === "safe" ? "info" : "urgent",
      },
      {
        id: "gps-2",
        title:
          safetyStatus === "safe"
            ? "Kondisi Aman — Evakuasi Tidak Diperlukan"
            : "Cek Rute Evakuasi Risk-Aware",
        detail:
          safetyStatus === "safe"
            ? "Lokasi Anda berada di luar radius ancaman aktif erupsi, guncangan kuat, maupun sebaran abu pekat."
            : "Sistem Dijkstra memprioritaskan jalan arteri stabil dan menjauhi segmen pesisir atau jembatan retak.",
        priority: safetyStatus === "safe" ? "info" : "recommended",
      },
    ],
    broadcastSentences: [
      `Pembaruan lokasi SuaraBumi untuk ${label}.`,
      `Posisi Anda berjarak ${distKrakatau} kilometer dari Gunung Anak Krakatau dengan status ${safetyBadge.toLowerCase()}.`,
      safetyStatus === "safe"
        ? "Lokasi Anda saat ini berada di zona aman, namun tetap periksa jadwal penerbangan bila bepergian ke wilayah barat Jawa."
        : "Kenakan masker pelindung abu, hindari bangunan retak, dan ikuti jalur hijau evakuasi menuju posko aman terdekat.",
    ],
    route: {
      originLabel: label,
      shelterLabel: `Posko Aman Sektor ${label.split(",")[0]}`,
      originCoords: coords,
      shelterCoords,
      dijkstra: {
        label: "Rute Aman Dijkstra",
        distanceKm: dijkstraDist,
        durationMin: Math.round(dijkstraDist * 1.45),
        riskScore: safetyStatus === "danger" ? 0.19 : 0.11,
        coordinates: [coords, mid1, mid2, shelterCoords],
        notes: [
          "Menghindari koridor rawan retakan tanah & pantai",
          "Prioritas jalan beraspal lebar menuju elevasi lebih aman",
        ],
        turnByTurn: [
          {
            instruction: `Mulai bergerak ke arah timur laut meninggalkan ${label}`,
            distanceText: `${(dijkstraDist * 0.35).toFixed(1)} km`,
            maneuver: "straight",
          },
          {
            instruction: "Ambil jalur arteri darat menjauhi pesisir & zona abu pekat",
            distanceText: `${(dijkstraDist * 0.45).toFixed(1)} km`,
            maneuver: "left",
          },
          {
            instruction: `Tiba di Posko Aman Sektor ${label.split(",")[0]}`,
            distanceText: `${(dijkstraDist * 0.2).toFixed(1)} km`,
            maneuver: "arrive",
          },
        ],
      },
      shortestPath: {
        label: "Jalur Terpendek Biasa",
        distanceKm: directDist,
        durationMin: Math.round(directDist * 1.3),
        riskScore: 0.72,
        coordinates: [
          coords,
          [
            Number((coords[0] + 0.03).toFixed(4)),
            Number((coords[1] + 0.015).toFixed(4)),
          ],
          shelterCoords,
        ],
        hazardWarning:
          "Melewati koridor berisiko lebih tinggi terhadap kepadatan atau kerawanan geologi lokal.",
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
