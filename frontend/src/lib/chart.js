import { asDate } from "./format.js";

// CHART-1: one colour per selected metric. Matches the Daily Summary card accents;
// orange is left out because it marks flagged readings.
export const SERIES_COLORS = ["#087c7e", "#5579b9", "#8265ad", "#bb6874", "#4d7a33", "#2a6f97"];
// Lines that share a chart also get a different dash, so they can be told apart without colour.
export const SERIES_DASHES = ["", "7 5", "2 4", "10 4 2 4"];

/**
 * CHART-1: turn API rows (newest first) into one series per selected metric.
 *   selected: metric keys, in display order (decides each metric's colour)
 *   chosenUnits: {metric: unit} picked by the user; otherwise the newest reading's unit is used
 * Returns [{metric, unit, units, points, hidden, color}]; points are oldest -> newest,
 * `hidden` counts readings recorded in another unit (a chart shows one unit per metric).
 */
export function buildSeries(rows, selected, chosenUnits = {}) {
  return selected.map((metric, i) => {
    const own = rows.filter(r => r.metric === metric);
    const units = [...new Set(own.map(r => r.unit))];
    const unit = units.includes(chosenUnits[metric]) ? chosenUnits[metric] : own[0]?.unit;
    const points = own
      .filter(r => r.unit === unit)
      .map(r => ({ id: r.id, t: asDate(r.timestamp), v: r.value, flag: r.flag_reason }))
      .sort((a, b) => a.t - b.t);
    return { metric, unit, units, points, hidden: own.length - points.length, color: SERIES_COLORS[i % SERIES_COLORS.length] };
  });
}

/**
 * CHART-1: series that share a unit go on the same chart (e.g. systolic + diastolic in mmHg),
 * so every chart has one honest value axis. Series without points are left out.
 * Returns [{unit, series: [...]}] in the order units first appear.
 */
export function groupByUnit(series) {
  const groups = new Map();
  for (const s of series) {
    if (!s.points.length) continue;
    if (!groups.has(s.unit)) groups.set(s.unit, []);
    groups.get(s.unit).push(s);
  }
  return [...groups].map(([unit, list]) => ({ unit, series: list }));
}

/** "Nice" axis ticks (1, 2, 2.5, 5 × 10^n) so labels are round numbers. */
export function niceTicks(lo, hi, count = 5) {
  if (lo === hi) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  // Count in whole steps (not by adding `step` repeatedly) so rounding errors like
  // 36.4 + 4 × 0.2 = 37.2000001 can't drop the top tick and push readings off the chart.
  const first = Math.floor(lo / step + 1e-9), last = Math.ceil(hi / step - 1e-9);
  const ticks = [];
  for (let i = first; i <= last; i++) ticks.push(Math.round(i * step * 1e6) / 1e6);
  return ticks;
}

/** Count, latest, min, max, average and flagged count for the stats row. */
export function summarize(points) {
  const vals = points.map(p => p.v);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return {
    count: points.length,
    latest: points.at(-1).v,
    min: Math.min(...vals),
    max: Math.max(...vals),
    avg: Math.round(avg * 100) / 100,
    flagged: points.filter(p => p.flag).length,
  };
}
