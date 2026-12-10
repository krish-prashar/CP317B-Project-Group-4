import { useCallback, useEffect, useRef, useState } from "react";
import Message, { ApiErrorMessage } from "./Message.jsx";
import { fmtDate } from "../lib/format.js";
import { useI18n } from "../lib/i18n.js";

const PROVIDER = "withings";

/** ?withings=connected|denied|error, added by the backend when Withings sends the user back. */
const readReturnStatus = () => new URLSearchParams(window.location.search).get(PROVIDER);

/** Remove that parameter from the address bar, so a page refresh doesn't repeat the message. */
function clearReturnStatus() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has(PROVIDER)) return;
  params.delete(PROVIDER);
  const query = params.toString();
  window.history.replaceState(null, "", window.location.pathname + (query ? `?${query}` : "") + window.location.hash);
}

/** Connect a real Withings account (cloud OAuth) and pull its readings into HealthTrack. */
export default function WithingsCard({ api, onNavigate }) {
  const { t, tn } = useI18n();
  const [device, setDevice] = useState(null);       // {configured, connected, connected_at, last_sync_at}
  const [busy, setBusy] = useState(null);           // null | "connect" | "sync" | "disconnect"
  const [returned] = useState(readReturnStatus);    // outcome after coming back from Withings
  const autoSynced = useRef(false);                 // the automatic first sync runs only once
  const [result, setResult] = useState(null);       // last sync summary
  const [error, setError] = useState(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const load = useCallback(async () => {
    const list = await api("/devices");
    const d = list.find(x => x.provider === PROVIDER) || { configured: false, connected: false };
    setDevice(d);
    return d;
  }, [api]);

  const sync = useCallback(async () => {
    setBusy("sync");
    setError(null);
    setResult(null);
    try {
      setResult(await api(`/devices/${PROVIDER}/sync`, { method: "POST" }));
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }, [api, load]);

  // Load the status; right after connecting, import the readings straight away.
  useEffect(() => {
    clearReturnStatus();
    let alive = true;
    load()
      .then(d => {
        if (alive && returned === "connected" && d.connected && !autoSynced.current) {
          autoSynced.current = true;
          sync();
        }
      })
      .catch(err => alive && setError(err));
    return () => { alive = false; };
  }, [load, sync, returned]);

  async function connect(demo) {
    setBusy("connect");
    setError(null);
    try {
      const { url } = await api(`/devices/${PROVIDER}/connect?return_to=${encodeURIComponent(window.location.origin)}&demo=${demo}`);
      window.location.assign(url);              // leave for the Withings sign-in page
    } catch (err) {
      setError(err);
      setBusy(null);
    }
  }

  async function disconnect() {
    if (!confirmDisconnect) { setConfirmDisconnect(true); return; }
    setBusy("disconnect");
    setError(null);
    try {
      await api(`/devices/${PROVIDER}`, { method: "DELETE" });
      setResult(null);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
      setConfirmDisconnect(false);
    }
  }

  return (
    <section className="withings-card" aria-labelledby="withings-title">
      <div className="withings-head">
        <h3 id="withings-title">Withings</h3>
        {device && (
          <span className={`device-badge ${device.connected ? "on" : ""}`}>
            {device.connected ? t("withings.connected") : t("withings.notConnected")}
          </span>
        )}
      </div>
      <p className="hint">{t("withings.intro")}</p>

      {!device && !error && <p className="hint">{t("common.loading")}</p>}

      {device && !device.configured && <Message kind="warn">{t("withings.notConfigured")}</Message>}

      {device?.configured && !device.connected && (
        <div className="btn-row">
          <button type="button" disabled={busy !== null} onClick={() => connect(false)}>
            {busy === "connect" ? t("common.loading") : t("withings.connect")}
          </button>
          <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => connect(true)}>
            {t("withings.connectDemo")}
          </button>
        </div>
      )}

      {device?.connected && (
        <>
          <p className="hint">
            {t("withings.connectedSince", { date: fmtDate(device.connected_at) })}
            {" · "}
            {device.last_sync_at ? t("withings.lastSync", { date: fmtDate(device.last_sync_at) }) : t("withings.neverSynced")}
          </p>
          <div className="btn-row">
            <button type="button" disabled={busy !== null} onClick={sync}>
              {busy === "sync" ? t("sync.syncing") : t("withings.syncNow")}
            </button>
            <button type="button" className="btn-secondary" disabled={busy !== null} onClick={disconnect}>
              {confirmDisconnect ? t("withings.confirmDisconnect") : t("withings.disconnect")}
            </button>
          </div>
        </>
      )}

      <div role="status" aria-live="polite">
        {returned === "denied" && <Message kind="warn">{t("withings.denied")}</Message>}
        {returned === "error" && <Message kind="err">{t("withings.error")}</Message>}
        {returned === "connected" && !result && !error && <Message kind="ok">{t("withings.justConnected")}</Message>}
        {result && (
          <Message kind="ok">
            <strong>{t("withings.imported", { readings: tn("unit.reading", result.synced) })}</strong>{" "}
            {result.skipped > 0 && t("withings.skipped", { n: result.skipped }) + " "}
            {result.flagged > 0 && <span className="flag">{t("sync.flagged", { n: result.flagged })} </span>}
            {result.synced > 0 && (
              <button type="button" className="link-button" onClick={() => onNavigate("summary")}>{t("sync.viewDashboard")}</button>
            )}
          </Message>
        )}
        <ApiErrorMessage error={error} />
      </div>
    </section>
  );
}
