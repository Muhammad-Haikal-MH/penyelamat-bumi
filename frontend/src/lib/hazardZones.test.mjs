import assert from "node:assert/strict";
import { test } from "node:test";
import { quakeZonesFromContours, volcanoZonesFromRecommendation } from "./hazardZones.ts";

const SEMERU = "1. Tidak melakukan aktivitas apapun di sektor tenggara di sepanjang Besuk Kobokan, sejauh 13 km dari puncak (pusat erupsi). 2. Tidak beraktivitas dalam radius 5 Km dari kawah/puncak Gunung Api Semeru karena rawan.";
const IBU = "1. Masyarakat tidak beraktivitas di dalam radius 2 km dan perluasan sektoral berjarak 3.5 km ke arah bukaan kawah di bagian utara dari kawah aktif G. Ibu.";

test("radius becomes a red circle and farther sectors become yellow wedges", () => {
  const zones = volcanoZonesFromRecommendation(SEMERU, 112.92, -8.108);
  assert.ok(zones);
  const kinds = zones.collection.features.map((f) => f.properties.zone);
  assert.deepEqual(kinds, ["red", "yellow"]);
  assert.match(zones.summary.join(" "), /radius 5 km/);
  assert.match(zones.summary.join(" "), /tenggara hingga 13 km/);
});

test("sector direction is read from its own sentence", () => {
  const zones = volcanoZonesFromRecommendation(IBU, 127.63, 1.49);
  assert.ok(zones);
  assert.match(zones.summary.join(" "), /utara hingga 3.5 km/);
});

test("no numbers in the text means no zone is invented", () => {
  assert.equal(volcanoZonesFromRecommendation("Masyarakat dihimbau tenang.", 100, 0), null);
});

test("only closed MMI contours of 5 or more are filled, red above 7", () => {
  const ring = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
  const zones = quakeZonesFromContours([
    { properties: { value: 4 }, geometry: { type: "MultiLineString", coordinates: [ring] } },
    { properties: { value: 6 }, geometry: { type: "MultiLineString", coordinates: [ring, [[0, 0], [1, 1], [2, 2], [3, 3]]] } },
    { properties: { value: 7.5 }, geometry: { type: "MultiLineString", coordinates: [ring] } },
  ]);
  assert.deepEqual(zones.features.map((f) => f.properties.zone), ["yellow", "red"]);
});
