import assert from "node:assert/strict";
import test from "node:test";
import {
  buildVolcanoScene,
  moodForQuake,
  moodForVolcano,
  parsePlume,
  parseSeismic,
  parseWeather,
  parseWindToward,
  sentenceCuesGraphic,
} from "./presenterScene.ts";

test("parsePlume reads a height range and ignores elevations above sea level", () => {
  const visual = "Teramati asap kawah utama berwarna putih dengan intensitas tipis hingga sedang tinggi sekitar 50-200 meter dari puncak.";
  assert.deepEqual(parsePlume(visual).plume, { minM: 50, maxM: 200 });
  assert.equal(parsePlume("Asap kawah teramati setinggi 1.200 meter di atas permukaan laut.").plume, null);
  assert.deepEqual(parsePlume("Teramati kolom abu setinggi 1,5 km.").plume, { minM: 1500, maxM: 1500 });
});

test("parsePlume reports when the crater smoke was not observed", () => {
  const result = parsePlume("Gunung api terlihat jelas. Asap kawah tidak teramati.");
  assert.equal(result.plume, null);
  assert.equal(result.notSeen, true);
});

test("parseWeather prefers rain over fog over cloud over clear", () => {
  assert.equal(parseWeather("Cuaca cerah hingga hujan ringan", ""), "rain");
  assert.equal(parseWeather("Cuaca berawan", "tertutup Kabut 0-II"), "fog");
  assert.equal(parseWeather("Cuaca cerah", ""), "clear");
  assert.equal(parseWeather("", ""), null);
});

test("parseWindToward returns the first direction the wind blows toward", () => {
  const wind = parseWindToward("Cuaca cerah, angin lemah hingga sedang ke arah tenggara, barat dan barat laut.");
  assert.deepEqual(wind, { label: "tenggara", bearing: 135 });
  assert.equal(parseWindToward("Cuaca cerah."), null);
});

test("parseSeismic sums volcanic events and skips tectonic ones", () => {
  const seismic = parseSeismic([
    "1 kali gempa Hybrid/Fase Banyak dengan amplitudo 3.9 mm, S-P 1.7 detik dan lama gempa 21.0 detik. ",
    "2 kali gempa Tektonik Jauh dengan amplitudo 7.8 mm.",
    "23 kali gempa Hembusan dengan amplitudo 3.9-19.5 mm.",
    "38 kali gempa Guguran dengan amplitudo 3.9-19.5 mm.",
  ]);
  assert.equal(seismic.total, 62);
  assert.equal(seismic.kinds[0].label, "Guguran");
  assert.equal(parseSeismic(["- Kegempaan nihil"]).total, 0);
  assert.equal(parseSeismic(undefined), null);
});

test("mood follows official level and magnitude", () => {
  assert.equal(moodForVolcano(1, false), "calm");
  assert.equal(moodForVolcano(2, false), "attentive");
  assert.equal(moodForVolcano(2, true), "serious");
  assert.equal(moodForVolcano(3, true), "concerned");
  assert.equal(moodForVolcano(4, false), "concerned");
  assert.equal(moodForQuake(5.6, false), "serious");
  assert.equal(moodForQuake(3.2, false), "calm");
  assert.equal(moodForQuake(3.2, true), "concerned");
});

test("buildVolcanoScene uses the official level and never invents plume data", () => {
  const scene = buildVolcanoScene(
    { ga_code: "KRA", ga_nama_gapi: "Anak Krakatau", ga_prov_gapi: "Lampung", ga_status: 2, ga_lat_gapi: -6.1, ga_lon_gapi: 105.4 },
    null
  );
  assert.equal(scene.level, 2);
  assert.equal(scene.levelLabel, "WASPADA");
  assert.equal(scene.plume, null);
  assert.equal(scene.weather, null);
  assert.equal(scene.seismic, null);
});

test("sentenceCuesGraphic spots numbers and map words", () => {
  assert.equal(sentenceCuesGraphic("Status aktivitas berada pada Level 2 Waspada."), true);
  assert.equal(sentenceCuesGraphic("Terima kasih telah menyimak."), false);
});
