import assert from "node:assert/strict";
import test from "node:test";
import { buildWeeklyTiles, seismicTile, weeklyHeadline } from "./weeklyOutlook.ts";

const row = (p, usable = true) => ({ days: 7, probability: p, usable });
const target = (extra) => ({ covered: true, observed_30d: 0, observed_days_30: 30, rate_200d: 0.1, historical_rate_per_day: 0.1, ...extra });
const lahar = { material_available: false, eruptive_days_30: 0, avalanche_days_30: 0 };
const quakes = { usable: true, expected_per_day: 40, last7_per_day: 27, evaluation: { volcanoes: 66, volcanoes_won: 51 } };

test("gempa tile says busier, calmer, or normal in words", () => {
  assert.equal(seismicTile({ targets: {}, lahar, seismic7: quakes }).word, "Lebih ramai");
  assert.equal(seismicTile({ targets: {}, lahar, seismic7: { ...quakes, expected_per_day: 20 } }).word, "Lebih tenang");
  assert.equal(seismicTile({ targets: {}, lahar, seismic7: { ...quakes, expected_per_day: 28 } }).word, "Seperti biasa");
  const off = seismicTile({ targets: {}, lahar, seismic7: { usable: false, reason: "ada hari kosong" } });
  assert.equal(off.kind, "unavailable");
  assert.match(off.detail, /ada hari kosong/);
});

test("a volcano that erupts nearly daily is described as habit, not alarm", () => {
  const { tiles } = buildWeeklyTiles({ targets: { erupsi: target({ horizons: [row(0.999)], historical_rate_per_day: 0.99, observed_30d: 30 }) }, lahar, seismic7: quakes });
  const t = tiles.find((x) => x.key === "erupsi");
  assert.equal(t.kind, "habit");
  assert.equal(t.word, "Biasa terjadi");
  assert.match(t.detail, /bukan tanda baru/);
});

test("an event that is unusually frequent right now is flagged but not called normal", () => {
  const { tiles } = buildWeeklyTiles({ targets: { guguran: target({ horizons: [row(0.997)], historical_rate_per_day: 0.2, observed_30d: 29, observed_days_30: 29 }) }, lahar });
  const t = tiles.find((x) => x.key === "guguran");
  assert.equal(t.word, "Sedang sering terjadi");
  assert.match(t.detail, /pantau info resmi/);
});

test("a moderate chance becomes words plus out-of-ten, and is capped below certainty", () => {
  const { tiles } = buildWeeklyTiles({ targets: { awan_panas: target({ horizons: [row(0.55)] }) }, lahar });
  const t = tiles.find((x) => x.key === "awan_panas");
  assert.equal(t.kind, "forecast");
  assert.equal(t.word, "Cukup besar");
  assert.match(t.detail, /6 dari 10/);
  assert.equal(t.level, 3);
});

test("without a reliable forecast only recorded facts are shown; empty types are listed once", () => {
  const { tiles, unrecorded } = buildWeeklyTiles({ targets: { hembusan: target({ horizons: [row(null, false)], observed_30d: 9 }), tremor: target({ covered: false, observed_30d: 0, rate_200d: 0 }) }, lahar });
  assert.equal(tiles.find((x) => x.key === "hembusan").kind, "observed");
  assert.ok(!tiles.some((x) => x.key === "tremor"));
  assert.ok(unrecorded.includes("tremor"));
});

test("lahar tile falls back to a general rule when there is no flood-vibration record", () => {
  const { tiles } = buildWeeklyTiles({ targets: {}, lahar: { ...lahar, material_available: true } });
  const t = tiles.find((x) => x.key === "banjir");
  assert.equal(t.kind, "rule");
  assert.match(t.detail, /bukan perkiraan waktu/);
});

test("headline never promises an eruption", () => {
  const out = buildWeeklyTiles({ targets: { erupsi: target({ horizons: [row(0.999)], historical_rate_per_day: 0.99, observed_30d: 30 }), awan_panas: target({ horizons: [row(0.7)] }) }, lahar, seismic7: quakes });
  const text = weeklyHeadline(out.tiles);
  assert.match(text, /^Minggu ini:/);
  assert.doesNotMatch(text, /pasti meletus|akan meletus/);
  assert.match(weeklyHeadline(buildWeeklyTiles({ targets: {}, lahar }).tiles), /Tetap ikuti level dan arahan resmi PVMBG|Minggu ini/);
});

test("headline reads as natural Indonesian: list with commas and 'peluang' phrasing", () => {
  const habit = { horizons: [row(0.999)], historical_rate_per_day: 0.99, observed_30d: 30 };
  const out = buildWeeklyTiles({ targets: { erupsi: target(habit), guguran: target(habit), hembusan: target(habit), awan_panas: target({ horizons: [row(0.7)] }) }, lahar, seismic7: quakes });
  const text = weeklyHeadline(out.tiles);
  assert.match(text, /erupsi, guguran dan hembusan gas memang biasa terjadi hampir tiap hari/);
  assert.match(text, /peluang awan panas besar/);
  assert.doesNotMatch(text, / dan .* dan /);
});

test("wording never prints 100% and only calls a pattern new when history says it is rare", () => {
  const daily = buildWeeklyTiles({ targets: { erupsi: target({ horizons: [row(0.999)], historical_rate_per_day: 0.995, observed_30d: 30 }) }, lahar }).tiles.find((x) => x.key === "erupsi");
  assert.doesNotMatch(daily.detail, /100%/);
  assert.match(daily.detail, /hampir setiap hari/);
  const fairlyOften = buildWeeklyTiles({ targets: { tremor: target({ horizons: [row(0.996)], historical_rate_per_day: 0.78, observed_30d: 27 }) }, lahar }).tiles.find((x) => x.key === "tremor");
  assert.equal(fairlyOften.word, "Sering terjadi");
  assert.doesNotMatch(fairlyOften.detail, /tidak sesering ini/);
  const rare = buildWeeklyTiles({ targets: { guguran: target({ horizons: [row(0.997)], historical_rate_per_day: 0.2, observed_30d: 29, observed_days_30: 29 }) }, lahar }).tiles.find((x) => x.key === "guguran");
  assert.match(rare.detail, /tidak sesering ini/);
});

test("headline keeps 'usually daily' apart from 'frequent right now'", () => {
  const out = buildWeeklyTiles({ targets: {
    hembusan: target({ horizons: [row(0.99)], historical_rate_per_day: 0.95, observed_30d: 30 }),
    guguran: target({ horizons: [row(0.997)], historical_rate_per_day: 0.2, observed_30d: 29, observed_days_30: 29 }),
  }, lahar });
  const text = weeklyHeadline(out.tiles);
  assert.match(text, /hembusan gas memang biasa terjadi hampir tiap hari/);
  assert.match(text, /guguran sedang sering tercatat/);
  assert.doesNotMatch(text, /guguran.*memang biasa/);
});
