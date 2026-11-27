import { useState } from "react";
import Message, { ApiErrorMessage } from "../components/Message.jsx";
import { useI18n } from "../lib/i18n.js";
import { chunk, historyReadings, latestReadings } from "../lib/sampleData.js";

const SCALE_DAYS = 365;   // weight, BMI, body fat: one year of daily weigh-ins
const VITALS_DAYS = 30;   // blood pressure + watch metrics: last 30 days

/** IMP-1: push device readings to the backend (simulated devices). */
export default function DeviceSync({ api, onNavigate }) {
  const { t, tn } = useI18n();
  const [busy, setBusy] = useState(null);          // null | "latest" | "history"
  const [progress, setProgress] = useState(null);  // {i, n} while loading history
  const [result, setResult] = useState(null);      // {kind, synced, flagged}
  const [error, setError] = useState(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  async function syncLatest() {
    setBusy("latest");
    setResult(null);
    setError(null);
    try {
      const res = await api("/measurements/sync-device", { method: "POST", json: latestReadings() });
      setResult({ kind: "latest", synced: res.synced, flagged: res.flagged ?? 0 });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  // History is too big for one request (backend limit: 500), so send it in batches.
  async function loadHistory() {
    setBusy("history");
    setResult(null);
    setError(null);
    const batches = chunk(historyReadings({ scaleDays: SCALE_DAYS, vitalsDays: VITALS_DAYS }));
    let synced = 0, flagged = 0;
    try {
      for (let i = 0; i < batches.length; i++) {
        setProgress({ i: i + 1, n: batches.length });
        const res = await api("/measurements/sync-device", { method: "POST", json: batches[i] });
        synced += res.synced;
        flagged += res.flagged ?? 0;
      }
      setHistoryLoaded(true);
      setResult({ kind: "history", synced, flagged });
    } catch (err) {
      setError(err);
      if (synced) setResult({ kind: "partial", synced, flagged });   // some batches got saved
    } finally {
      setBusy(null);
      setProgress(null);
    }
  }

  return (
    <div className="card">
      <h3>{t("sync.title")}</h3>
      <p className="hint">{t("sync.intro")}</p>
      <button type="button" disabled={busy !== null} onClick={syncLatest}>
        {busy === "latest" ? t("sync.syncing") : t("sync.button")}
      </button>

      <p className="hint">{t("sync.demoIntro", { days: VITALS_DAYS })}</p>
      <button
        type="button"
        className="btn-secondary"
        disabled={busy !== null || historyLoaded}
        onClick={loadHistory}
      >
        {busy === "history"
          ? (progress ? t("sync.loadingBatch", progress) : t("common.loading"))
          : historyLoaded ? t("sync.historyLoaded") : t("sync.loadHistory")}
      </button>

      <div role="status" aria-live="polite">
        {result && (
          <Message kind={result.kind === "partial" ? "warn" : "ok"}>
            <strong>
              {t(result.kind === "latest" ? "sync.synced" : "sync.loaded", { readings: tn("unit.reading", result.synced) })}
            </strong>{" "}
            {result.kind === "latest" && t("sync.fromDevices") && t("sync.fromDevices") + " "}
            {result.kind === "history" && t("sync.ofHistory") + " "}
            {result.kind === "partial" && t("sync.partial") + " "}
            {result.flagged > 0 && <span className="flag">{t("sync.flagged", { n: result.flagged })} </span>}
            <button
              type="button"
              className="link-button"
              onClick={() => onNavigate(result.kind === "latest" ? "summary" : "trends")}
            >
              {result.kind === "latest" ? t("sync.viewDashboard") : t("sync.viewTrends")}
            </button>
          </Message>
        )}
        <ApiErrorMessage error={error} />
      </div>
    </div>
  );
}
