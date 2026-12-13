import assert from "node:assert/strict";
import test from "node:test";
import { volcanoPreparedness } from "./volcanoPreparedness.ts";

test("guidance escalates with the official level and covers residents and government", () => {
  for (const level of [1, 2, 3, 4]) {
    const plan = volcanoPreparedness(level);
    assert.equal(plan.level, level);
    assert.ok(plan.residents.length >= 2);
    assert.ok(plan.government.length >= 2);
  }
  assert.equal(volcanoPreparedness(4).levelName, "Awas");
  assert.match(volcanoPreparedness(4).residents.join(" "), /evakuasi/i);
});

test("never predicts a date and returns nothing for an unknown level", () => {
  assert.equal(volcanoPreparedness(0), null);
  assert.equal(volcanoPreparedness(5), null);
  const text = [1, 2, 3, 4].flatMap((l) => [...volcanoPreparedness(l).residents, ...volcanoPreparedness(l).government]).join(" ");
  assert.doesNotMatch(text, /\b\d{1,2}\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\b/);
  assert.doesNotMatch(text, /akan meletus/i);
});
