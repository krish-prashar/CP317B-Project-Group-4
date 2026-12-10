import { useState } from "react";
import { ApiErrorMessage } from "../components/Message.jsx";
import { BRANDS } from "../components/ConnectedDevices.jsx";
import { useMeasurements } from "../hooks/useMeasurements.js";
import { asDate, fmtDate, metricLabel } from "../lib/format.js";
import { inSentence, translateFlag, useI18n } from "../lib/i18n.js";
import { BP, BP_DIA, BP_SYS, bpFlagText, combineBp, mergeBpKeys } from "../lib/bloodPressure.js";

const ALL = "all";   // FILTER-1: value of the "All metrics" option

/** All readings, newest first, with flagged readings highlighted (Data Validation).
 *  FILTER-1: filter the history by metric. */
export default function History({ api, metrics, onNavigate }) {
  const { t, tn } = useI18n();
  const [metricFilter, setMetricFilter] = useState(ALL);   // FILTER-1
  // FILTER-1: the backend does the filtering (GET /measurements?metric=weight), so a
  // metric's full history shows even when the account has thousands of readings.
  // Blood pressure is stored as two metrics, so that filter fetches both and pairs them up.
  const isBp = metricFilter === BP;
  const main = useMeasurements(api, metricFilter === ALL ? {} : { metric: isBp ? BP_SYS : metricFilter });
  const dia = useMeasurements(api, isBp ? { metric: BP_DIA } : null);
  const raw = isBp
    ? [...main.data, ...dia.data].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    : main.data;
  const data = combineBp(raw);   // systolic + diastolic taken together -> one "123/78" row
  const error = main.error || dia.error;
  const loading = main.loading || dia.loading;
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  const flaggedCount = data.filter(r => r.flag_reason).length;
  const rows = flaggedOnly ? data.filter(r => r.flag_reason) : data;
  const filterName = metricFilter === ALL ? "" : inSentence(metricLabel(metricFilter, metrics));

  let body;
  if (loading) body = <p className="hint">{t("common.loading")}</p>;
  else if (error) body = <ApiErrorMessage error={error} />;
  else if (!data.length && metricFilter !== ALL) {
    body = <div className="empty">{t("history.noMetricReadings", { metric: filterName })}</div>;   // FILTER-1
  } else if (!data.length) {
    body = (
      <div className="empty">
        {t("history.noReadings")}{" "}
        <button type="button" className="link-button" onClick={() => onNavigate("add")}>{t("history.addOne")}</button> {t("history.orSync")}
      </div>
    );
  } else {
    body = (
      <>
        <p className="hint">
          {filterName ? tn("history.countMetric", data.length, { metric: filterName }) : tn("history.count", data.length)}{" "}
          {flaggedCount
            ? <span className="flag">⚠ {tn("history.flagged", flaggedCount)}</span>
            : t("history.noFlagged")}
        </p>
        {rows.length > 0 && (
          <table>
            <thead>
              <tr><th>{t("common.dateTime")}</th><th>{t("common.metric")}</th><th>{t("common.value")}</th><th>{t("common.unit")}</th><th>{t("common.flag")}</th></tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className={r.flag_reason ? "flagged" : undefined}>
                  <td>{fmtDate(asDate(r.timestamp))}</td>
                  <td>
                    {metricLabel(r.metric, metrics)}
                    {r.source && BRANDS[r.source] && <small className="source-tag">{BRANDS[r.source].name}</small>}
                  </td>
                  <td>{r.value}</td>
                  <td>{r.unit}</td>
                  <td>{r.flag_reason && <span className="flag">⚠ {r.metric === BP ? bpFlagText(r, t, translateFlag) : translateFlag(r.flag_reason)}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </>
    );
  }

  return (
    <div className="card">
      <h3>{t("history.title")}</h3>
      {/* FILTER-1: filter by metric */}
      <div className="row">
        <label>{t("common.filterByMetric")}
          <select
            value={metricFilter}
            onChange={e => setMetricFilter(e.target.value)}
            aria-label={t("history.filterAria")}
          >
            <option value={ALL}>{t("common.allMetrics")}</option>
            {mergeBpKeys(Object.keys(metrics)).map(k => <option key={k} value={k}>{metricLabel(k, metrics)}</option>)}
          </select>
        </label>
      </div>
      <label className="inline">
        <input type="checkbox" checked={flaggedOnly} onChange={e => setFlaggedOnly(e.target.checked)} /> {t("history.flaggedOnly")}
      </label>
      {body}
    </div>
  );
}
