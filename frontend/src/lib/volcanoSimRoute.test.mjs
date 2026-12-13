import assert from "node:assert/strict";
import { test } from "node:test";
import { buildVolcanoSimulationRoute } from "./volcanoSimRoute.ts";

const awu = { ga_code: "AWU", ga_nama_gapi: "Awu", ga_lat_gapi: 3.68, ga_lon_gapi: 125.45, ga_status: 2, ga_prov_gapi: "Sulawesi Utara" };
const semeru = { ga_code: "SMR", ga_nama_gapi: "Semeru", ga_lat_gapi: -8.1, ga_lon_gapi: 112.9, ga_status: 3, ga_prov_gapi: "Jawa Timur" };

test("each clicked volcano produces its own schematic geometry without a network request", () => {
  for (const volcano of [awu, semeru]) {
    const route = buildVolcanoSimulationRoute(volcano);
    assert.equal(route.scenario.area_id, `volcano-${volcano.ga_code.toLowerCase()}`);
    assert.equal(route.kind, "volcano-schematic");
    assert.match(route.label, /bukan jalur evakuasi/i);
    const direct = route.routes.shortest.geometry.coordinates;
    const detour = route.routes.risk_aware.geometry.coordinates;
    assert.deepEqual(direct[1], [volcano.ga_lon_gapi, volcano.ga_lat_gapi]);
    assert.deepEqual(direct[0], detour[0]);
    assert.deepEqual(direct.at(-1), detour.at(-1));
    assert.ok(detour.every(([lng, lat]) => Math.abs(lng - volcano.ga_lon_gapi) < 0.15 && Math.abs(lat - volcano.ga_lat_gapi) < 0.15));
  }
});

test("the schematic does not infer a hazard boundary from the official activity level", () => {
  assert.deepEqual(buildVolcanoSimulationRoute(semeru).routes, buildVolcanoSimulationRoute({ ...semeru, ga_status: 4 }).routes);
});

test("missing coordinates do not produce an artificial route", () => {
  assert.equal(buildVolcanoSimulationRoute({ ...semeru, ga_lat_gapi: NaN }), null);
});
