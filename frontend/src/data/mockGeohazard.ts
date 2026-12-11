import {
  AffectedAirport,
  AffectedDistrict,
  AshTrajectoryFrame,
  DisasterFeedItem,
  EarthquakeRecord,
  InaRiskRegionZone,
  InaRiskTier,
  LstmPoint,
  UserLocationScenario,
  VolcanoRecord,
  WindLayer,
} from "@/types/disaster";

export const INARISK_COLOR_META: Record<
  InaRiskTier,
  { label: string; color: string; badgeBg: string; text: string }
> = {
  tinggi: {
    label: "Risiko Tinggi",
    color: "#dc2626",
    badgeBg: "#fee2e2",
    text: "#7f1d1d",
  },
  sedang: {
    label: "Risiko Sedang",
    color: "#ea580c",
    badgeBg: "#ffedd5",
    text: "#7c2d12",
  },
  waspada: {
    label: "Waspada",
    color: "#eab308",
    badgeBg: "#fef9c3",
    text: "#713f12",
  },
  aman: {
    label: "Aman / Rendah",
    color: "#16a34a",
    badgeBg: "#dcfce7",
    text: "#14532d",
  },
};

export const VOLCANO_LEVEL_META = {
  1: {
    label: "Normal",
    color: "#15803d",
    pillBg: "#dcfce7",
    pillText: "#14532d",
  },
  2: {
    label: "Waspada",
    color: "#ca8a04",
    pillBg: "#fef9c3",
    pillText: "#713f12",
  },
  3: {
    label: "Siaga",
    color: "#c2410c",
    pillBg: "#ffedd5",
    pillText: "#7c2d12",
  },
  4: {
    label: "Awas",
    color: "#dc2626",
    pillBg: "#fee2e2",
    pillText: "#7f1d1d",
  },
} as const;

export const MAGMA_STATUS_SUMMARY = {
  level4Count: 1,
  level3Count: 2,
  level2Count: 18,
  level1Count: 48,
  totalMonitored: 69,
  lastSyncWib: "18 Sep 2026, 14:20 WIB",
  sourceNote: "Simulasi Data Terstruktur (MAGMA + BMKG + Open-Meteo)",
};

function buildLstmSeries(
  observed: number[],
  predicted: number[],
  spreadRatio = 0.14
): LstmPoint[] {
  const obsLabels = ["-24j", "-20j", "-16j", "-12j", "-8j", "-4j", "0j"];
  const predLabels = ["0j", "+4j", "+8j", "+12j", "+16j", "+20j", "+24j"];
  const points: LstmPoint[] = obsLabels.map((lbl, idx) => ({
    hourLabel: lbl,
    hourIndex: -24 + idx * 4,
    observed: observed[idx] ?? 0,
    predicted: idx === 6 ? predicted[0] : null,
    lowerBound:
      idx === 6 ? Math.max(0, Math.round(predicted[0] * (1 - spreadRatio))) : null,
    upperBound:
      idx === 6 ? Math.round(predicted[0] * (1 + spreadRatio)) : null,
  }));

  for (let i = 1; i < predLabels.length; i++) {
    const val = predicted[i] ?? 0;
    points.push({
      hourLabel: predLabels[i],
      hourIndex: i * 4,
      observed: null,
      predicted: val,
      lowerBound: Math.max(0, Math.round(val * (1 - spreadRatio * (1 + i * 0.12)))),
      upperBound: Math.round(val * (1 + spreadRatio * (1 + i * 0.12))),
    });
  }
  return points;
}

export const VOLCANOES: VolcanoRecord[] = [
  {
    id: "anak-krakatau",
    name: "Gunung Anak Krakatau",
    province: "Lampung Selatan (Selat Sunda)",
    coordinates: [105.423, -6.102],
    elevationM: 157,
    level: 4,
    levelLabel: "Awas",
    aviationColor: "RED",
    safeRadiusKm: 10,
    ashColumnHeightM: 14500,
    lastUpdated: "18 Sep 2026 • 14:15 WIB",
    visualSummary:
      "Kolom abu kelabu pekat setinggi ±14.500 m di atas puncak condong ke arah Timur-Timur Laut membawa material halus menuju Lampung Selatan, Banten, hingga Bandung Raya.",
    officialRecommendation:
      "Masyarakat dan wisatawan dilarang mendekati radius 10 km dari kawah aktif. Waspadai hujan abu lebat serta potensi gelombang tinggi di pesisir Selat Sunda.",
    eruptionPotential: {
      status: "Sedang Erupsi",
      simKind: "eruption",
      linkedQuakeId: "eq-vulkanik-krakatau",
      willTriggerQuake: true,
      willEmitAsh: true,
      next24hSummary:
        "Aktivitas erupsi abu terus berlangsung; sebaran abu vulkanik bergerak ke Timur-Tenggara menuju Banten, Jabodetabek, dan Bandung Raya.",
      windHeadingDeg: 102,
      windHeadingLabel: "Timur–Tenggara (ESE)",
      predictedAshReachKm: 310,
      predictedAffectedCities: [
        "Kalianda",
        "Anyar & Cilegon",
        "Tangerang & Jakarta",
        "Bandung Raya",
      ],
    },
    broadcastScript: [
      "Laporan Erupsi SuaraBumi: Gunung Anak Krakatau berstatus Level Empat Awas.",
      "Tinggi kolom abu terpantau empat belas ribu lima ratus meter bergerak ke arah timur menuju Banten dan Bandung Raya.",
      "Radius sepuluh kilometer dari kawah harus steril. Warga di lima belas kecamatan terdampak diimbau memakai masker N sembilan lima.",
    ],
    lstmForecast: buildLstmSeries(
      [18, 22, 31, 46, 63, 89, 114],
      [112, 106, 92, 78, 64, 51, 43],
      0.14
    ),
    lstmMetrics: { mae: 1.42, poissonDeviance: 0.31, expectedNext24hTotal: 434 },
  },
  {
    id: "merapi",
    name: "Gunung Merapi",
    province: "DI Yogyakarta & Jawa Tengah",
    coordinates: [110.446, -7.54],
    elevationM: 2968,
    level: 3,
    levelLabel: "Siaga",
    aviationColor: "ORANGE",
    safeRadiusKm: 7,
    ashColumnHeightM: 1200,
    lastUpdated: "18 Sep 2026 • 14:00 WIB",
    visualSummary:
      "Teramati guguran lava pijar ke arah barat daya (Kali Bebeng) sejauh 1.800 m dan embusan asap solfatara putih tebal.",
    officialRecommendation:
      "Hindari aktivitas di sektor selatan–barat daya hingga 7 km dan waspadai bahaya lahar saat hujan di puncak.",
    eruptionPotential: {
      status: "Potensi Tinggi",
      simKind: "quake",
      linkedQuakeId: "eq-vulkanik-merapi",
      willTriggerQuake: true,
      willEmitAsh: false,
      next24hSummary:
        "Tekanan kubah lava meningkat (215 gempa guguran/vulkanik dalam 24 jam). Ancaman dominan berupa gempa vulkanik dangkal & guguran lava lokal di lereng Sleman–Klaten.",
      windHeadingDeg: 118,
      windHeadingLabel: "Tenggara (Klaten–Boyolali)",
      predictedAshReachKm: 42,
      predictedAffectedCities: ["Sleman", "Klaten", "Boyolali", "Magelang"],
    },
    broadcastScript: [
      "Pembaruan Gunung Merapi pada status Level Tiga Siaga.",
      "Teramati guguran lava pijar ke arah Kali Bebeng sejauh seribu delapan ratus meter.",
      "Masyarakat dilarang beraktivitas di sektor selatan dan barat daya dalam radius tujuh kilometer.",
    ],
    lstmForecast: buildLstmSeries(
      [24, 29, 27, 34, 38, 41, 44],
      [43, 42, 39, 36, 35, 33, 30],
      0.16
    ),
    lstmMetrics: { mae: 1.18, poissonDeviance: 0.27, expectedNext24hTotal: 215 },
  },
  {
    id: "lewotobi",
    name: "Gunung Lewotobi Laki-Laki",
    province: "Nusa Tenggara Timur",
    coordinates: [122.775, -8.542],
    elevationM: 1584,
    level: 3,
    levelLabel: "Siaga",
    aviationColor: "ORANGE",
    safeRadiusKm: 6,
    ashColumnHeightM: 2100,
    lastUpdated: "18 Sep 2026 • 13:50 WIB",
    visualSummary:
      "Aktivitas gempa embusan dan vulkanik dalam meningkat; lontaran material pijar terpantau di sekitar bibir kawah.",
    officialRecommendation:
      "Warga tidak beraktivitas dalam radius 6 km dari pusat erupsi dan menyiapkan masker abu.",
    eruptionPotential: {
      status: "Potensi Tinggi",
      simKind: "eruption",
      willTriggerQuake: false,
      willEmitAsh: true,
      next24hSummary:
        "Suplai magma memicu potensi erupsi kolom abu setinggi 2–3 km yang tertiup ke arah barat–barat daya (Flores Timur) tanpa gempa merusak.",
      windHeadingDeg: 255,
      windHeadingLabel: "Barat–Barat Daya (WSW)",
      predictedAshReachKm: 48,
      predictedAffectedCities: ["Flores Timur", "Wulanggitang", "Larantuka"],
    },
    broadcastScript: [
      "Gunung Lewotobi Laki-Laki berada pada Level Tiga Siaga.",
      "Tinggi kolom embusan mencapai dua ribu seratus meter dengan peningkatan gempa vulkanik dalam.",
      "Jaga jarak aman minimal enam kilometer dari pusat kawah.",
    ],
    lstmForecast: buildLstmSeries(
      [16, 19, 25, 28, 33, 37, 40],
      [39, 38, 36, 34, 31, 28, 25],
      0.15
    ),
    lstmMetrics: { mae: 1.09, poissonDeviance: 0.25, expectedNext24hTotal: 192 },
  },
  {
    id: "semeru",
    name: "Gunung Semeru",
    province: "Jawa Timur",
    coordinates: [112.922, -8.108],
    elevationM: 3676,
    level: 2,
    levelLabel: "Waspada",
    aviationColor: "YELLOW",
    safeRadiusKm: 5,
    ashColumnHeightM: 800,
    lastUpdated: "18 Sep 2026 • 13:30 WIB",
    visualSummary:
      "Letusan skala sedang berkala dari Kawah Jonggring Seloko dengan kolom abu putih kelabu setinggi 800 m.",
    officialRecommendation:
      "Tidak beraktivitas di sektor tenggara sepanjang Besuk Kobokan sejauh 13 km dari puncak.",
    eruptionPotential: {
      status: "Potensi Sedang",
      simKind: "eruption",
      willTriggerQuake: false,
      willEmitAsh: true,
      next24hSummary:
        "Letusan embusan skala sedang berkala dengan sebaran abu ringan ke selatan–tenggara arah Lumajang (tanpa gempa tektonik pemicu).",
      windHeadingDeg: 145,
      windHeadingLabel: "Tenggara (Lumajang)",
      predictedAshReachKm: 35,
      predictedAffectedCities: ["Pronojiwo", "Candipuro (Lumajang)"],
    },
    broadcastScript: [
      "Gunung Semeru di Jawa Timur berstatus Level Dua Waspada.",
      "Tercatat letusan skala sedang dengan tinggi abu delapan ratus meter di atas puncak.",
      "Warga diminta menjauhi aliran Besuk Kobokan sejauh tiga belas kilometer.",
    ],
    lstmForecast: buildLstmSeries(
      [14, 16, 15, 19, 18, 21, 20],
      [20, 19, 18, 17, 16, 16, 15],
      0.18
    ),
    lstmMetrics: { mae: 0.84, poissonDeviance: 0.21, expectedNext24hTotal: 101 },
  },
  {
    id: "marapi",
    name: "Gunung Marapi",
    province: "Sumatera Barat",
    coordinates: [100.474, -0.381],
    elevationM: 2891,
    level: 2,
    levelLabel: "Waspada",
    aviationColor: "YELLOW",
    safeRadiusKm: 4.5,
    ashColumnHeightM: 600,
    lastUpdated: "18 Sep 2026 • 13:10 WIB",
    visualSummary:
      "Terpantau embusan abu ringan dengan intensitas kegempaan tremor menerus amplitudo 1.5 mm.",
    officialRecommendation:
      "Pendaki dan warga dilarang memasuki radius 4.5 km dari Kawah Verbeek.",
    eruptionPotential: {
      status: "Potensi Sedang",
      simKind: "eruption",
      willTriggerQuake: false,
      willEmitAsh: true,
      next24hSummary:
        "Embusan abu vulkanik ringan berpotensi mengarah ke timur menuju lembah Tanah Datar & Agam.",
      windHeadingDeg: 90,
      windHeadingLabel: "Timur (Tanah Datar)",
      predictedAshReachKm: 28,
      predictedAffectedCities: ["Agam", "Tanah Datar", "Bukittinggi"],
    },
    broadcastScript: [
      "Gunung Marapi di Sumatera Barat berstatus Level Dua Waspada.",
      "Tremor menerus masih terekam dengan embusan abu ringan setinggi enam ratus meter.",
      "Pendaki dilarang mendekati Kawah Verbeek dalam radius empat setengah kilometer.",
    ],
    lstmForecast: buildLstmSeries(
      [11, 12, 14, 13, 16, 15, 17],
      [17, 16, 15, 15, 14, 13, 13],
      0.18
    ),
    lstmMetrics: { mae: 0.79, poissonDeviance: 0.19, expectedNext24hTotal: 86 },
  },
  {
    id: "tangkuban-parahu",
    name: "Gunung Tangkuban Parahu",
    province: "Jawa Barat (Bandung Raya)",
    coordinates: [107.6, -6.77],
    elevationM: 2084,
    level: 1,
    levelLabel: "Normal",
    aviationColor: "GREEN",
    safeRadiusKm: 1.5,
    ashColumnHeightM: 0,
    lastUpdated: "18 Sep 2026 • 12:00 WIB",
    visualSummary:
      "Asap kawah tipis berwarna putih setinggi 50–100 m; kegempaan lokal berada pada ambang normal.",
    officialRecommendation:
      "Aman dikunjungi dengan mematuhi jarak aman di bibir Kawah Ratu serta mewaspadai paparan abu kiriman dari Selat Sunda.",
    eruptionPotential: {
      status: "Stabil",
      simKind: "none",
      willTriggerQuake: false,
      willEmitAsh: false,
      next24hSummary:
        "Tidak ada potensi erupsi maupun gempa vulkanik signifikan dalam 24 jam ke depan. Bandung Raya hanya waspada abu kiriman Anak Krakatau.",
      windHeadingDeg: 110,
      windHeadingLabel: "Timur–Tenggara (Stabil)",
      predictedAshReachKm: 5,
      predictedAffectedCities: ["Lembang (Aman)"],
    },
    broadcastScript: [
      "Gunung Tangkuban Parahu berada pada kondisi Level Satu Normal.",
      "Aktivitas lokal stabil, namun masyarakat Bandung Raya tetap diimbau mewaspadai abu kiriman dari Selat Sunda.",
    ],
    lstmForecast: buildLstmSeries(
      [2, 3, 2, 4, 3, 2, 3],
      [3, 3, 2, 3, 2, 2, 2],
      0.25
    ),
    lstmMetrics: { mae: 0.42, poissonDeviance: 0.12, expectedNext24hTotal: 14 },
  },
];

export const EARTHQUAKES: EarthquakeRecord[] = [
  {
    id: "eq-selat-sunda-2026",
    title: "Gempa Tektonik Selat Sunda",
    sourceType: "tektonik",
    sourceLabel: "Tektonik (Zona Subduksi / Sesar)",
    timeWib: "18 Sep 2026 • 13:42:18 WIB",
    coordinates: [105.38, -6.16],
    magnitude: 6.1,
    depthKm: 14,
    mmiMax: "VI–VII MMI",
    nearestVolcano: "Gunung Anak Krakatau (8 km)",
    tsunamiPotential: false,
    summary:
      "Gempa tektonik patahan Selat Sunda memicu guncangan kuat di pesisir Lampung Selatan dan Banten barat (V–VII MMI). Memicu retakan jalan pesisir.",
    broadcastScript: [
      "Informasi Gempa Tektonik SuaraBumi: Telah terjadi gempa berkekuatan magnitudo enam koma satu di Selat Sunda pada kedalaman empat belas kilometer.",
      "Guncangan mencapai skala enam hingga tujuh M M I di pesisir Banten dan Lampung Selatan, namun tidak berpotensi tsunami besar.",
      "Periksa kondisi dinding rumah dan hindari tebing pantai yang berpotensi longsor saat gempa susulan.",
    ],
    shakeContours: [
      {
        mmi: "VII MMI",
        radiusKm: 22,
        color: "#dc2626",
        label: "Sangat Kuat (Kerusakan ringan-sedang bangunan)",
      },
      {
        mmi: "V–VI MMI",
        radiusKm: 55,
        color: "#c2410c",
        label: "Kuat (Terasa merata, barang jatuh)",
      },
      {
        mmi: "III–IV MMI",
        radiusKm: 135,
        color: "#ca8a04",
        label: "Sedang (Terasa hingga Jabodetabek)",
      },
    ],
  },
  {
    id: "eq-vulkanik-krakatau",
    title: "Gempa Vulkanik Dalam Anak Krakatau",
    sourceType: "vulkanik",
    sourceLabel: "Vulkanik (Aktivitas Magma Gunung Api)",
    linkedVolcanoId: "anak-krakatau",
    timeWib: "18 Sep 2026 • 14:05:11 WIB",
    coordinates: [105.43, -6.09],
    magnitude: 4.3,
    depthKm: 4,
    mmiMax: "IV–V MMI",
    nearestVolcano: "Gunung Anak Krakatau (Pusat Kawah)",
    tsunamiPotential: false,
    summary:
      "Rangkaian gempa vulkanik dangkal-dalam akibat migrasi magma yang memicu erupsi abu Anak Krakatau. Getaran terasa di Kalianda & Anyer.",
    broadcastScript: [
      "Laporan Gempa Vulkanik Anak Krakatau: Terekam gempa vulkanik magnitudo empat koma tiga pada kedalaman empat kilometer di tubuh gunung.",
      "Aktivitas ini berkorelasi langsung dengan suplai magma ke permukaan yang menaikkan kolom abu vulkanik.",
    ],
    shakeContours: [
      {
        mmi: "V MMI",
        radiusKm: 18,
        color: "#dc2626",
        label: "Kuat di sekitar gugusan kepulauan Krakatau",
      },
      {
        mmi: "III–IV MMI",
        radiusKm: 52,
        color: "#ea580c",
        label: "Terasa ringan di pesisir Kalianda & Anyer",
      },
    ],
  },
  {
    id: "eq-sukabumi-2026",
    title: "Gempa Tektonik Selatan Sukabumi",
    sourceType: "tektonik",
    sourceLabel: "Tektonik (Sesar Aktif Darat/Laut)",
    timeWib: "18 Sep 2026 • 10:12:04 WIB",
    coordinates: [106.72, -7.42],
    magnitude: 4.9,
    depthKm: 19,
    mmiMax: "IV MMI",
    nearestVolcano: "Gunung Gede (78 km)",
    tsunamiPotential: false,
    summary:
      "Gempa tektonik dangkal terasa sedang di pesisir Sukabumi, Cianjur, dan Bogor selatan tanpa laporan kerusakan struktural.",
    broadcastScript: [
      "Informasi Gempa Tektonik Jawa Barat: Gempa magnitudo empat koma sembilan mengguncang selatan Sukabumi pada kedalaman sembilan belas kilometer.",
      "Guncangan terasa sedang di Sukabumi dan Cianjur tanpa potensi tsunami.",
    ],
    shakeContours: [
      {
        mmi: "IV MMI",
        radiusKm: 35,
        color: "#ea580c",
        label: "Sedang (Jendela bergetar)",
      },
      {
        mmi: "II–III MMI",
        radiusKm: 72,
        color: "#eab308",
        label: "Ringan hingga Cianjur & Bogor",
      },
    ],
  },
  {
    id: "eq-vulkanik-merapi",
    title: "Gempa Vulkanik Dangkal Gunung Merapi",
    sourceType: "vulkanik",
    sourceLabel: "Vulkanik (Tekanan Kubah Lava)",
    linkedVolcanoId: "merapi",
    timeWib: "18 Sep 2026 • 13:55:00 WIB",
    coordinates: [110.44, -7.545],
    magnitude: 3.6,
    depthKm: 2.5,
    mmiMax: "III–IV MMI",
    nearestVolcano: "Gunung Merapi (0.5 km)",
    tsunamiPotential: false,
    summary:
      "Gempa vulkanik dangkal & guguran lava lokal yang berpotensi memicu awan panas guguran di sektor barat daya Merapi.",
    broadcastScript: [
      "Pemantauan Kegempaan Vulkanik Merapi: Tercatat gempa vulkanik dangkal magnitudo tiga koma enam akibat desakan kubah lava.",
      "Masyarakat lereng Sleman dan Magelang diimbau menjaga jarak aman tujuh kilometer.",
    ],
    shakeContours: [
      {
        mmi: "IV MMI",
        radiusKm: 12,
        color: "#dc2626",
        label: "Lokal Lereng Puncak Merapi",
      },
      {
        mmi: "II–III MMI",
        radiusKm: 28,
        color: "#eab308",
        label: "Terasa tipis di Kaliurang & Klaten",
      },
    ],
  },
];

export const ATMOSPHERIC_WINDS: WindLayer[] = [
  {
    altitudeM: 3000,
    pressureHpa: 700,
    speedKmh: 28,
    directionDeg: 68,
    directionCardinal: "Timur Laut (ENE)",
  },
  {
    altitudeM: 8000,
    pressureHpa: 350,
    speedKmh: 44,
    directionDeg: 95,
    directionCardinal: "Timur (E)",
  },
  {
    altitudeM: 14500,
    pressureHpa: 150,
    speedKmh: 62,
    directionDeg: 108,
    directionCardinal: "Timur-Tenggara (ESE)",
  },
];

function createOrientedEllipsePolygon(
  center: [number, number],
  lengthKm: number,
  widthKm: number,
  bearingDeg: number,
  steps = 28
): [number, number][] {
  const [lng0, lat0] = center;
  const radBearing = ((90 - bearingDeg) * Math.PI) / 180;
  const kmPerDegLat = 110.574;
  const kmPerDegLng = 111.32 * Math.cos((lat0 * Math.PI) / 180);
  const pts: [number, number][] = [];

  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const localX = (lengthKm / 2) * Math.cos(theta);
    const localY = (widthKm / 2) * Math.sin(theta);

    const rotX = localX * Math.cos(radBearing) - localY * Math.sin(radBearing);
    const rotY = localX * Math.sin(radBearing) + localY * Math.cos(radBearing);

    pts.push([lng0 + rotX / kmPerDegLng, lat0 + rotY / kmPerDegLat]);
  }
  return pts;
}

export const ASH_TRAJECTORY_FRAMES: AshTrajectoryFrame[] = [
  {
    hourOffset: 0,
    label: "T+00 Jam (Awal Erupsi)",
    plumeCenter: [105.55, -6.08],
    spreadKm: 42,
    lengthKm: 65,
    bearingDeg: 78,
    maxConcentrationUgM3: 1850,
    polygonCoords: createOrientedEllipsePolygon([105.55, -6.08], 65, 42, 78),
    innerCoreCoords: createOrientedEllipsePolygon([105.48, -6.1], 32, 20, 78),
    affectedDistrictCount: 5,
    closedAirportCount: 1,
    headline:
      "Kolom abu Anak Krakatau mencapai 14.500 m; hujan abu tebal turun di Rajabasa & Anyer.",
  },
  {
    hourOffset: 6,
    label: "T+06 Jam (Lintas Banten)",
    plumeCenter: [106.25, -6.22],
    spreadKm: 82,
    lengthKm: 195,
    bearingDeg: 96,
    maxConcentrationUgM3: 1120,
    polygonCoords: createOrientedEllipsePolygon([106.25, -6.22], 195, 82, 96),
    innerCoreCoords: createOrientedEllipsePolygon([105.92, -6.16], 98, 42, 94),
    affectedDistrictCount: 11,
    closedAirportCount: 5,
    headline:
      "Awan abu menyeberangi Selat Sunda & Banten; 5 bandara Jabodetabek-Banten terdampak.",
  },
  {
    hourOffset: 12,
    label: "T+12 Jam (Bandung Raya)",
    plumeCenter: [106.68, -6.48],
    spreadKm: 108,
    lengthKm: 310,
    bearingDeg: 104,
    maxConcentrationUgM3: 680,
    polygonCoords: createOrientedEllipsePolygon([106.68, -6.48], 310, 108, 104),
    innerCoreCoords: createOrientedEllipsePolygon([106.2, -6.32], 145, 52, 100),
    affectedDistrictCount: 15,
    closedAirportCount: 8,
    headline:
      "Sebaran abu mencapai Bandung Raya; 15 kecamatan & 8 bandara tutup sementara (~2.300 penerbangan).",
  },
  {
    hourOffset: 18,
    label: "T+18 Jam (Dispersi Timur)",
    plumeCenter: [106.95, -6.62],
    spreadKm: 125,
    lengthKm: 360,
    bearingDeg: 108,
    maxConcentrationUgM3: 410,
    polygonCoords: createOrientedEllipsePolygon([106.95, -6.62], 360, 125, 108),
    innerCoreCoords: createOrientedEllipsePolygon([106.45, -6.45], 160, 58, 105),
    affectedDistrictCount: 15,
    closedAirportCount: 8,
    headline:
      "Konsentrasi abu menipis di pesisir, namun partikel halus bertahan di ruang udara Jawa Barat.",
  },
  {
    hourOffset: 24,
    label: "T+24 Jam (Pemantauan Lanjut)",
    plumeCenter: [107.12, -6.7],
    spreadKm: 132,
    lengthKm: 390,
    bearingDeg: 110,
    maxConcentrationUgM3: 260,
    polygonCoords: createOrientedEllipsePolygon([107.12, -6.7], 390, 132, 110),
    innerCoreCoords: createOrientedEllipsePolygon([106.6, -6.52], 145, 54, 108),
    affectedDistrictCount: 15,
    closedAirportCount: 6,
    headline:
      "Evaluasi pembukaan bertahap 2 bandara di barat; 15 kecamatan tetap dalam pembersihan abu.",
  },
];

export const AFFECTED_DISTRICTS: AffectedDistrict[] = [
  { id: "d1", name: "Rajabasa", regency: "Lampung Selatan", province: "Lampung", coordinates: [105.62, -5.81], ashIntensity: "Tebal", mmiScale: "VI MMI", populationExposed: 24800, onsetHour: 0 },
  { id: "d2", name: "Kalianda", regency: "Lampung Selatan", province: "Lampung", coordinates: [105.59, -5.73], ashIntensity: "Tebal", mmiScale: "VI MMI", populationExposed: 92400, onsetHour: 0 },
  { id: "d3", name: "Ketapang", regency: "Lampung Selatan", province: "Lampung", coordinates: [105.77, -5.78], ashIntensity: "Sedang", mmiScale: "V MMI", populationExposed: 51200, onsetHour: 2 },
  { id: "d4", name: "Bakauheni", regency: "Lampung Selatan", province: "Lampung", coordinates: [105.75, -5.87], ashIntensity: "Tebal", mmiScale: "VI MMI", populationExposed: 23900, onsetHour: 1 },
  { id: "d5", name: "Sidomulyo", regency: "Lampung Selatan", province: "Lampung", coordinates: [105.52, -5.62], ashIntensity: "Sedang", mmiScale: "V MMI", populationExposed: 64100, onsetHour: 2 },
  { id: "d6", name: "Padang Cermin", regency: "Pesawaran", province: "Lampung", coordinates: [105.17, -5.58], ashIntensity: "Sedang", mmiScale: "V MMI", populationExposed: 29500, onsetHour: 2 },
  { id: "d7", name: "Punduh Pidada", regency: "Pesawaran", province: "Lampung", coordinates: [105.19, -5.75], ashIntensity: "Tebal", mmiScale: "VI MMI", populationExposed: 15800, onsetHour: 1 },
  { id: "d8", name: "Teluk Pandan", regency: "Pesawaran", province: "Lampung", coordinates: [105.23, -5.52], ashIntensity: "Tipis", mmiScale: "IV MMI", populationExposed: 34200, onsetHour: 3 },
  { id: "d9", name: "Marga Punduh", regency: "Pesawaran", province: "Lampung", coordinates: [105.14, -5.69], ashIntensity: "Sedang", mmiScale: "V MMI", populationExposed: 14700, onsetHour: 2 },
  { id: "d10", name: "Cinangka", regency: "Serang", province: "Banten", coordinates: [105.87, -6.16], ashIntensity: "Tebal", mmiScale: "VII MMI", populationExposed: 61500, onsetHour: 0 },
  { id: "d11", name: "Anyar", regency: "Serang", province: "Banten", coordinates: [105.92, -6.07], ashIntensity: "Tebal", mmiScale: "VI MMI", populationExposed: 58900, onsetHour: 1 },
  { id: "d12", name: "Mancak", regency: "Serang", province: "Banten", coordinates: [106.01, -6.11], ashIntensity: "Sedang", mmiScale: "V MMI", populationExposed: 49300, onsetHour: 3 },
  { id: "d13", name: "Carita", regency: "Pandeglang", province: "Banten", coordinates: [105.84, -6.28], ashIntensity: "Tebal", mmiScale: "VII MMI", populationExposed: 34600, onsetHour: 0 },
  { id: "d14", name: "Labuan", regency: "Pandeglang", province: "Banten", coordinates: [105.83, -6.37], ashIntensity: "Tebal", mmiScale: "VI MMI", populationExposed: 55200, onsetHour: 1 },
  { id: "d15", name: "Sumur", regency: "Pandeglang", province: "Banten", coordinates: [105.59, -6.64], ashIntensity: "Sedang", mmiScale: "VI MMI", populationExposed: 25400, onsetHour: 2 },
];

export const AFFECTED_AIRPORTS: AffectedAirport[] = [
  { iata: "TKG", name: "Bandara Radin Inten II", city: "Lampung Selatan", coordinates: [105.178, -5.242], status: "Ditutup Sementara", impactedFlights: 112, impactedPassengers: 13840 },
  { iata: "CGK", name: "Bandara Soekarno-Hatta", city: "Tangerang", coordinates: [106.655, -6.125], status: "Ditutup Sementara", impactedFlights: 1580, impactedPassengers: 192400 },
  { iata: "HLP", name: "Bandara Halim Perdanakusuma", city: "Jakarta Timur", coordinates: [106.891, -6.266], status: "Ditutup Sementara", impactedFlights: 245, impactedPassengers: 27900 },
  { iata: "PCB", name: "Bandara Pondok Cabe", city: "Tangerang Selatan", coordinates: [106.765, -6.337], status: "Ditutup Sementara", impactedFlights: 24, impactedPassengers: 1420 },
  { iata: "BTO", name: "Bandara Budiarto", city: "Tangerang", coordinates: [106.569, -6.292], status: "Ditutup Sementara", impactedFlights: 18, impactedPassengers: 640 },
  { iata: "BDO", name: "Bandara Husein Sastranegara", city: "Bandung", coordinates: [107.576, -6.9], status: "Ditutup Sementara", impactedFlights: 96, impactedPassengers: 10540 },
  { iata: "KJT", name: "Bandara Kertajati", city: "Majalengka", coordinates: [108.156, -6.656], status: "Ditutup Sementara", impactedFlights: 182, impactedPassengers: 20750 },
  { iata: "CJN", name: "Bandara Nusawiru", city: "Pangandaran", coordinates: [108.489, -7.72], status: "Pembatasan Sektor", impactedFlights: 43, impactedPassengers: 2847 },
];

export const LSTM_FORECAST_DATA: LstmPoint[] = [
  { hourLabel: "-24j", hourIndex: -24, observed: 18, predicted: null, lowerBound: null, upperBound: null },
  { hourLabel: "-20j", hourIndex: -20, observed: 22, predicted: null, lowerBound: null, upperBound: null },
  { hourLabel: "-16j", hourIndex: -16, observed: 31, predicted: null, lowerBound: null, upperBound: null },
  { hourLabel: "-12j", hourIndex: -12, observed: 46, predicted: null, lowerBound: null, upperBound: null },
  { hourLabel: "-8j", hourIndex: -8, observed: 63, predicted: null, lowerBound: null, upperBound: null },
  { hourLabel: "-4j", hourIndex: -4, observed: 89, predicted: null, lowerBound: null, upperBound: null },
  { hourLabel: "0j", hourIndex: 0, observed: 114, predicted: 112, lowerBound: 103, upperBound: 121 },
  { hourLabel: "+4j", hourIndex: 4, observed: null, predicted: 106, lowerBound: 95, upperBound: 118 },
  { hourLabel: "+8j", hourIndex: 8, observed: null, predicted: 92, lowerBound: 80, upperBound: 105 },
  { hourLabel: "+12j", hourIndex: 12, observed: null, predicted: 78, lowerBound: 66, upperBound: 91 },
  { hourLabel: "+16j", hourIndex: 16, observed: null, predicted: 64, lowerBound: 52, upperBound: 78 },
  { hourLabel: "+20j", hourIndex: 20, observed: null, predicted: 51, lowerBound: 40, upperBound: 64 },
  { hourLabel: "+24j", hourIndex: 24, observed: null, predicted: 43, lowerBound: 32, upperBound: 56 },
];

export const LSTM_METRICS = {
  modelName: "LSTM + Poisson Count Head (Window 48j)",
  mae: 1.42,
  poissonDeviance: 0.31,
  horizonHours: 24,
  peakObserved: 114,
  expectedNext24hTotal: 434,
};

export const USER_LOCATION_SCENARIOS: UserLocationScenario[] = [
  {
    id: "kalianda",
    name: "Kalianda, Lampung Selatan",
    regionLabel: "Pesisir Lampung Selatan",
    coordinates: [105.59, -5.73],
    safetyStatus: "danger",
    safetyBadge: "WASPADA ABU TEBAL & PASCA-GEMPA",
    headline: "Gunakan Masker N95 & Hindari Jalan Pesisir Barat",
    citizenSummary:
      "Lokasi Anda di Kalianda berjarak 44 km dari Anak Krakatau. Anda aman dari awan panas, namun terdampak abu vulkanik tebal dan guncangan VI MMI. Ikuti jalur hijau ke dataran tinggi Palas.",
    analystSummary:
      "Kalianda berada di zona VI MMI dengan laju deposisi abu estimasi 1.120 µg/m³ pada T+06j. Rute pesisir memiliki indeks kerawanan geologi 0.78 dibanding rute Dijkstra 0.14.",
    distanceFromVolcanoKm: 44,
    mmiExpected: "VI MMI",
    ashRiskLabel: "Abu Tebal + Guncangan Kuat",
    mitigationSteps: [
      {
        id: "m1",
        title: "Lindungi Pernapasan & Mata",
        detail: "Gunakan masker N95/medis rangkap serta kacamata pelindung; tutup rapat celah pintu dan jendela.",
        priority: "urgent",
      },
      {
        id: "m2",
        title: "Jauhi Struktur Retak & Pesisir",
        detail: "Waspadai gempa susulan M4–M5; jangan melintasi tebing pantai Rajabasa yang rawan longsor.",
        priority: "urgent",
      },
      {
        id: "m3",
        title: "Evakuasi Lewat Jalan Lintas Tengah",
        detail: "Gunakan rute hijau Dijkstra menuju dataran tinggi Palas yang bebas retakan pesisir.",
        priority: "recommended",
      },
    ],
    broadcastSentences: [
      "Breaking News SuaraBumi: Gunung Anak Krakatau berstatus Level Empat Awas setelah erupsi setinggi empat belas ribu lima ratus meter.",
      "Untuk warga di Kalianda, Lampung Selatan, Anda aman dari awan panas, namun terdampak guncangan enam M M I dan hujan abu tebal.",
      "Tutup ventilasi rumah, gunakan masker N sembilan lima, dan ikuti rute evakuasi hijau menuju Posko Aman Palas.",
    ],
    route: {
      originLabel: "Alun-Alun Kalianda",
      shelterLabel: "Posko Aman Dataran Tinggi Palas",
      originCoords: [105.59, -5.73],
      shelterCoords: [105.68, -5.61],
      dijkstra: {
        label: "Rute Aman Dijkstra (Jalan Lintas Tengah)",
        distanceKm: 14.8,
        durationMin: 21,
        riskScore: 0.14,
        coordinates: [
          [105.59, -5.73],
          [105.598, -5.706],
          [105.605, -5.688],
          [105.622, -5.672],
          [105.635, -5.658],
          [105.655, -5.641],
          [105.668, -5.625],
          [105.68, -5.61],
        ],
        notes: [
          "Menghindari segmen pesisir retak akibat gempa M6.1",
          "Bebas lereng curam rawan longsor & koridor abu terpekat",
          "Permukaan jalan beraspal lebar mendukung ambulans",
        ],
        turnByTurn: [
          {
            instruction: "Berangkat dari Alun-Alun Kalianda ke utara menuju Jl. Kesuma Bangsa",
            distanceText: "3,4 km",
            maneuver: "straight",
          },
          {
            instruction: "Belok kanan masuk ke Jl. Lintas Sumatera (koridor darat stabil)",
            distanceText: "6,2 km",
            maneuver: "right",
          },
          {
            instruction: "Belok kiri menuju jalur perbukitan Palas (elevasi +78 m)",
            distanceText: "5,2 km",
            maneuver: "left",
          },
          {
            instruction: "Tiba di Posko Aman Dataran Tinggi Palas",
            distanceText: "0 km",
            maneuver: "arrive",
          },
        ],
      },
      shortestPath: {
        label: "Jalur Terpendek Biasa (Pesisir Timur)",
        distanceKm: 12.1,
        durationMin: 18,
        riskScore: 0.78,
        coordinates: [
          [105.59, -5.73],
          [105.62, -5.738],
          [105.645, -5.735],
          [105.685, -5.69],
          [105.692, -5.65],
          [105.68, -5.61],
        ],
        hazardWarning:
          "Melewati koridor pesisir zona retakan gempa VI–VII MMI & kepadatan abu tinggi; risiko kemacetan dan longsor tinggi.",
      },
    },
  },
  {
    id: "anyer",
    name: "Anyar / Cinangka, Banten",
    regionLabel: "Pesisir Barat Banten",
    coordinates: [105.91, -6.08],
    safetyStatus: "danger",
    safetyBadge: "ZONA GUNCANGAN VII MMI & ABU",
    headline: "Menjauh ke Dataran Tinggi Mancak via Jalur Perbukitan",
    citizenSummary:
      "Guncangan kuat terasa di Anyar dan Cinangka (VI–VII MMI) disertai hujan abu dari arah barat. Hindari berkerumun di tepi pantai dan evakuasi ke posko Mancak.",
    analystSummary:
      "Anyar berada tepat di jalur angin 700–350 hPa arah timur-timur laut. Rute Dijkstra mengalihkan arus menjauhi jalur pantai Anyar–Carita yang retak.",
    distanceFromVolcanoKm: 54,
    mmiExpected: "VI–VII MMI",
    ashRiskLabel: "Abu Tebal + Waspada Pesisir",
    mitigationSteps: [
      {
        id: "a1",
        title: "Bergerak ke Dataran Tinggi Mancak",
        detail: "Segera naik ke elevasi >50 m jika merasakan gempa susulan berdurasi lama di pantai.",
        priority: "urgent",
      },
      {
        id: "a2",
        title: "Matikan Listrik & Gas Sebelum Keluar",
        detail: "Cegah kebakaran sekunder pascagempa dan lindungi tandon air dari debu vulkanik.",
        priority: "recommended",
      },
      {
        id: "a3",
        title: "Pantau Pengumuman Pelabuhan Merak",
        detail: "Penyeberangan laut dan jadwal transportasi mengalami penyesuaian jarak pandang.",
        priority: "info",
      },
    ],
    broadcastSentences: [
      "Laporan khusus SuaraBumi untuk wilayah Anyar, Cinangka, dan Carita di Banten.",
      "Gempa enam koma satu magnitudo memicu guncangan hingga tujuh M M I serta hujan abu pekat dari Gunung Anak Krakatau.",
      "Warga pesisir diimbau menuju Posko Aman Mancak melalui jalur perbukitan hijau karena bebas risiko retakan pantai.",
    ],
    route: {
      originLabel: "Simpang Anyar",
      shelterLabel: "Posko Bukit Mancak",
      originCoords: [105.91, -6.08],
      shelterCoords: [106.03, -6.12],
      dijkstra: {
        label: "Rute Aman Dijkstra (Koridor Perbukitan Timur)",
        distanceKm: 13.4,
        durationMin: 19,
        riskScore: 0.16,
        coordinates: [
          [105.91, -6.08],
          [105.935, -6.081],
          [105.955, -6.086],
          [105.985, -6.098],
          [106.01, -6.11],
          [106.03, -6.12],
        ],
        notes: [
          "Langsung menjauh dari garis pantai & elevasi naik bertahap",
          "Terverifikasi bebas jembatan rusak berdasarkan bobot OSM + geologi",
        ],
        turnByTurn: [
          {
            instruction: "Dari Simpang Anyar ambil Jl. Raya Mancak ke arah timur",
            distanceText: "4,5 km",
            maneuver: "straight",
          },
          {
            instruction: "Lurus ikuti tanjakan perbukitan menjauhi pesisir Anyar",
            distanceText: "5,6 km",
            maneuver: "left",
          },
          {
            instruction: "Tiba di Posko Aman Bukit Mancak",
            distanceText: "3,3 km",
            maneuver: "arrive",
          },
        ],
      },
      shortestPath: {
        label: "Jalur Terpendek Biasa (Jalan Raya Pantai)",
        distanceKm: 11.2,
        durationMin: 17,
        riskScore: 0.81,
        coordinates: [
          [105.91, -6.08],
          [105.89, -6.12],
          [105.88, -6.145],
          [105.95, -6.16],
          [106.03, -6.12],
        ],
        hazardWarning:
          "Menyusuri jalan pesisir sempit yang rawan banjir rob, kepanikan kendaraan, dan pohon tumbang.",
      },
    },
  },
  {
    id: "bandung",
    name: "Bandung Raya, Jawa Barat",
    regionLabel: "Zona Paparan Abu Jarak Jauh",
    coordinates: [107.619, -6.917],
    safetyStatus: "caution",
    safetyBadge: "PAPARAN ABU HALUS & PENUTUPAN BANDARA",
    headline: "Aman dari Gempa, Waspadai Abu Halus & Jadwal Penerbangan",
    citizenSummary:
      "Bandung Raya berjarak ±255 km dari Anak Krakatau dan aman dari guncangan merusak. Namun angin membawa partikel abu halus hingga ke Bandung dan menutup 8 bandara termasuk Husein Sastranegara dan Kertajati.",
    analystSummary:
      "Estimasi kedatangan plume abu pada T+10–12 jam pada ketinggian 8–14.5 km (angin ESE 44–62 km/j). Berdampak pada 2.300 penerbangan & 270.337 penumpang nasional.",
    distanceFromVolcanoKm: 255,
    mmiExpected: "II–III MMI",
    ashRiskLabel: "Abu Halus (T+12 Jam) + Gangguan Udara",
    mitigationSteps: [
      {
        id: "b1",
        title: "Cek Status Penerbangan Sebelum ke Bandara",
        detail: "Bandara Husein Sastranegara (BDO), Kertajati (KJT), dan 6 bandara lain ditutup sementara.",
        priority: "urgent",
      },
      {
        id: "b2",
        title: "Kenakan Masker untuk Kelompok Rentan",
        detail: "Lansia, anak-anak, dan penderita asma diimbau mengurangi aktivitas luar saat abu halus turun.",
        priority: "recommended",
      },
      {
        id: "b3",
        title: "Bersihkan Abu Secara Kering",
        detail: "Sapu kering debu di atap atau halaman terlebih dahulu agar saluran air tidak tersumbat lumpur abu.",
        priority: "info",
      },
    ],
    broadcastSentences: [
      "Pembaruan SuaraBumi untuk wilayah Bandung Raya dan Jawa Barat.",
      "Meski berjarak dua ratus lima puluh lima kilometer dari Anak Krakatau, angin lapisan atas membawa sebaran abu hingga Bandung Raya dan menutup delapan bandara.",
      "Warga Bandung diimbau memakai masker saat abu turun dan memeriksa ulang jadwal penerbangan.",
    ],
    route: {
      originLabel: "Pusat Kota Bandung",
      shelterLabel: "Posko Layanan Udara Bersih Dago",
      originCoords: [107.619, -6.917],
      shelterCoords: [107.638, -6.885],
      dijkstra: {
        label: "Rute Aman Dijkstra (Koridor Dago Atas)",
        distanceKm: 5.4,
        durationMin: 12,
        riskScore: 0.08,
        coordinates: [
          [107.619, -6.917],
          [107.624, -6.902],
          [107.631, -6.893],
          [107.638, -6.885],
        ],
        notes: [
          "Minim kemacetan kawasan bandara/stasiun",
          "Akses cepat menuju fasilitas kesehatan & posko udara bersih",
        ],
        turnByTurn: [
          {
            instruction: "Bergerak ke utara melalui Jl. Ir. H. Juanda (Dago)",
            distanceText: "2,6 km",
            maneuver: "straight",
          },
          {
            instruction: "Ambil lajur kanan menuju koridor Dago Atas",
            distanceText: "2,8 km",
            maneuver: "right",
          },
          {
            instruction: "Tiba di Posko Layanan Udara Bersih Dago",
            distanceText: "0 km",
            maneuver: "arrive",
          },
        ],
      },
      shortestPath: {
        label: "Jalur Terpendek Biasa (Koridor Pasteur)",
        distanceKm: 4.9,
        durationMin: 16,
        riskScore: 0.34,
        coordinates: [
          [107.619, -6.917],
          [107.602, -6.898],
          [107.622, -6.889],
          [107.638, -6.885],
        ],
        hazardWarning:
          "Terdampak kepadatan penumpukan penumpang akibat penutupan akses Bandara Husein Sastranegara.",
      },
    },
  },
];

/**
 * Zona wilayah administratif daratan untuk pewarnaan ala inaRISK BNPB
 * (Merah = Risiko Tinggi, Oranye = Sedang, Kuning = Waspada, Hijau = Aman).
 */
export const INARISK_REGION_ZONES: InaRiskRegionZone[] = [
  {
    id: "zone-lamsel",
    name: "Kab. Lampung Selatan (Kalianda–Rajabasa)",
    province: "Lampung",
    population: 256400,
    coordinates: [105.62, -5.73],
    polygon: [
      [105.45, -5.82],
      [105.51, -5.56],
      [105.78, -5.55],
      [105.84, -5.84],
      [105.69, -5.89],
      [105.45, -5.82],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "tinggi",
        label: "Abu Tebal & Gelombang Pesisir",
        detail: "Hujan abu pekat 1.120–1.850 µg/m³ serta retakan jalan pesisir.",
      },
      "eq-selat-sunda-2026": {
        risk: "tinggi",
        label: "Guncangan VI–VII MMI",
        detail: "Guncangan kuat merusak ringan-sedang di pesisir Kalianda–Rajabasa.",
      },
      "eq-vulkanik-krakatau": {
        risk: "sedang",
        label: "Getaran III–IV MMI",
        detail: "Getaran gempa vulkanik terasa di pesisir selatan.",
      },
    },
  },
  {
    id: "zone-pesawaran-balam",
    name: "Kota Bandar Lampung & Pesawaran",
    province: "Lampung",
    population: 1210000,
    coordinates: [105.24, -5.48],
    polygon: [
      [105.03, -5.75],
      [105.05, -5.36],
      [105.44, -5.34],
      [105.48, -5.56],
      [105.22, -5.76],
      [105.03, -5.75],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "sedang",
        label: "Abu Sedang (TKG Terdampak)",
        detail: "Penutupan sementara Bandara Radin Inten II & abu di Pesawaran.",
      },
      "eq-selat-sunda-2026": {
        risk: "sedang",
        label: "Guncangan IV–V MMI",
        detail: "Guncangan terasa kuat oleh seluruh warga di dalam ruangan.",
      },
      "eq-vulkanik-krakatau": {
        risk: "aman",
        label: "Aman / Tidak Terdampak",
        detail: "Hanya getaran instrumen ringan tanpa risiko kerusakan.",
      },
    },
  },
  {
    id: "zone-lamteng",
    name: "Kab. Lampung Timur & Metro",
    province: "Lampung",
    population: 785000,
    coordinates: [105.55, -5.18],
    polygon: [
      [105.25, -5.34],
      [105.32, -4.94],
      [105.84, -4.95],
      [105.82, -5.42],
      [105.46, -5.35],
      [105.25, -5.34],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "aman",
        label: "Aman (Di Luar Jalur Abu Utama)",
        detail: "Angin lapisan atas mengarah ke timur-tenggara menuju Jawa Barat.",
      },
      "eq-selat-sunda-2026": {
        risk: "waspada",
        label: "Getaran III MMI",
        detail: "Terasa ringan di dalam gedung; struktur aman.",
      },
    },
  },
  {
    id: "zone-anyer-serang",
    name: "Kab. Serang Barat (Anyer–Cinangka)",
    province: "Banten",
    population: 169700,
    coordinates: [105.94, -6.1],
    polygon: [
      [105.84, -6.22],
      [105.88, -6.01],
      [106.1, -6.0],
      [106.12, -6.23],
      [105.84, -6.22],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "tinggi",
        label: "Abu Pekat & Koridor Angin Utama",
        detail: "Berada tepat di jalur angin timur dari Anak Krakatau (onset T+01j).",
      },
      "eq-selat-sunda-2026": {
        risk: "tinggi",
        label: "Guncangan VI–VII MMI",
        detail: "Pesisir Anyer–Cinangka terdampak guncangan kuat & longsor tebing.",
      },
      "eq-vulkanik-krakatau": {
        risk: "sedang",
        label: "Getaran IV MMI",
        detail: "Getaran terasa merata di pesisir barat Banten.",
      },
    },
  },
  {
    id: "zone-cilegon-serang",
    name: "Kota Cilegon & Kota Serang",
    province: "Banten",
    population: 1120000,
    coordinates: [106.12, -6.04],
    polygon: [
      [105.98, -6.02],
      [106.02, -5.89],
      [106.32, -5.92],
      [106.3, -6.18],
      [106.09, -6.16],
      [105.98, -6.02],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "sedang",
        label: "Abu Sedang–Tebal",
        detail: "Penurunan jarak pandang di Pelabuhan Merak & Tol Tangerang–Merak.",
      },
      "eq-selat-sunda-2026": {
        risk: "sedang",
        label: "Guncangan V MMI",
        detail: "Guncangan terasa kuat namun bangunan standar aman.",
      },
    },
  },
  {
    id: "zone-pandeglang",
    name: "Kab. Pandeglang (Carita–Labuan–Sumur)",
    province: "Banten",
    population: 342000,
    coordinates: [105.84, -6.42],
    polygon: [
      [105.56, -6.69],
      [105.81, -6.22],
      [106.1, -6.24],
      [106.05, -6.65],
      [105.56, -6.69],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "tinggi",
        label: "Abu Tebal & Sektor Pesisir",
        detail: "Carita, Labuan, dan Sumur terdampak hujan abu pada T+00–02j.",
      },
      "eq-selat-sunda-2026": {
        risk: "tinggi",
        label: "Guncangan VI–VII MMI",
        detail: "Dekat episentrum Selat Sunda; waspadai potensi tebing pesisir.",
      },
    },
  },
  {
    id: "zone-lebak",
    name: "Kab. Lebak (Rangkasbitung)",
    province: "Banten",
    population: 520000,
    coordinates: [106.26, -6.5],
    polygon: [
      [106.08, -6.68],
      [106.12, -6.22],
      [106.47, -6.24],
      [106.45, -6.72],
      [106.08, -6.68],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "sedang",
        label: "Abu Sedang",
        detail: "Dilintasi inti sebaran abu menuju Jabodetabek (T+04j).",
      },
      "eq-selat-sunda-2026": {
        risk: "waspada",
        label: "Guncangan IV MMI",
        detail: "Getaran sedang terasa di Rangkasbitung.",
      },
      "eq-sukabumi-2026": {
        risk: "aman",
        label: "Aman / Tidak Terdampak",
        detail: "Di luar zona guncangan utama Sukabumi.",
      },
    },
  },
  {
    id: "zone-tangerang",
    name: "Kab. & Kota Tangerang (CGK–BTO)",
    province: "Banten",
    population: 3450000,
    coordinates: [106.58, -6.18],
    polygon: [
      [106.34, -6.34],
      [106.36, -6.02],
      [106.72, -6.04],
      [106.74, -6.35],
      [106.34, -6.34],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "sedang",
        label: "Abu Halus–Sedang (CGK Tutup)",
        detail: "Bandara Soekarno-Hatta (CGK), BTO, dan PCB terdampak abu T+06j.",
      },
      "eq-selat-sunda-2026": {
        risk: "waspada",
        label: "Getaran III–IV MMI",
        detail: "Terasa di gedung bertingkat; aman secara struktural.",
      },
    },
  },
  {
    id: "zone-jakarta",
    name: "DKI Jakarta & Kota Depok",
    province: "DKI Jakarta & Jabar",
    population: 10800000,
    coordinates: [106.84, -6.26],
    polygon: [
      [106.73, -6.43],
      [106.73, -6.1],
      [106.98, -6.12],
      [106.97, -6.42],
      [106.73, -6.43],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "waspada",
        label: "Abu Halus (HLP Terdampak)",
        detail: "Bandara Halim (HLP) ditutup sementara akibat partikel abu atmosfer.",
      },
      "eq-selat-sunda-2026": {
        risk: "waspada",
        label: "Getaran III MMI",
        detail: "Terasa ringan di apartemen & perkantoran; tidak ada evakuasi.",
      },
      "eq-sukabumi-2026": {
        risk: "aman",
        label: "Aman / Tidak Terasa",
        detail: "Getaran melemah sebelum mencapai wilayah DKI Jakarta.",
      },
    },
  },
  {
    id: "zone-sukabumi-cianjur",
    name: "Kab. Sukabumi & Cianjur Selatan",
    province: "Jawa Barat",
    population: 1620000,
    coordinates: [106.85, -7.08],
    polygon: [
      [106.48, -7.36],
      [106.56, -6.78],
      [107.22, -6.78],
      [107.2, -7.35],
      [106.48, -7.36],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "aman",
        label: "Aman (Abu Sangat Tipis)",
        detail: "Sumbu utama angin melintas lebih ke utara arah Bogor–Bandung.",
      },
      "eq-sukabumi-2026": {
        risk: "tinggi",
        label: "Guncangan IV–V MMI",
        detail: "Wilayah terdekat episentrum gempa tektonik selatan Sukabumi M4.9.",
      },
    },
  },
  {
    id: "zone-bandung",
    name: "Bandung Raya & Cimahi",
    province: "Jawa Barat",
    population: 3850000,
    coordinates: [107.61, -6.91],
    polygon: [
      [107.35, -7.08],
      [107.39, -6.73],
      [107.88, -6.73],
      [107.86, -7.08],
      [107.35, -7.08],
    ],
    impacts: {
      "anak-krakatau": {
        risk: "sedang",
        label: "Abu Halus (T+12j) & BDO Tutup",
        detail: "Abu kiriman tiba T+12j; Bandara Husein (BDO) & Kertajati tutup.",
      },
      "tangkuban-parahu": {
        risk: "aman",
        label: "Aman (Gunung Level I Normal)",
        detail: "Aktivitas lokal Tangkuban Parahu stabil di ambang normal.",
      },
      "eq-sukabumi-2026": {
        risk: "waspada",
        label: "Getaran III MMI",
        detail: "Terasa ringan di Bandung Selatan; kondisi bangunan aman.",
      },
    },
  },
  {
    id: "zone-sleman",
    name: "Kab. Sleman (Lereng Merapi)",
    province: "DI Yogyakarta",
    population: 1125000,
    coordinates: [110.39, -7.66],
    polygon: [
      [110.24, -7.76],
      [110.28, -7.54],
      [110.52, -7.54],
      [110.5, -7.78],
      [110.24, -7.76],
    ],
    impacts: {
      merapi: {
        risk: "tinggi",
        label: "Bahaya Guguran Lava 7 km",
        detail: "Sektor Kaliurang–Kali Bebeng wajib steril dalam radius 7 km.",
      },
      "eq-vulkanik-merapi": {
        risk: "sedang",
        label: "Getaran Lokal IV MMI",
        detail: "Gempa vulkanik kubah lava terasa di lereng utara Sleman.",
      },
    },
  },
  {
    id: "zone-klaten-boyolali",
    name: "Kab. Klaten & Boyolali",
    province: "Jawa Tengah",
    population: 1450000,
    coordinates: [110.6, -7.66],
    polygon: [
      [110.5, -7.8],
      [110.5, -7.45],
      [110.78, -7.46],
      [110.76, -7.78],
      [110.5, -7.8],
    ],
    impacts: {
      merapi: {
        risk: "sedang",
        label: "Arah Abu Tenggara & Lahar",
        detail: "Berpotensi menerima hujan abu ringan & aliran lahar Kali Woro.",
      },
      "eq-vulkanik-merapi": {
        risk: "waspada",
        label: "Getaran II–III MMI",
        detail: "Getaran dangkal terasa tipis di lereng timur Merapi.",
      },
    },
  },
  {
    id: "zone-yogyakarta-bantul",
    name: "Kota Yogyakarta & Kab. Bantul",
    province: "DI Yogyakarta",
    population: 1380000,
    coordinates: [110.36, -7.85],
    polygon: [
      [110.22, -7.99],
      [110.25, -7.77],
      [110.49, -7.78],
      [110.48, -7.99],
      [110.22, -7.99],
    ],
    impacts: {
      merapi: {
        risk: "aman",
        label: "Aman (Di Luar Radius 7 km)",
        detail: "Aktivitas kota normal; siapkan masker bila arah angin berbalik.",
      },
      "eq-vulkanik-merapi": {
        risk: "aman",
        label: "Aman / Tidak Terasa",
        detail: "Energi gempa vulkanik terlokalisir di puncak.",
      },
    },
  },
  {
    id: "zone-lumajang",
    name: "Kab. Lumajang (Besuk Kobokan)",
    province: "Jawa Timur",
    population: 1120000,
    coordinates: [113.06, -8.14],
    polygon: [
      [112.88, -8.32],
      [112.92, -7.98],
      [113.28, -8.0],
      [113.24, -8.32],
      [112.88, -8.32],
    ],
    impacts: {
      semeru: {
        risk: "tinggi",
        label: "Koridor Besuk Kobokan 13 km",
        detail: "Aliran awan panas & lahar hujan mengarah ke sektor tenggara.",
      },
    },
  },
  {
    id: "zone-tanah-datar",
    name: "Kab. Agam & Tanah Datar",
    province: "Sumatera Barat",
    population: 870000,
    coordinates: [100.48, -0.4],
    polygon: [
      [100.28, -0.58],
      [100.3, -0.22],
      [100.68, -0.24],
      [100.66, -0.58],
      [100.28, -0.58],
    ],
    impacts: {
      marapi: {
        risk: "sedang",
        label: "Radius 4,5 km & Abu Ringan",
        detail: "Embusan abu ringan ke lembah timur sekitar Batusangkar.",
      },
    },
  },
  {
    id: "zone-flores-timur",
    name: "Kab. Flores Timur",
    province: "Nusa Tenggara Timur",
    population: 280000,
    coordinates: [122.8, -8.48],
    polygon: [
      [122.62, -8.64],
      [122.64, -8.32],
      [123.02, -8.34],
      [122.98, -8.64],
      [122.62, -8.64],
    ],
    impacts: {
      lewotobi: {
        risk: "tinggi",
        label: "Radius Siaga 6 km & Abu Barat",
        detail: "Erupsi abu 2.100 m mengarah ke barat-barat daya.",
      },
    },
  },
];

/**
 * Umpan Info Terkini terbagi tegas: Sedang Terjadi vs Akan Terjadi (Peringatan Dini 24j).
 */
export const DISASTER_FEED_ITEMS: DisasterFeedItem[] = [
  {
    id: "feed-krakatau-now",
    timing: "ongoing",
    category: "eruption",
    severity: "tinggi",
    title: "Erupsi Eksplosif Gunung Anak Krakatau (Lv IV Awas)",
    timeWindow: "Sedang Berlangsung • 14:15 WIB",
    region: "Selat Sunda, Lampung Selatan & Banten",
    summary:
      "Kolom abu 14.500 m tertiup angin ke timur-tenggara. 15 kecamatan & 8 bandara terdampak dengan sekitar 2.300 penerbangan terganggu.",
    targetSimulation: { kind: "eruption", volcanoId: "anak-krakatau" },
  },
  {
    id: "feed-sunda-quake-now",
    timing: "ongoing",
    category: "earthquake",
    severity: "tinggi",
    title: "Gempa Tektonik M6.1 Selat Sunda (VI–VII MMI)",
    timeWindow: "Baru Terjadi • 13:42 WIB",
    region: "Pesisir Kalianda, Anyar & Pandeglang",
    summary:
      "Gempa dangkal 14 km tidak berpotensi tsunami, namun memicu retakan jalan pantai & membutuhkan rute evakuasi Risk-Aware.",
    targetSimulation: { kind: "earthquake", quakeId: "eq-selat-sunda-2026" },
  },
  {
    id: "feed-merapi-now",
    timing: "ongoing",
    category: "eruption",
    severity: "sedang",
    title: "Guguran Lava Gunung Merapi (Lv III Siaga)",
    timeWindow: "Terpantau Aktif • 14:00 WIB",
    region: "Sleman, Klaten & Magelang",
    summary:
      "Guguran lava pijar ke arah Kali Bebeng sejauh 1.800 m disertai kegempaan vulkanik lokal.",
    targetSimulation: { kind: "eruption", volcanoId: "merapi" },
  },
  {
    id: "feed-bandung-ash-next",
    timing: "upcoming",
    category: "eruption",
    severity: "sedang",
    title: "Prediksi Abu Krakatau Tiba di Bandung Raya (T+12 Jam)",
    timeWindow: "Akan Terjadi • +6 s.d +12 Jam",
    region: "Jabodetabek, Purwakarta & Bandung Raya",
    summary:
      "Model Open-Meteo memprakirakan sebaran abu halus memasuki Bandung Raya dan menutup sektor udara Bandara Husein (BDO) & Kertajati (KJT).",
    targetSimulation: { kind: "eruption", volcanoId: "anak-krakatau" },
  },
  {
    id: "feed-lstm-krakatau-next",
    timing: "upcoming",
    category: "earthquake",
    severity: "tinggi",
    title: "Prakiraan LSTM: 434 Kejadian Gempa Vulkanik Krakatau (24j)",
    timeWindow: "Prediksi 24 Jam ke Depan",
    region: "Kompleks Kawah Anak Krakatau",
    summary:
      "Model time-series LSTM memproyeksikan aktivitas swarm gempa vulkanik tetap tinggi dalam 24 jam ke depan sehingga potensi letusan susulan masih terbuka.",
    targetSimulation: { kind: "earthquake", quakeId: "eq-vulkanik-krakatau" },
  },
  {
    id: "feed-merapi-next",
    timing: "upcoming",
    category: "eruption",
    severity: "waspada",
    title: "Potensi Kenaikan Tekanan Kubah Lava Merapi (215 Kejadian/24j)",
    timeWindow: "Prediksi 24 Jam ke Depan",
    region: "Lereng Selatan–Tenggara DIY & Jateng",
    summary:
      "Kombinasi 215 gempa guguran/vulkanik berpotensi memicu awan panas lokal dan hujan abu tipis arah Klaten–Boyolali.",
    targetSimulation: { kind: "eruption", volcanoId: "merapi" },
  },
];
