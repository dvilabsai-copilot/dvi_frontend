import { test } from "vitest";
import assert from "node:assert/strict";
import { buildVehicleTollBreakdown, toTollPaise } from "./vehicleTollBreakdown";

test("uses saved vendor amount and preserves exact day and via-leg totals", () => {
  const model = buildVehicleTollBreakdown({
    tollCharges: "1,015.00",
    dayWisePricing: [
      { dayLabel: "Day 1 | 6 Jan 2027", route: "A → C", tollCharges: 275,
        tollBreakupText: ["A → B - ₹ 75.00", "B → C - ₹ 200.00"] },
      { dayLabel: "Day 2 | 7 Jan 2027", route: "C → D", tollCharges: 740,
        tollBreakupText: ["C → D - ₹ 740.00"] },
    ],
  });
  assert.equal(model.totalPaise, 101500);
  assert.equal(model.dayTotalPaise, 101500);
  assert.equal(model.differencePaise, 0);
  assert.deepEqual(model.days[0].legs, [
    { label: "A → B", paise: 7500 },
    { label: "B → C", paise: 20000 },
  ]);
});

test("never displays a partial or mismatched reconstructed route charge", () => {
  for (const notes of [
    ["A → B - ₹ 50.00"],
    ["A → B - ₹ 275.00", "invalid row"],
    ["A → B - ₹ 100.00", "A → B - ₹ 100.00"],
  ]) {
    const model = buildVehicleTollBreakdown({
      tollCharges: 275,
      dayWisePricing: [{ route: "A → B", tollCharges: 275, tollBreakupText: notes }],
    });
    assert.equal(model.days[0].paise, 27500);
    assert.deepEqual(model.days[0].legs, []);
  }
});

test("distinguishes a recorded zero from missing amounts", () => {
  const model = buildVehicleTollBreakdown({
    tollCharges: 0,
    dayWisePricing: [{ tollCharges: 0 }, { tollCharges: null }],
  });
  assert.equal(model.totalPaise, 0);
  assert.equal(model.days[0].paise, 0);
  assert.equal(model.days[1].paise, null);
  assert.equal(model.dayTotalPaise, null);
  assert.equal(model.differencePaise, null);
  assert.equal(buildVehicleTollBreakdown({}).totalPaise, null);
});

test("reports unexplained difference without distributing new amounts", () => {
  const model = buildVehicleTollBreakdown({
    tollCharges: 1015,
    dayWisePricing: [{ tollCharges: 275 }, { tollCharges: 500 }],
  });
  assert.equal(model.totalPaise, 101500);
  assert.equal(model.dayTotalPaise, 77500);
  assert.equal(model.differencePaise, 24000);
  assert.deepEqual(model.days.map((day) => day.paise), [27500, 50000]);
});

test("preserves repeated genuine legs, hyphenated labels and decimal amounts", () => {
  const model = buildVehicleTollBreakdown({
    tollCharges: 20.2,
    dayWisePricing: [{ tollCharges: 20.2, tollBreakupText: [
      "A - West → B - ₹ 10.10", "A - West → B - ₹ 10.10",
    ] }],
  });
  assert.equal(model.days[0].legs.length, 2);
  assert.equal(model.days[0].legs[0].label, "A - West → B");
  assert.equal(model.differencePaise, 0);
  assert.equal(toTollPaise(""), null);
  assert.equal(toTollPaise(false), null);
});

test("never synthesizes a route split when no day data is available", () => {
  const model = buildVehicleTollBreakdown({ tollCharges: 485 });
  assert.equal(model.totalPaise, 48500);
  assert.deepEqual(model.days, []);
  assert.equal(model.dayTotalPaise, null);
});
