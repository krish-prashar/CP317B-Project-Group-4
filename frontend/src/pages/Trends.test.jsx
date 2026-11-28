import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Trends from "./Trends.jsx";
import { metricsFromRules } from "../lib/validation.js";

// CHART-1: generate a chart by metric and date range.

const RULES = {
  weight: { label: "Weight", units: { kg: { hard: [20, 400], normal: [30, 200] } } },
  body_fat: { label: "Body fat", units: { "%": { hard: [2, 75], normal: [5, 45] } } },
  heart_rate: { label: "Heart rate", units: { bpm: { hard: [20, 300], normal: [40, 120] } } },
  blood_pressure_systolic: { label: "Systolic BP", units: { mmHg: { hard: [50, 260], normal: [90, 140] } } },
  blood_pressure_diastolic: { label: "Diastolic BP", units: { mmHg: { hard: [30, 160], normal: [60, 90] } } },
};
const METRICS = metricsFromRules(RULES);

const daysAgo = d => new Date(Date.now() - d * 864e5).toISOString();
let id = 0;
const row = (metric, value, unit, d, flag_reason = null) => ({ id: ++id, metric, value, unit, timestamp: daysAgo(d), flag_reason });
// Newest first, like the API. Heart rate is the most recent reading. No body fat readings.
// Blood pressure is stored as two readings with the same timestamp.
const ROWS = [
  row("heart_rate", 66, "bpm", 1),
  row("blood_pressure_systolic", 121, "mmHg", 2),
  row("blood_pressure_diastolic", 79, "mmHg", 2),
  row("weight", 78.2, "kg", 3),
  row("heart_rate", 131, "bpm", 4, "Above normal range (40–120 bpm)"),
  row("blood_pressure_systolic", 118, "mmHg", 5),
  row("blood_pressure_diastolic", 76, "mmHg", 5),
  row("weight", 78.9, "kg", 6),
];

/** Fake API: filters by the repeated ?metric= params the way the backend does. */
function setup() {
  const api = vi.fn(path => {
    const metrics = new URLSearchParams(path.split("?")[1] || "").getAll("metric");
    return Promise.resolve(metrics.length ? ROWS.filter(r => metrics.includes(r.metric)) : ROWS);
  });
  render(<Trends api={api} rules={RULES} metrics={METRICS} user="nurse@test.example" />);
  return { api, tick: name => fireEvent.click(screen.getByRole("checkbox", { name })) };
}
const charts = () => screen.queryAllByRole("img", { name: / from / });
const lastQuery = api => new URLSearchParams(api.mock.calls.at(-1)[0].split("?")[1]);

afterEach(() => { cleanup(); localStorage.clear(); });

describe("Trends: chart by metric and date range (CHART-1)", () => {
  it("starts with the most recently recorded metric", async () => {
    setup();
    expect(await screen.findByRole("img", { name: /^Heart rate in bpm, 2 readings/ })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Heart rate" }).checked).toBe(true);
    expect(screen.getByText("Flagged reading")).toBeTruthy();   // legend explains the highlighted spike
  });

  it("requests every selected metric and gives each unit its own chart", async () => {
    const { api, tick } = setup();
    await screen.findByRole("img", { name: /^Heart rate/ });
    tick("Weight");

    await vi.waitFor(() => expect(charts()).toHaveLength(2));
    expect(lastQuery(api).getAll("metric")).toEqual(["heart_rate", "weight"]);
    expect(screen.getByRole("img", { name: /^Weight in kg, 2 readings/ })).toBeTruthy();
    // One stats row per metric
    const table = screen.getByRole("table");
    expect(table.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(table.textContent).toContain("78.2 kg");
  });

  it("charts blood pressure as one item: two lines on one mmHg chart", async () => {
    const { api, tick } = setup();
    await screen.findByRole("img", { name: /^Heart rate/ });
    expect(screen.queryByRole("checkbox", { name: "Systolic BP" })).toBeNull();
    tick("Heart rate");
    tick("Blood pressure");

    expect(await screen.findByRole("img", { name: /^Systolic BP and Diastolic BP in mmHg, 4 readings/ })).toBeTruthy();
    expect(charts()).toHaveLength(1);
    expect(lastQuery(api).getAll("metric")).toEqual(["blood_pressure_systolic", "blood_pressure_diastolic"]);
    expect(screen.getByText("Value (mmHg)")).toBeTruthy();   // shared axis keeps its unit
    // Stats read "systolic/diastolic", like the rest of the app; 2 measurements, not 4
    expect(screen.getByText("Latest").querySelector("strong").textContent).toBe("121/79 mmHg");
    expect(screen.getByText("Min").querySelector("strong").textContent).toBe("118/76 mmHg");
    expect(screen.getByText("Readings").querySelector("strong").textContent).toBe("2");
  });

  it("gives blood pressure one row in the stats table", async () => {
    const { tick } = setup();
    await screen.findByRole("img", { name: /^Heart rate/ });
    tick("Blood pressure");

    await vi.waitFor(() => expect(charts()).toHaveLength(2));
    const rows = [...screen.getByRole("table").querySelectorAll("tbody tr")].map(r => r.querySelector("th").textContent);
    expect(rows).toEqual(["Blood pressure", "Heart rate"]);
  });

  it("shows a clear message instead of an empty chart when there is no data", async () => {
    const { tick } = setup();
    await screen.findByRole("img", { name: /^Heart rate/ });
    tick("Heart rate");
    tick("Body fat");

    expect(await screen.findByText(/^No body fat readings between/)).toBeTruthy();
    expect(charts()).toHaveLength(0);
  });

  it("charts the metrics that have data and names the ones that don't", async () => {
    const { tick } = setup();
    await screen.findByRole("img", { name: /^Heart rate/ });
    tick("Body fat");

    expect(await screen.findByText(/^No body fat readings between/)).toBeTruthy();
    expect(charts()).toHaveLength(1);
  });

  it("asks for a metric when none is selected", async () => {
    const { api, tick } = setup();
    await screen.findByRole("img", { name: /^Heart rate/ });
    const calls = api.mock.calls.length;
    tick("Heart rate");

    expect(screen.getByText("Choose at least one metric to generate a chart.")).toBeTruthy();
    expect(api.mock.calls.length).toBe(calls);   // nothing to fetch
  });

  it("remembers the selected metrics for next time", async () => {
    const { tick } = setup();
    await screen.findByRole("img", { name: /^Heart rate/ });
    tick("Weight");
    cleanup();

    setup();
    await vi.waitFor(() => expect(charts()).toHaveLength(2));
    expect(screen.getByRole("checkbox", { name: "Weight" }).checked).toBe(true);
  });
});
