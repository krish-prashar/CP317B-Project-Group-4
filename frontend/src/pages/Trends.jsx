import { useMemo, useState } from "react";
import LineChart from "../components/LineChart.jsx";
import Message, { ApiErrorMessage } from "../components/Message.jsx";
import { useMeasurements } from "../hooks/useMeasurements.js";
import { asDate, DAY_MS, fmtDay, metricLabel, toDateInput } from "../lib/format.js";
import { inSentence, t as translate, useI18n } from "../lib/i18n.js";
import { summarize } from "../lib/chart.js";
import { BP, BP_DIA, BP_SYS, combineBp, formatBp, isBpPart, mergeBpKeys } from "../lib/bloodPressure.js";

// label = translation key (see lib/i18n.js)
const PRESETS = [
  { value: "7", label: "trends.last7" },
  { value: "30", label: "trends.last30" },
  { value: "90", label: "trends.last90" },
  { value: "365", label: "trends.last365" },
  { value: "custom", label: "trends.custom" },
];

/** Start/end Dates for the chosen range, or {error}. */
export function resolveRange(preset, from, to, now = new Date()) {
  if (preset !== "custom") return { start: new Date(now.getTime() - Number(preset) * DAY_MS), end: now };
  if (!from || !to) return { error: translate("trends.errBothDates") };
  const start = new Date(from + "T00:00");
  const end = new Date(to + "T23:59:59.999");
  if (start > end) return { error: translate("trends.errOrder") };
  return { start, end: end > now ? now : end };
}

/** Historical Trends: one line chart per metric for a chosen date range. */
export default function Trends({ api, rules, metrics }) {
  const { t, tn, lang } = useI18n();
  const all = useMeasurements(api);                 // to list metrics that have data
  const [metric, setMetric] = useState("");
  const [preset, setPreset] = useState("30");
  const [from, setFrom] = useState(() => toDateInput(new Date(Date.now() - 30 * DAY_MS)));
  const [to, setTo] = useState(() => toDateInput());
  const [unit, setUnit] = useState(null);           // null = use the most recent reading's unit

  const keys = mergeBpKeys([...new Set([...all.data.map(d => d.metric), ...Object.keys(metrics)])])
    .sort((a, b) => metricLabel(a, metrics).localeCompare(metricLabel(b, metrics), lang));
  // Default to the metric with the most recent reading.
  const newest = all.data[0]?.metric;
  const activeMetric = metric || (newest && isBpPart(newest) ? BP : newest) || keys[0];
  const isBp = activeMetric === BP;   // stored as two metrics, charted as two lines

  // Computed once per selection, so "now" doesn't change on every render.
  // `lang` is listed so a range error message is re-translated when the language changes.
  const range = useMemo(() => resolveRange(preset, from, to), [preset, from, to, lang]);
  const span = all.loading || range.error ? null : { start: range.start.toISOString(), end: range.end.toISOString(), limit: 5000 };
  const main = useMeasurements(api, span && { ...span, metric: isBp ? BP_SYS : activeMetric });
  const diaQuery = useMeasurements(api, span && isBp ? { ...span, metric: BP_DIA } : null);
  const rows = main.data;
  const error = main.error || diaQuery.error;
  const loading = main.loading || diaQuery.loading;

  // A metric can be recorded in more than one unit (kg / lb); chart one at a time.
  const units = [...new Set(rows.map(r => r.unit))];
  const activeUnit = units.includes(unit) ? unit : rows[0]?.unit;   // rows are newest first
  const points = rows
    .filter(r => r.unit === activeUnit)
    .map(r => ({ id: r.id, t: asDate(r.timestamp), v: r.value, flag: r.flag_reason }))
    .sort((a, b) => a.t - b.t);
  const hidden = rows.length - points.length;
  const name = metricLabel(activeMetric, metrics);
  const toPoints = list => list
    .map(r => ({ id: r.id, t: asDate(r.timestamp), v: r.value, flag: r.flag_reason }))
    .sort((a, b) => a.t - b.t);
  const diaPoints = isBp ? toPoints(diaQuery.data.filter(r => r.unit === activeUnit)) : [];

  let body;
  if (range.error) body = <Message kind="err">{range.error}</Message>;
  else if (all.error || error) body = <ApiErrorMessage error={all.error || error} />;
  else if (all.loading || loading) body = <p className="hint">{t("common.loading")}</p>;
  else if (!points.length) {
    body = (
      <Message kind="warn">
        {t("trends.noReadings", { name: inSentence(name), start: fmtDay(range.start), end: fmtDay(range.end) })}
      </Message>
    );
  } else if (isBp) {
    // Blood pressure: two lines, stats shown as "systolic/diastolic".
    const s = summarize(points);
    const d = diaPoints.length ? summarize(diaPoints) : null;
    const both = (a, b) => `${formatBp(a, b)} ${activeUnit}`;
    const pairs = combineBp([...rows, ...diaQuery.data]);
    const stat = (label, value) => <div>{label}<strong>{value}</strong></div>;
    body = (
      <>
        <div className="chart-legend">
          <span><i style={{ background: "#087c7e" }} /> {t("bp.systolic")}</span>
          <span><i style={{ background: "#4f6fd9" }} /> {t("bp.diastolic")}</span>
        </div>
        <div
          className="chart"
          role="img"
          aria-label={t("trends.chartAria", { name, unit: activeUnit, readings: tn("unit.reading", pairs.length), start: fmtDay(range.start), end: fmtDay(range.end) })}
        >
          <LineChart
            series={[
              { points, label: t("bp.systolic"), cls: "" },
              { points: diaPoints, label: t("bp.diastolic"), cls: "dia" },
            ]}
            start={range.start}
            end={range.end}
            unit={activeUnit}
            name={name}
          />
        </div>
        <div className="stats">
          {stat(t("trends.statReadings"), pairs.length)}
          {stat(t("trends.statLatest"), both(s.latest, d?.latest))}
          {stat(t("trends.statMin"), both(s.min, d?.min))}
          {stat(t("trends.statMax"), both(s.max, d?.max))}
          {stat(t("trends.statAverage"), both(Math.round(s.avg), d && Math.round(d.avg)))}
          {stat(t("trends.statFlagged"), pairs.filter(p => p.flag_reason).length)}
        </div>
      </>
    );
  } else {
    const s = summarize(points);
    const stat = (label, value) => <div>{label}<strong>{value}</strong></div>;
    body = (
      <>
        {hidden > 0 && (
          <p className="hint">{tn("trends.hidden", hidden)}</p>
        )}
        <div
          className="chart"
          role="img"
          aria-label={t("trends.chartAria", { name, unit: activeUnit, readings: tn("unit.reading", points.length), start: fmtDay(range.start), end: fmtDay(range.end) })}
        >
          <LineChart
            points={points}
            start={range.start}
            end={range.end}
            unit={activeUnit}
            name={name}
            normal={rules[activeMetric]?.units[activeUnit]?.normal}
          />
        </div>
        <div className="stats">
          {stat(t("trends.statReadings"), s.count)}
          {stat(t("trends.statLatest"), `${s.latest} ${activeUnit}`)}
          {stat(t("trends.statMin"), `${s.min} ${activeUnit}`)}
          {stat(t("trends.statMax"), `${s.max} ${activeUnit}`)}
          {stat(t("trends.statAverage"), `${s.avg} ${activeUnit}`)}
          {stat(t("trends.statFlagged"), s.flagged)}
        </div>
      </>
    );
  }

  return (
    <div className="card">
      <h3>{t("trends.title")}</h3>
      <div className="row">
        <label>{t("common.metric")}
          <select value={activeMetric} onChange={e => { setMetric(e.target.value); setUnit(null); }}>
            {keys.map(k => <option key={k} value={k}>{metricLabel(k, metrics)}</option>)}
          </select>
        </label>
        <label>{t("trends.dateRange")}
          <select value={preset} onChange={e => setPreset(e.target.value)}>
            {PRESETS.map(p => <option key={p.value} value={p.value}>{t(p.label)}</option>)}
          </select>
        </label>
        {units.length > 1 && (
          <label>{t("common.unit")}
            <select value={activeUnit} onChange={e => setUnit(e.target.value)}>
              {units.map(u => <option key={u}>{u}</option>)}
            </select>
          </label>
        )}
      </div>
      {preset === "custom" && (
        <div className="row">
          <label>{t("trends.from")} <input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
          <label>{t("trends.to")} <input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
        </div>
      )}
      {body}
    </div>
  );
}
