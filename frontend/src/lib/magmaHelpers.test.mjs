import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOfficialLocationBroadcast,
  buildOfficialQuakeBroadcast,
  buildOfficialVolcanoBroadcast,
  deriveVolcanoSimCapability,
  extractReportDateAndWibPeriod,
  stripHtmlToText,
} from "./magmaHelpers.ts";

test("stripHtmlToText decodes entities, strips tags, and removes script blocks", () => {
  const raw =
    '<p style="text-align: justify;">&emsp;Gempa &ndash; 20&deg;C &amp; tsunami<script>alert(1)</script></p><p>Tetap tenang.</p>';
  const cleaned = stripHtmlToText(raw);
  assert.equal(cleaned.includes("<"), false);
  assert.equal(cleaned.includes("alert(1)"), false);
  assert.match(cleaned, /Gempa – 20°C & tsunami/);
  assert.match(cleaned, /Tetap tenang\./);
});

test("deriveVolcanoSimCapability distinguishes eruption, volcanic quake, and normal states", () => {
  const erupting = deriveVolcanoSimCapability(
    {
      ga_code: "SMR",
      ga_nama_gapi: "Semeru",
      ga_prov_gapi: "Jawa Timur",
      ga_lat_gapi: -8.108,
      ga_lon_gapi: 112.92,
      ga_status: 3,
      has_vona: true,
    },
    {
      gunung_api: { code: "SMR", nama: "Semeru", status: 3 },
      laporan_terakhir: {
        gempa: {
          deskripsi: ["22 kali gempa Letusan/Erupsi dengan amplitudo 11-25 mm."],
        },
      },
    }
  );
  assert.equal(erupting.capability, "eruption");

  const quakeOnly = deriveVolcanoSimCapability(
    {
      ga_code: "LOK",
      ga_nama_gapi: "Lokon",
      ga_prov_gapi: "Sulawesi Utara",
      ga_lat_gapi: 1.358,
      ga_lon_gapi: 124.792,
      ga_status: 2,
      has_vona: false,
    },
    {
      gunung_api: { code: "LOK", nama: "Lokon", status: 2 },
      laporan_terakhir: {
        gempa: {
          deskripsi: ["14 kali gempa Vulkanik Dangkal dengan amplitudo 6-8 mm."],
        },
      },
    }
  );
  assert.equal(quakeOnly.capability, "quake");

  const normalQuiet = deriveVolcanoSimCapability(
    {
      ga_code: "CRM",
      ga_nama_gapi: "Ciremai",
      ga_prov_gapi: "Jawa Barat",
      ga_lat_gapi: 108.4,
      ga_lon_gapi: -6.89,
      ga_status: 1,
      has_vona: false,
    },
    {
      gunung_api: { code: "CRM", nama: "Ciremai", status: 1 },
      laporan_terakhir: {
        gempa: { deskripsi: ["2 kali gempa Tektonik Jauh."] },
      },
    }
  );
  assert.equal(normalQuiet.capability, "none");
});

test("official broadcast builders produce dynamic MAGMA sentences without mock dates", () => {
  const volcanoLines = buildOfficialVolcanoBroadcast(
    {
      ga_code: "LEW",
      ga_nama_gapi: "Ili Lewotolok",
      ga_prov_gapi: "Nusa Tenggara Timur",
      ga_lat_gapi: -8.272,
      ga_lon_gapi: 123.505,
      ga_status: 2,
    },
    {
      gunung_api: { code: "LEW", nama: "Ili Lewotolok", status: 2 },
      laporan_terakhir: {
        tanggal: "2026-12-04",
        visual: { deskripsi: "Teramati asap kawah putih 50 meter." },
        rekomendasi: "Tidak memasuki radius 2 km dari pusat aktivitas.",
      },
    }
  );
  assert.match(volcanoLines.join(" "), /Ili Lewotolok/);
  assert.match(volcanoLines.join(" "), /Level 2 Waspada/i);
  assert.equal(volcanoLines.join(" ").includes("18 Sep 2026"), false);

  const quakeLines = buildOfficialQuakeBroadcast({
    id: "q-1",
    judul: "Gempa Tanimbar",
    magnitude: 5.5,
    kedalaman: 130,
    kota_terdekat: "169 km BaratLaut TANIMBAR",
    berpotensi_tsunami: false,
    rekomendasi: "<p>Tetap tenang dan ikuti arahan BPBD.</p>",
  });
  assert.match(quakeLines.join(" "), /5\.5/);
  assert.match(quakeLines.join(" "), /tidak berpotensi tsunami/i);

  const locLines = buildOfficialLocationBroadcast("Magelang", {
    provinsi: "JAWA TENGAH",
    kab_kota: "MAGELANG",
    volcano: { namobj: "MERAPI", remark: "sering terlanda awan panas", indga: 3 },
    ground_movement: { unsur: "Tinggi", keterangan: "Zona kerentanan tinggi." },
    earthquake: { kelas: "KRB Gempa Rendah", namobj: "Intensitas V-VI MMI." },
    tsunami: null,
  });
  assert.match(locLines.join(" "), /MAGELANG/);
  assert.match(locLines.join(" "), /MERAPI/);
});

test("extractReportDateAndWibPeriod groups timestamps into WIB date key, Indonesian label, and 6-hour period", () => {
  const early = extractReportDateAndWibPeriod("2026-12-12T05:05:16+07:00");
  assert.equal(early.dateKey, "2026-12-12");
  assert.equal(early.periodKey, "00:00-06:00");
  assert.equal(early.periodLabel, "00:00–06:00 WIB");
  assert.match(early.dateLabel, /12 Desember 2026/);

  // 2026-12-12T12:00:00Z -> 19:00 WIB -> 18:00-24:00
  const evening = extractReportDateAndWibPeriod("2026-12-12T12:00:00Z");
  assert.equal(evening.dateKey, "2026-12-12");
  assert.equal(evening.periodKey, "18:00-24:00");
  assert.equal(evening.periodLabel, "18:00–24:00 WIB");

  // Date-only string defaults to 00:00-06:00
  const dateOnly = extractReportDateAndWibPeriod("2026-12-11");
  assert.equal(dateOnly.dateKey, "2026-12-11");
  assert.equal(dateOnly.periodKey, "00:00-06:00");
  assert.match(dateOnly.dateLabel, /11 Desember 2026/);

  // Invalid / missing
  const missing = extractReportDateAndWibPeriod(undefined);
  assert.equal(missing.dateKey, "unknown");
  assert.equal(missing.periodKey, "unknown");
});
