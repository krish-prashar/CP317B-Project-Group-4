import { useCallback, useEffect, useRef, useState } from "react";
import Message, { ApiErrorMessage } from "./Message.jsx";
import { fmtDate } from "../lib/format.js";
import { useI18n } from "../lib/i18n.js";

/** Brands the backend supports (providers/<brand>.py). demo: the brand has a demo account. */
export const BRANDS = {
  withings: { name: "Withings", demo: true },
  polar: { name: "Polar", demo: false },
  google: { name: "Fitbit / Pixel Watch", demo: false },
};

/** After signing in, the backend sends the user back with ?<brand>=connected|denied|error. */
export function readReturnStatus() {
  const params = new URLSearchParams(window.location.search);
  const provider = Object.keys(BRANDS).find(p => params.has(p));
  return provider ? { provider, outcome: params.get(provider) } : null;
}

/** Remove that parameter from the address bar, so a page refresh doesn't repeat the message. */
function clearReturnStatus() {
  const params = new URLSearchParams(window.location.search);
  const found = Object.keys(BRANDS).filter(p => params.has(p));
  if (!found.length) return;
  found.forEach(p => params.delete(p));
  const query = params.toString();
  window.history.replaceState(null, "", window.location.pathname + (query ? `?${query}` : "") + window.location.hash);
}

/** Every brand set up on the server, each with its own Connect / Sync / Disconnect card. */
export default function ConnectedDevices({ api, onNavigate }) {
  const { t } = useI18n();
  const [list, setList] = useState(null);           // [{provider, configured, connected, ...}]
  const [error, setError] = useState(null);
  const [returned] = useState(readReturnStatus);    // {provider, outcome} after coming back from a brand

  const load = useCallback(async () => {
    try {
      setList(await api("/devices"));
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [api]);

  useEffect(() => {
    clearReturnStatus();
    load();
  }, [load]);

  if (!list) return error ? <ApiErrorMessage error={error} /> : <p className="hint">{t("common.loading")}</p>;

  const shown = list.filter(d => BRANDS[d.provider] && (d.configured || d.connected));
  if (!shown.length) return <Message kind="warn">{t("device.noneConfigured")}</Message>;

  return (
    <div className="device-cards">
      {shown.map(d => (
        <DeviceCard
          key={d.provider}
          api={api}
          device={d}
          returned={returned?.provider === d.provider ? returned.outcome : null}
          onChanged={load}
          onNavigate={onNavigate}
        />
      ))}
      <ApiErrorMessage error={error} />
    </div>
  );
}

function DeviceCard({ api, device, returned, onChanged, onNavigate }) {
  const { t, tn } = useI18n();
  const { provider } = device;
  const brand = BRANDS[provider].name;
  const [busy, setBusy] = useState(null);           // null | "connect" | "sync" | "disconnect"
  const [result, setResult] = useState(null);       // last sync summary
  const [error, setError] = useState(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const autoSynced = useRef(false);                 // the automatic first sync runs only once

  const sync = useCallback(async () => {
    setBusy("sync");
    setError(null);
    setResult(null);
    try {
      setResult(await api(`/devices/${provider}/sync`, { method: "POST" }));
    } catch (err) {
      setError(err);                                // 409 = sign-in expired: the card shows Connect again
    } finally {
      setBusy(null);
      onChanged();
    }
  }, [api, provider, onChanged]);

  // Right after connecting, import the readings straight away.
  useEffect(() => {
    if (returned === "connected" && device.connected && !autoSynced.current) {
      autoSynced.current = true;
      sync();
    }
  }, [returned, device.connected, sync]);

  async function connect(demo) {
    setBusy("connect");
    setError(null);
    try {
      const back = encodeURIComponent(window.location.origin);
      const { url } = await api(`/devices/${provider}/connect?return_to=${back}&demo=${demo}`);
      window.location.assign(url);                  // leave for the brand's sign-in page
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
      await api(`/devices/${provider}`, { method: "DELETE" });
      setResult(null);
      await onChanged();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
      setConfirmDisconnect(false);
    }
  }

  const titleId = `device-${provider}-title`;
  return (
    <section className="device-card" aria-labelledby={titleId}>
      <div className="device-head">
        <h4 id={titleId}>{brand}</h4>
        <span className={`device-badge ${device.connected ? "on" : ""}`}>
          {device.connected ? t("device.connected") : t("device.notConnected")}
        </span>
      </div>
      <p className="hint">{t(`device.intro.${provider}`)}</p>

      {!device.configured && <Message kind="warn">{t("device.notConfigured", { brand })}</Message>}

      {device.configured && !device.connected && (
        <div className="btn-row">
          <button type="button" disabled={busy !== null} onClick={() => connect(false)}>
            {busy === "connect" ? t("common.loading") : t("device.connect", { brand })}
          </button>
          {BRANDS[provider].demo && (
            <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => connect(true)}>
              {t("device.connectDemo")}
            </button>
          )}
        </div>
      )}

      {device.connected && (
        <>
          <p className="hint">
            {t("device.connectedSince", { date: fmtDate(device.connected_at) })}
            {" · "}
            {device.last_sync_at ? t("device.lastSync", { date: fmtDate(device.last_sync_at) }) : t("device.neverSynced")}
          </p>
          <div className="btn-row">
            <button type="button" disabled={busy !== null || !device.configured} onClick={sync}>
              {busy === "sync" ? t("sync.syncing") : t("device.syncNow")}
            </button>
            <button type="button" className="btn-secondary" disabled={busy !== null} onClick={disconnect}>
              {confirmDisconnect ? t("device.confirmDisconnect") : t("device.disconnect")}
            </button>
          </div>
        </>
      )}

      <div role="status" aria-live="polite">
        {returned === "denied" && <Message kind="warn">{t("device.denied", { brand })}</Message>}
        {returned === "error" && <Message kind="err">{t("device.error", { brand })}</Message>}
        {returned === "connected" && !result && !error && <Message kind="ok">{t("device.justConnected", { brand })}</Message>}
        {result && (
          <Message kind="ok">
            <strong>{t("device.imported", { readings: tn("unit.reading", result.synced), brand })}</strong>{" "}
            {result.skipped > 0 && t("device.skipped", { n: result.skipped }) + " "}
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
