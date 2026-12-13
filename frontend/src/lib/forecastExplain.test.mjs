import assert from "node:assert/strict";
import test from "node:test";
import { dailyHabitNote, dayLabel, explainSeismicForecast, friendlyForecastError, percentText, probabilityWord, seismicTrend } from "./forecastExplain.ts";

test("estimates never print as 0% or 100%", () => {
  assert.equal(percentText(0.9993), "lebih dari 99%");
  assert.equal(percentText(0.001), "kurang dari 1%");
  assert.equal(percentText(0.554), "55%");
});

const base = { expected: 114, low: 80, high: 160, mean7: 100, lastDay: 98, forecastDay: "2026-12-13", mae: 5, persistenceMae: 5.6, coverage: 0.91 };
const today = new Date(2026, 11, 12, 15, 0);

test("trend compares the forecast with the last seven days", () => {
  assert.equal(seismicTrend(114, 100), "sama");
  assert.equal(seismicTrend(150, 100), "lebih-ramai");
  assert.equal(seismicTrend(60, 100), "lebih-tenang");
  assert.equal(seismicTrend(0.2, 0.3), "sangat-sepi");
});

test("day label says tomorrow or names the date instead of guessing", () => {
  assert.equal(dayLabel("2026-12-13", today), "besok");
  assert.equal(dayLabel("2026-12-12", today), "hari ini");
  assert.match(dayLabel("2026-12-16", today), /Rabu/);
});

test("explanation never promises an eruption and keeps official rules in the meaning", () => {
  for (const expected of [0.1, 50, 114, 220]) {
    const e = explainSeismicForecast({ ...base, expected }, today);
    assert.doesNotMatch(e.meaning.replace("belum berarti gunung akan meletus", ""), /akan meletus|pasti meletus|segera meletus/);
    assert.match(e.meaning, /PVMBG/);
  }
  const busy = explainSeismicForecast({ ...base, expected: 200 }, today);
  assert.equal(busy.trend, "lebih-ramai");
  assert.match(busy.meaning, /belum berarti gunung akan meletus/);
});

test("counts are rounded for readers and tiny values are described in words", () => {
  assert.equal(explainSeismicForecast(base, today).countText, "sekitar 114");
  assert.equal(explainSeismicForecast({ ...base, expected: 0.2, mean7: 0.1 }, today).countText, "hampir tidak ada");
});

test("accuracy text states when the model is not better than yesterday's count", () => {
  const worse = explainSeismicForecast({ ...base, mae: 7 }, today);
  assert.ok(worse.accuracy.some((line) => line.includes("belum lebih tepat")));
  const better = explainSeismicForecast(base, today);
  assert.ok(better.accuracy.some((line) => line.includes("11% lebih tepat")));
});

test("probability words and out-of-ten phrasing", () => {
  assert.equal(probabilityWord(0.03).label, "Sangat kecil");
  assert.equal(probabilityWord(0.22).label, "Ada kemungkinan");
  assert.equal(probabilityWord(0.82).outOfTen, "sekitar 8 dari 10");
  assert.equal(probabilityWord(0.999).label, "Hampir pasti");
});

test("daily-habit note calms near-certain probabilities only when the history supports it", () => {
  assert.match(dailyHabitNote("erupsi", 0.97), /kondisi biasa/);
  assert.match(dailyHabitNote("awan_panas", 0.4), /40% hari/);
  assert.equal(dailyHabitNote("erupsi", 0.05), null);
  assert.equal(dailyHabitNote("erupsi", undefined), null);
});

test("refusal reasons become plain language and never expose internals", () => {
  assert.match(friendlyForecastError("Data harian tidak berurutan; prakiraan ditunda"), /bukan tanda gunung tenang atau berbahaya/);
  assert.match(friendlyForecastError("Data harian terbaru belum tersedia"), /belum masuk/);
  assert.match(friendlyForecastError("Basis data tidak dapat dijangkau"), /tidak dapat dijangkau/);
  assert.equal(friendlyForecastError("sesuatu yang aneh"), "Perkiraan belum bisa dibuat saat ini.");
});
