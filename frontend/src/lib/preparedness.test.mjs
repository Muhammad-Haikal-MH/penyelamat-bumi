import assert from "node:assert/strict";
import test from "node:test";
import { locationPreparedness } from "./preparedness.ts";

const data = {
  volcano: { namobj: "MERAPI" },
  earthquake: { kelas: "KRB Gempa Rendah" },
  tsunami: { kelas: "KRB Tsunami" },
  ground_movement: { unsur: "Tinggi" },
};

test("shows all matching preparedness tips for a fresh hazard report", () => {
  const tips = locationPreparedness({ data, stale: false });
  assert.deepEqual(tips.map((tip) => tip.split(":")[0]), [
    "Gunung api", "Gempa bumi", "Tsunami", "Gerakan tanah",
  ]);
});

test("does not infer a hazard from incomplete data or show tips for archived data", () => {
  assert.deepEqual(locationPreparedness({ data, stale: true }), []);
  assert.deepEqual(locationPreparedness({ data: null, stale: false }), []);
  assert.deepEqual(locationPreparedness({ data: { volcano: {}, tsunami: { kelas: " " } }, stale: false }), []);
});
