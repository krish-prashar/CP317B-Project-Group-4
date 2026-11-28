import { useCallback, useEffect, useMemo, useState } from "react";
import Brand from "./components/Brand.jsx";
import { makeApi } from "./lib/api.js";
import { useI18n } from "./lib/i18n.js";
import { clearSession, loadSession, saveSession } from "./lib/session.js";
import { useIdleTimeout } from "./hooks/useIdleTimeout.js";
import { useRules } from "./hooks/useRules.js";
import SignIn from "./pages/SignIn.jsx";
import Summary from "./pages/Summary.jsx";
import AddMeasurement from "./pages/AddMeasurement.jsx";
import DeviceSync from "./pages/DeviceSync.jsx";
import History from "./pages/History.jsx";
import Trends from "./pages/Trends.jsx";
import Profile from "./pages/Profile.jsx";

// label = translation key (see lib/i18n.js)
const VIEWS = [
  { id: "summary", label: "nav.summary", Page: Summary },
  { id: "add",     label: "nav.add",     Page: AddMeasurement },
  { id: "sync",    label: "nav.sync",    Page: DeviceSync },
  { id: "history", label: "nav.history", Page: History },
  { id: "trends",  label: "nav.trends",  Page: Trends },
  { id: "profile", label: "nav.profile", Page: Profile },
];

export default function App() {
  const { t } = useI18n();
  const [session, setSession] = useState(loadSession);   // {token, email, username} or null
  const [notice, setNotice] = useState("");              // translation key, shown on the sign-in screen
  const [view, setView] = useState("summary");
  const [toast, setToast] = useState("");
  const { rules, metrics } = useRules();

  const signIn = useCallback((token, email, username) => {
    saveSession({ token, email, username });
    setSession({ token, email, username });
    setNotice("");
    setView("summary");
  }, []);

  const signOut = useCallback(reason => {
    clearSession();
    setSession(null);
    setNotice(typeof reason === "string" ? reason : "");
  }, []);

  const token = session?.token;
  const api = useMemo(
    () => makeApi(token, () => signOut("notice.expired")),
    [token, signOut]
  );

  const onIdle = useCallback(() => signOut("notice.idle"), [signOut]);
  const onActivity = useCallback(() => session && saveSession(session), [session]);
  useIdleTimeout(Boolean(session), onIdle, onActivity);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!session) {
    return (
      <>
        <Brand />
        <SignIn api={api} notice={notice && t(notice)} onSignedIn={signIn} />
      </>
    );
  }

  const { Page } = VIEWS.find(v => v.id === view);
  return (
    <>
      <Brand />
      <div className="app">
        <div className="app-header">
          <h2>{t("app.welcome", { name: session.username || session.email })}</h2>
          <button type="button" className="btn-danger" onClick={() => signOut()}>{t("app.signOut")}</button>
        </div>

        <nav>
          {VIEWS.map(v => (
            <button
              key={v.id}
              type="button"
              aria-current={v.id === view ? "page" : undefined}
              onClick={() => setView(v.id)}
            >
              {t(v.label)}
            </button>
          ))}
        </nav>

        <Page
          api={api}
          rules={rules}
          metrics={metrics}
          user={session.email}
          onNavigate={setView}
          onToast={setToast}
        />

        {toast && <div className="toast"><div className="msg ok">{toast}</div></div>}
      </div>
    </>
  );
}
