import { describe, expect, it } from "vitest";
import { checkReading, metricsFromRules } from "./validation.js";
import { buildSeries, groupByUnit, niceTicks, SERIES_COLORS, summarize } from "./chart.js";
import { asDate, fmtList, metricLabel } from "./format.js";
import { toQuery } from "../hooks/useMeasurements.js";
import { resolveRange } from "../pages/Trends.jsx";

const RULES = {
  heart_rate: { label: "Heart rate", units: { bpm: { hard: [20, 300], normal: [40, 120] } } },
};

describe("checkReading (Data Validation)", () => {
  it("accepts a normal value", () => {
    expect(checkReading(RULES, "heart_rate", 72, "bpm")).toEqual({});
  });
  it("warns outside the normal range", () => {
    expect(checkReading(RULES, "heart_rate", 135, "bpm").warning).toMatch(/outside the normal range/);
  });
  it("rejects impossible values", () => {
    expect(checkReading(RULES, "heart_rate", 720, "bpm").error).toMatch(/not possible/);
  });
  it("treats range edges as normal", () => {
    expect(checkReading(RULES, "heart_rate", 40, "bpm")).toEqual({});
    expect(checkReading(RULES, "heart_rate", 120, "bpm")).toEqual({});
  });
  it("ignores metrics without a rule", () => {
    expect(checkReading(RULES, "steps", 99999, "steps")).toEqual({});
  });
  it("builds the metric list from the rules", () => {
    expect(metricsFromRules(RULES)).toEqual({ heart_rate: { label: "Heart rate", units: ["bpm"] } });
  });
});

describe("resolveRange (Historical Trends)", () => {
  const now = new Date("2026-11-13T12:00:00");
  it("presets count back from now", () => {
    const r = resolveRange("7", "", "", now);
    expect(r.end).toEqual(now);
    expect((now - r.start) / 864e5).toBe(7);
  });
  it("custom range covers whole days", () => {
    const r = resolveRange("custom", "2026-11-01", "2026-11-05", now);
    expect(r.start).toEqual(new Date("2026-11-01T00:00"));
    expect(r.end).toEqual(new Date("2026-11-05T23:59:59.999"));
  });
  it("rejects start after end", () => {
    expect(resolveRange("custom", "2026-11-10", "2026-11-01", now).error).toMatch(/start date/);
  });
  it("requires both dates", () => {
    expect(resolveRange("custom", "", "2026-11-01", now).error).toBeTruthy();
  });
  it("never ends in the future", () => {
    expect(resolveRange("custom", "2026-11-01", "2026-12-31", now).end).toEqual(now);
  });
});

describe("chart helpers", () => {
  it("makes round tick values covering the data", () => {
    const ticks = niceTicks(36, 135);
    expect(ticks[0]).toBeLessThanOrEqual(36);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(135);
    expect(ticks).toEqual([20, 40, 60, 80, 100, 120, 140]);
  });
  it("covers decimal data without rounding errors", () => {
    expect(niceTicks(36.4, 37.1)).toEqual([36.4, 36.6, 36.8, 37, 37.2]);
    expect(niceTicks(0.1, 0.7).at(-1)).toBeGreaterThanOrEqual(0.7);
  });
  it("handles a single value", () => {
    expect(niceTicks(70, 70).length).toBeGreaterThan(1);
  });
  it("summarizes points", () => {
    const s = summarize([{ v: 70 }, { v: 80, flag: "Above" }, { v: 90 }]);
    expect(s).toEqual({ count: 3, latest: 90, min: 70, max: 90, avg: 80, flagged: 1 });
  });
});

describe("format helpers", () => {
  it("treats timestamps without a timezone as UTC", () => {
    expect(asDate("2026-11-01T10:00:00").toISOString()).toBe("2026-11-01T10:00:00.000Z");
  });
  it("labels unknown metrics readably", () => {
    expect(metricLabel("skeletal_muscle_mass", {})).toBe("Skeletal muscle mass");
  });
});

describe("CHART-1 helpers (chart by metric and date range)", () => {
  // API rows come back newest first
  const rows = [
    { id: 6, metric: "weight", value: 78.2, unit: "kg", timestamp: "2026-11-12T07:00:00Z", flag_reason: null },
    { id: 5, metric: "heart_rate", value: 131, unit: "bpm", timestamp: "2026-11-11T20:30:00Z", flag_reason: "Above normal range (40–120 bpm)" },
    { id: 4, metric: "weight", value: 173, unit: "lb", timestamp: "2026-11-11T07:00:00Z", flag_reason: null },
    { id: 3, metric: "weight", value: 78.6, unit: "kg", timestamp: "2026-11-10T07:00:00Z", flag_reason: null },
    { id: 2, metric: "heart_rate", value: 64, unit: "bpm", timestamp: "2026-11-10T07:30:00Z", flag_reason: null },
  ];

  it("builds one series per selected metric, oldest point first", () => {
    const [weight, hr] = buildSeries(rows, ["weight", "heart_rate"]);
    expect(weight.unit).toBe("kg");                                  // newest reading's unit
    expect(weight.points.map(p => p.v)).toEqual([78.6, 78.2]);
    expect(weight.hidden).toBe(1);                                   // the lb reading
    expect(weight.units).toEqual(["kg", "lb"]);
    expect(hr.points.map(p => p.v)).toEqual([64, 131]);
    expect(hr.points[1].flag).toMatch(/Above/);
  });
  it("uses the unit the user picked", () => {
    const [weight] = buildSeries(rows, ["weight"], { weight: "lb" });
    expect(weight.unit).toBe("lb");
    expect(weight.points.map(p => p.v)).toEqual([173]);
  });
  it("gives each selected metric its own colour", () => {
    const s = buildSeries(rows, ["weight", "heart_rate"]);
    expect(s.map(x => x.color)).toEqual(SERIES_COLORS.slice(0, 2));
  });
  it("keeps a metric with no readings as an empty series", () => {
    const [, bmi] = buildSeries(rows, ["weight", "bmi"]);
    expect(bmi.points).toEqual([]);
    expect(bmi.unit).toBeUndefined();
  });
  it("puts metrics with the same unit on one chart and skips empty ones", () => {
    const series = [
      { metric: "blood_pressure_systolic", unit: "mmHg", points: [{ v: 120 }] },
      { metric: "heart_rate", unit: "bpm", points: [{ v: 64 }] },
      { metric: "blood_pressure_diastolic", unit: "mmHg", points: [{ v: 80 }] },
      { metric: "bmi", unit: undefined, points: [] },
    ];
    const groups = groupByUnit(series);
    expect(groups.map(g => g.unit)).toEqual(["mmHg", "bpm"]);
    expect(groups[0].series.map(s => s.metric)).toEqual(["blood_pressure_systolic", "blood_pressure_diastolic"]);
  });
  it("repeats the key for several metrics in the query string", () => {
    expect(toQuery({ metric: ["weight", "bmi"], limit: 10 })).toBe("metric=weight&metric=bmi&limit=10");
    expect(toQuery({ metric: "weight" })).toBe("metric=weight");
  });
  it("joins names into a readable list", () => {
    expect(fmtList(["weight", "BMI", "heart rate"])).toBe("weight, BMI and heart rate");
  });
});
