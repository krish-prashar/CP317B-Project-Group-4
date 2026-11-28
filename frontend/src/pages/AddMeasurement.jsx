import { useState } from "react";
import Message, { ApiErrorMessage } from "../components/Message.jsx";
import { metricLabel, toDateTimeInput } from "../lib/format.js";
import { useI18n } from "../lib/i18n.js";
import { checkReading } from "../lib/validation.js";
import { BP, BP_DIA, BP_SYS, mergeBpKeys } from "../lib/bloodPressure.js";

/** MET-1 + Data Validation: add a reading; warn before saving out-of-range values.
 *  Blood pressure is entered as one item (systolic + diastolic) and saved as two readings. */
export default function AddMeasurement({ api, rules, metrics, onNavigate, onToast }) {
  const { t } = useI18n();
  const hasBp = Boolean(metrics[BP_SYS] && metrics[BP_DIA]);
  const options = mergeBpKeys(Object.keys(metrics)).filter(k => k !== BP || hasBp);
  const firstMetric = options[0];
  const unitsOf = k => (k === BP ? metrics[BP_SYS] : metrics[k]).units;
  const [metric, setMetric] = useState(firstMetric);
  const [unit, setUnit] = useState(unitsOf(firstMetric)[0]);
  const [value, setValue] = useState("");
  const [dia, setDia] = useState("");              // diastolic, when the metric is blood pressure
  const [when, setWhen] = useState(() => toDateTimeInput());
  const [problems, setProblems] = useState([]);
  const [pending, setPending] = useState(null);   // {row, warning} waiting for confirmation
  const [apiError, setApiError] = useState(null);
  const [busy, setBusy] = useState(false);

  // The metric list can change once the rules load; keep the selection valid.
  const currentMetric = options.includes(metric) ? metric : firstMetric;
  const isBp = currentMetric === BP;
  const units = unitsOf(currentMetric);
  const currentUnit = units.includes(unit) ? unit : units[0];
  const normal = rules[isBp ? BP_SYS : currentMetric]?.units[currentUnit]?.normal;
  const normalDia = isBp ? rules[BP_DIA]?.units[currentUnit]?.normal : null;

  function clearMessages() { setProblems([]); setPending(null); setApiError(null); }

  function changeMetric(e) {
    setMetric(e.target.value);
    setUnit(unitsOf(e.target.value)[0]);
    clearMessages();
  }

  function submit(e) {
    e.preventDefault();
    clearMessages();
    // One value normally; two (systolic, diastolic) for blood pressure.
    const parts = isBp ? [[BP_SYS, value], [BP_DIA, dia]] : [[currentMetric, value]];
    const found = [];
    const numbers = parts.map(([, v]) => {
      const raw = v.trim(), n = Number(raw);
      if (!raw) found.push(isBp ? t("add.errBp") : t("add.errValue"));
      else if (!Number.isFinite(n) || n <= 0) found.push(t("add.errPositive"));
      return n;
    });
    if (!currentUnit) found.push(t("add.errUnit"));
    if (!when) found.push(t("add.errDate"));
    else if (new Date(when) > new Date()) found.push(t("add.errFuture"));

    const checks = found.length ? [] : parts.map(([m], i) => checkReading(rules, m, numbers[i], currentUnit));
    checks.forEach(c => c.error && found.push(c.error));
    if (found.length) { setProblems([...new Set(found)]); return; }

    const timestamp = new Date(when).toISOString();
    const rows = parts.map(([m], i) => ({ metric: m, value: numbers[i], unit: currentUnit, timestamp }));
    const warning = checks.map(c => c.warning).filter(Boolean).join(" ");
    if (warning) setPending({ rows, warning });  // ask first
    else save(rows);
  }

  async function save(rows) {
    setBusy(true);
    try {
      // Blood pressure: both halves in one request, so they are saved together or not at all.
      const saved = rows.length > 1
        ? await api("/measurements/sync-device", { method: "POST", json: rows })
        : await api("/measurements", { method: "POST", json: rows[0] });
      const flagged = rows.length > 1 ? (saved.flagged ?? 0) > 0 : Boolean(saved.flag_reason);
      onToast(flagged ? t("add.savedFlagged") : t("add.saved"));
      onNavigate("history");
    } catch (err) {
      setPending(null);
      setApiError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h3>{t("add.title")}</h3>
      <div role="alert">
        {problems.length > 0 && (
          <Message kind="err">
            <strong>{t("add.notSaved")}</strong>
            <ul>{problems.map(p => <li key={p}>{p}</li>)}</ul>
          </Message>
        )}
        {pending && (
          <Message kind="warn">
            <strong>{t("add.confirm")}</strong> {pending.warning} {t("add.confirmNote")}
            <div className="btn-row" style={{ marginTop: 10 }}>
              <button type="button" disabled={busy} onClick={() => save(pending.rows)}>{t("add.saveAndFlag")}</button>
              <button type="button" className="btn-secondary" onClick={() => setPending(null)}>{t("add.editValue")}</button>
            </div>
          </Message>
        )}
        <ApiErrorMessage error={apiError} />
      </div>

      <form onSubmit={submit} noValidate>
        <label className="field-label" htmlFor="measurement-metric">{t("common.metric")}</label>
        <select id="measurement-metric" aria-label={t("common.metric")} value={currentMetric} onChange={changeMetric}>
          {options.map(k => <option key={k} value={k}>{metricLabel(k, metrics)}</option>)}
        </select>
        {isBp ? (
          <div className="row">
            <label className="field-label" htmlFor="measurement-sys">{t("bp.systolic")}
              <input id="measurement-sys" type="number" step="any" aria-label={t("bp.systolic")} placeholder="120"
                     value={value} onChange={e => { setValue(e.target.value); setPending(null); }} />
            </label>
            <span className="bp-slash" aria-hidden="true">/</span>
            <label className="field-label" htmlFor="measurement-dia">{t("bp.diastolic")}
              <input id="measurement-dia" type="number" step="any" aria-label={t("bp.diastolic")} placeholder="80"
                     value={dia} onChange={e => { setDia(e.target.value); setPending(null); }} />
            </label>
          </div>
        ) : (
          <>
            <label className="field-label" htmlFor="measurement-value">{t("common.value")}</label>
            <input id="measurement-value"
              type="number"
              step="any"
              aria-label={t("common.value")}
              placeholder={t("common.value")}
              value={value}
              onChange={e => { setValue(e.target.value); setPending(null); }}
            />
          </>
        )}
        <label className="field-label" htmlFor="measurement-unit">{t("common.unit")}</label>
        <select id="measurement-unit" aria-label={t("common.unit")} value={currentUnit} onChange={e => { setUnit(e.target.value); setPending(null); }}>
          {units.map(u => <option key={u}>{u}</option>)}
        </select>
        {normal && !isBp && <p className="hint" style={{ marginTop: -5 }}>{t("add.normalRange", { lo: normal[0], hi: normal[1], unit: currentUnit })}</p>}
        {isBp && normal && normalDia && (
          <p className="hint" style={{ marginTop: -5 }}>
            {t("add.normalRangeBp", { slo: normal[0], shi: normal[1], dlo: normalDia[0], dhi: normalDia[1], unit: currentUnit })}
          </p>
        )}
        <label className="field-label" htmlFor="measurement-time">{t("common.dateTime")}</label>
        <input id="measurement-time" type="datetime-local" aria-label={t("common.dateTime")} value={when} onChange={e => setWhen(e.target.value)} />
        <button type="submit" disabled={busy}>{t("add.save")}</button>
      </form>
    </div>
  );
}
