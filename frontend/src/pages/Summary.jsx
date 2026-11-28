import { useRef, useState } from "react";
import html2canvas from "html2canvas";                                   // SHARE-1
import Message, { ApiErrorMessage, FlagBadge } from "../components/Message.jsx";
import InsightsCard from "../components/InsightsCard.jsx";
import { useMeasurements } from "../hooks/useMeasurements.js";
import { asDate, fmtDate, fmtDay, metricLabel, toDateInput } from "../lib/format.js";
import { translateFlag, useI18n } from "../lib/i18n.js";
import { BP, bpFlagText, combineBp, isBpPart, mergeBpKeys } from "../lib/bloodPressure.js";
import { readPref, writePref } from "../lib/session.js";

const DEFAULT_SHOWN = ["weight", "bmi", "body_fat", "heart_rate"];

/** UI-1: latest reading for each chosen metric.
 *  SHARE-1: export the summary as a PNG image. */
export default function Summary({ api, metrics, user, onNavigate, onToast }) {
  const { t } = useI18n();
  const { data, error, loading } = useMeasurements(api);
  const prefKey = "ht_prefs_" + user;
  const [shown, setShown] = useState(() => readPref(prefKey, DEFAULT_SHOWN));
  const [exporting, setExporting] = useState(false);   // SHARE-1
  const [exportError, setExportError] = useState("");  // SHARE-1
  const exportRef = useRef(null);                      // SHARE-1: the area that becomes the image

  // Readings arrive newest first, so the first one per metric is the latest.
  // Systolic + diastolic readings taken together are merged into one "blood_pressure" row.
  const latest = {};
  for (const m of combineBp(data)) if (!latest[m.metric]) latest[m.metric] = m;

  // Known metrics first, then any other metric that exists in the data (e.g. from a device).
  const keys = mergeBpKeys([...new Set([...Object.keys(metrics), ...data.map(d => d.metric)])]);
  // Older saved choices may still name systolic/diastolic separately.
  const isShown = k => shown.includes(k) || (k === BP && shown.some(isBpPart));
  const visibleKeys = keys.filter(isShown);

  function toggle(key) {
    const rest = shown.filter(k => k !== key && !(key === BP && isBpPart(k)));
    const next = isShown(key) ? rest : [...rest, key];
    setShown(next);
    writePref(prefKey, next);
  }

  // SHARE-1: screenshot the summary area and download it as a PNG.
  async function exportImage() {
    if (!exportRef.current) return;
    setExporting(true);
    setExportError("");
    try {
      const canvas = await html2canvas(exportRef.current, {
        backgroundColor: "#ffffff",
        scale: Math.max(2, window.devicePixelRatio || 1),   // sharp on high-DPI screens
      });
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = `healthtrack-summary-${toDateInput()}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      onToast?.(t("summary.exported"));
    } catch (err) {
      setExportError(t("summary.exportFailed", { error: err?.message || err }));
    } finally {
      setExporting(false);
    }
  }

  let body;
  if (loading) body = <p className="hint">{t("common.loading")}</p>;
  else if (error) body = <ApiErrorMessage error={error} />;
  else if (!data.length) {
    body = (
      <div className="card empty" style={{ gridColumn: "1/-1" }}>
        <p>{t("summary.noReadings")}</p>
        <button type="button" onClick={() => onNavigate("add")}>{t("summary.addFirst")}</button>
      </div>
    );
  } else if (!visibleKeys.length) {
    body = <div className="card empty" style={{ gridColumn: "1/-1" }}>{t("summary.selectMetric")}</div>;
  } else {
    body = visibleKeys.map(k => {
      const m = latest[k];
      return (
        <div key={k} className={"metric" + (m?.flag_reason ? " flagged" : "")}>
          <div className="name">{metricLabel(k, metrics)}</div>
          {m ? (
            <>
              <div className="val">{m.value} <small>{m.unit}</small></div>
              <div className="when">{fmtDate(asDate(m.timestamp))}</div>
              {k === BP
                ? m.flags.length > 0 && <div className="flag">⚠ {bpFlagText(m, t, translateFlag)}</div>
                : <FlagBadge reason={m.flag_reason} />}
            </>
          ) : (
            <div className="when">{t("summary.noMetricReadings")}</div>
          )}
        </div>
      );
    });
  }

  const canExport = !loading && !error && data.length > 0 && visibleKeys.length > 0;

  return (
    <div className="card">
      <div className="metric-picker">
        {keys.map(k => (
          <label key={k}>
            <input type="checkbox" checked={isShown(k)} onChange={() => toggle(k)} /> {metricLabel(k, metrics)}
          </label>
        ))}
      </div>

      {/* SHARE-1 */}
      <div className="btn-row">
        <button
          type="button"
          onClick={exportImage}
          disabled={!canExport || exporting}
          aria-label={t("summary.exportAria")}
        >
          {exporting ? t("summary.exporting") : t("summary.export")}
        </button>
      </div>
      <Message kind="err">{exportError}</Message>

      {/* SHARE-1: everything inside this div ends up in the exported image */}
      <div ref={exportRef} style={{ background: "#ffffff", padding: "4px" }}>
        <h3>{t("summary.title")}</h3>
        <p className="hint">{fmtDay(new Date())}</p>
        <div className="summary-grid">{body}</div>
        {/* Insights are part of the exported image too */}
        {!loading && !error && <InsightsCard api={api} onNavigate={onNavigate} />}
      </div>
    </div>
  );
}
