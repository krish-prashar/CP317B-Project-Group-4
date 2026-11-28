import { useMemo, useState } from "react";
import LineChart from "../components/LineChart.jsx";
import Message, { ApiErrorMessage } from "../components/Message.jsx";
import { useMeasurements } from "../hooks/useMeasurements.js";
import { DAY_MS, fmtDay, fmtList, metricLabel, toDateInput } from "../lib/format.js";
import { inSentence, locale, t as translate, useI18n } from "../lib/i18n.js";
import { buildSeries, groupByUnit, summarize } from "../lib/chart.js";
import { readPref, writePref } from "../lib/session.js";
import { BP, BP_DIA, BP_SYS, combineBp, formatBp, isBpPart, mergeBpKeys } from "../lib/bloodPressure.js";

// label = translation key (see lib/i18n.js)
const PRESETS = [
  { value: "7", label: "trends.last7" },
  { value: "30", label: "trends.last30" },
  { value: "90", label: "trends.last90" },
  { value: "365", label: "trends.last365" },
  { value: "custom", label: "trends.custom" },
];
const LIMIT = 5000;   // most readings one chart request asks for (the backend maximum)

/** Start/end Dates for the chosen range, or {error}. */
export function resolveRange(preset, from, to, now = new Date()) {
  if (preset !== "custom") return { start: new Date(now.getTime() - Number(preset) * DAY_MS), end: now };
  if (!from || !to) return { error: translate("trends.errBothDates") };
  const start = new Date(from + "T00:00");
  const end = new Date(to + "T23:59:59.999");
  if (start > end) return { error: translate("trends.errOrder") };
  return { start, end: end > now ? now : end };
}

/**
 * CHART-1: generate a line chart for one or more metrics over a chosen date range.
 * Replaces the single-metric Historical Trends chart. Metrics that share a unit are
 * drawn on the same chart; other units get their own chart over the same dates.
 * Blood pressure is one item in the picker, charted as systolic + diastolic lines.
 */
export default function Trends({ api, rules, metrics, user }) {
  const { t, tn, lang } = useI18n();
  const all = useMeasurements(api);                 // to list metrics that have data
  const prefKey = "ht_chart_metrics_" + user;
  const [picked, setPicked] = useState(() => readPref(prefKey, null));   // null = not chosen yet
  const [preset, setPreset] = useState("30");
  const [from, setFrom] = useState(() => toDateInput(new Date(Date.now() - 30 * DAY_MS)));
  const [to, setTo] = useState(() => toDateInput());
  const [units, setUnits] = useState({});           // {metric: unit}; unset = most recent reading's unit

  const keys = mergeBpKeys([...new Set([...all.data.map(d => d.metric), ...Object.keys(metrics)])])
    .sort((a, b) => metricLabel(a, metrics).localeCompare(metricLabel(b, metrics), lang));
  // Until the user picks, chart the metric with the most recent reading.
  const newest = all.data[0]?.metric;
  const fallback = (newest && isBpPart(newest) ? BP : newest) || keys[0];
  // Kept in checkbox order, so a metric's colour doesn't depend on the order it was ticked.
  const selected = picked ? keys.filter(k => picked.includes(k)) : fallback ? [fallback] : [];
  // Stored metrics to fetch and chart: blood pressure is saved as two readings.
  const charting = selected.flatMap(k => (k === BP ? [BP_SYS, BP_DIA] : [k]));

  function toggle(key) {
    const next = selected.includes(key) ? selected.filter(k => k !== key) : [...selected, key];
    setPicked(next);
    writePref(prefKey, next);
  }

  // Computed once per selection, so "now" doesn't change on every render.
  // `lang` is listed so a range error message is re-translated when the language changes.
  const range = useMemo(() => resolveRange(preset, from, to), [preset, from, to, lang]);
  const params = all.loading || range.error || !selected.length ? null : {
    metric: charting,
    start: range.start.toISOString(),
    end: range.end.toISOString(),
    limit: LIMIT,
  };
  const { data: rows, error, loading } = useMeasurements(api, params);

  const series = buildSeries(rows, charting, units).map(s => ({ ...s, name: metricLabel(s.metric, metrics) }));
  const charted = series.filter(s => s.points.length);
  const missing = series.filter(s => !s.points.length);
  const hidden = series.reduce((n, s) => n + s.hidden, 0);
  // "blood pressure" rather than "systolic BP and diastolic BP" when both halves are missing
  const names = list => fmtList(mergeBpKeys(list.map(s => s.metric)).map(k => inSentence(metricLabel(k, metrics))));
  const period = range.error ? {} : { start: fmtDay(range.start), end: fmtDay(range.end) };

  let body;
  if (range.error) body = <Message kind="err">{range.error}</Message>;
  else if (!selected.length) body = <Message kind="warn">{t("trends.pickMetric")}</Message>;
  else if (all.error || error) body = <ApiErrorMessage error={all.error || error} />;
  else if (all.loading || loading) body = <p className="hint">{t("common.loading")}</p>;
  else if (!charted.length) {
    body = <Message kind="warn">{t("trends.noReadings", { name: names(series), ...period })}</Message>;
  } else {
    body = (
      <>
        {missing.length > 0 && <p className="hint">{t("trends.noReadings", { name: names(missing), ...period })}</p>}
        {hidden > 0 && <p className="hint">{tn("trends.hidden", hidden)}</p>}
        {rows.length >= LIMIT && <p className="hint">{t("trends.truncated", { n: LIMIT.toLocaleString(locale()) })}</p>}
        {groupByUnit(charted).map(g => (
          <LineChart
            key={g.unit}
            series={g.series}
            unit={g.unit}
            start={range.start}
            end={range.end}
            normal={rules[g.series[0].metric]?.units[g.unit]?.normal}
            label={t("trends.chartAria", {
              name: fmtList(g.series.map(s => s.name)),
              unit: g.unit,
              readings: tn("unit.reading", g.series.reduce((n, s) => n + s.points.length, 0)),
              ...period,
            })}
          />
        ))}
        <ChartStats series={charted} rows={rows} />
      </>
    );
  }

  return (
    <div className="card">
      <h3>{t("trends.title")}</h3>
      <p className="hint">{t("trends.intro")}</p>
      <fieldset className="metric-picker">
        <legend className="sr-only">{t("trends.metrics")}</legend>
        {keys.map(k => (
          <label key={k}>
            <input type="checkbox" checked={selected.includes(k)} onChange={() => toggle(k)} /> {metricLabel(k, metrics)}
          </label>
        ))}
      </fieldset>
      <div className="row">
        <label>{t("trends.dateRange")}
          <select value={preset} onChange={e => setPreset(e.target.value)}>
            {PRESETS.map(p => <option key={p.value} value={p.value}>{t(p.label)}</option>)}
          </select>
        </label>
        {/* A metric can be recorded in more than one unit (kg / lb); chart one at a time. */}
        {series.filter(s => s.units.length > 1).map(s => (
          <label key={s.metric}>{t("trends.unitFor", { name: s.name })}
            <select value={s.unit} onChange={e => setUnits(u => ({ ...u, [s.metric]: e.target.value }))}>
              {s.units.map(u => <option key={u}>{u}</option>)}
            </select>
          </label>
        ))}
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

/** Blood pressure stats as "systolic/diastolic", counting each pair of readings once. */
function bpCells(sys, dia, rows) {
  const unit = (sys || dia).unit;
  const a = sys && summarize(sys.points), b = dia && summarize(dia.points);
  const both = (k, f = v => v) => `${formatBp(a && f(a[k]), b && f(b[k]))} ${unit}`;
  const pairs = combineBp(rows.filter(r => isBpPart(r.metric) && r.unit === unit));
  return [pairs.length, both("latest"), both("min"), both("max"), both("avg", Math.round), pairs.filter(p => p.flag_reason).length];
}

/** Count, latest, min, max, average and flagged: tiles for one metric, a table for several. */
function ChartStats({ series, rows }) {
  const { t } = useI18n();
  const columns = ["statReadings", "statLatest", "statMin", "statMax", "statAverage", "statFlagged"];
  const cells = (s, st = summarize(s.points)) =>
    [st.count, `${st.latest} ${s.unit}`, `${st.min} ${s.unit}`, `${st.max} ${s.unit}`, `${st.avg} ${s.unit}`, st.flagged];

  // One stats row per picked item; systolic + diastolic share the blood pressure row.
  const items = [];
  for (const s of series) {
    if (!isBpPart(s.metric)) { items.push({ key: s.metric, name: s.name, color: s.color, values: cells(s) }); continue; }
    if (items.some(i => i.key === BP)) continue;
    const sys = series.find(x => x.metric === BP_SYS), dia = series.find(x => x.metric === BP_DIA);
    items.push({ key: BP, name: metricLabel(BP), color: s.color, values: bpCells(sys, dia, rows) });
  }

  if (items.length === 1) {
    const { values } = items[0];
    return (
      <div className="stats">
        {columns.map((c, i) => <div key={c}>{t("trends." + c)}<strong>{values[i]}</strong></div>)}
      </div>
    );
  }
  return (
    <div className="chart-stats">
      <table>
        <thead>
          <tr>
            <th scope="col">{t("common.metric")}</th>
            {columns.map(c => <th key={c} scope="col">{t("trends." + c)}</th>)}
          </tr>
        </thead>
        <tbody>
          {items.map(s => (
            <tr key={s.key}>
              <th scope="row"><i className="swatch" style={{ background: s.color }} aria-hidden="true" />{s.name}</th>
              {s.values.map((v, i) => <td key={columns[i]}>{v}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
