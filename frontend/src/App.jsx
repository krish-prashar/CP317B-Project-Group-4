import { useCallback, useEffect, useMemo, useState } from "react";
import Brand from "./components/Brand.jsx";
import LanguageSwitcher from "./components/LanguageSwitcher.jsx";
import { useI18n } from "./lib/i18n.js";
import { makeApi } from "./lib/api.js";
import { clearSession, loadSession, saveSession } from "./lib/session.js";
import { useIdleTimeout } from "./hooks/useIdleTimeout.js";
import { useRules } from "./hooks/useRules.js";
import SignIn from "./pages/SignIn.jsx";
import Summary from "./pages/Summary.jsx";
import AddMeasurement from "./pages/AddMeasurement.jsx";
import DeviceSync from "./pages/DeviceSync.jsx";
import { readReturnStatus } from "./components/ConnectedDevices.jsx";
import History from "./pages/History.jsx";
import Trends from "./pages/Trends.jsx";
import Profile from "./pages/Profile.jsx";

const VIEWS = [
  { id: "summary", label: "nav.summary", Page: Summary },
  { id: "add", label: "nav.add", Page: AddMeasurement },
  { id: "sync", label: "nav.sync", Page: DeviceSync },
  { id: "history", label: "nav.history", Page: History },
  { id: "trends", label: "nav.trends", Page: Trends },
  { id: "profile", label: "nav.profile", Page: Profile },
];
const ICONS = {
  summary: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  add: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18 M12 8v8 M8 12h8",
  sync: "M20 8a8 8 0 0 0-14-3L3 8 M3 3v5h5 M4 16a8 8 0 0 0 14 3l3-3 M21 21v-5h-5",
  history: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18 M12 7v5l4 2",
  trends: "M3 3v18h18 M6 15l5-5 4 3 6-7",
  profile: "M12 3a4 4 0 1 0 0 8a4 4 0 0 0 0-8 M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1",
  logout: "M10 3H4v18h6 M10 12h11 M17 8l4 4-4 4",
};
function Icon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[name]} /></svg>;
}
export default function App() {
  const { t, lang } = useI18n();
  const copy = ({en:{skip:"Skip to content",workspace:"Workspace",heading:"Health data. Clearly connected.",footer:"Measurements are not a diagnosis."},fr:{skip:"Aller au contenu",workspace:"Espace de travail",heading:"Vos données de santé, en un seul endroit.",footer:"Les mesures ne constituent pas un diagnostic."},zh:{skip:"跳转到内容",workspace:"工作区",heading:"健康数据，清晰呈现。",footer:"测量结果不构成诊断。"}})[lang] || {skip:"Skip to content",workspace:"Workspace",heading:"Health data. Clearly connected.",footer:"Measurements are not a diagnosis."};
  const [session, setSession] = useState(loadSession);
  const [notice, setNotice] = useState("");
  const [view, setView] = useState(() => readReturnStatus() ? "sync" : "summary");
  const [toast, setToast] = useState("");
  const { rules, metrics } = useRules();
  const signIn = useCallback((token, email, username) => {
    saveSession({ token, email, username }); setSession({ token, email, username }); setNotice(""); setView("summary");
  }, []);
  const signOut = useCallback(reason => {
    clearSession(); setSession(null); setNotice(typeof reason === "string" ? reason : "");
  }, []);
  const token = session?.token;
  const api = useMemo(() => makeApi(token, () => signOut("notice.expired")), [token, signOut]);
  const onIdle = useCallback(() => signOut("notice.idle"), [signOut]);
  const onActivity = useCallback(() => session && saveSession(session), [session]);
  useIdleTimeout(Boolean(session), onIdle, onActivity);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  if (!session) return (
    <div className="auth-layout">
      <section className="auth-intro"><Brand /><div className="auth-story"><span className="eyebrow">HEALTHTRACK</span><h1>{copy.heading}</h1><p>{t("signin.subtitle")}</p><div className="auth-features"><span><Icon name="summary" /> {t("nav.summary")}</span><span><Icon name="trends" /> {t("nav.trends")}</span><span><Icon name="history" /> {t("nav.history")}</span></div></div><small>{t("app.name")}</small></section>
      <main className="auth-main"><div className="auth-language"><LanguageSwitcher /></div><SignIn api={api} notice={notice && t(notice)} onSignedIn={signIn} /></main>
    </div>
  );
  const { Page, label } = VIEWS.find(v => v.id === view);
  const name = session.username || session.email;
  return (
    <div className="workspace">
      <a href="#main-content" className="skip-link">{copy.skip}</a>
      <aside className="sidebar"><Brand /><div className="nav-label">{copy.workspace}</div>
        <nav aria-label={copy.workspace}>{VIEWS.map(v => <button key={v.id} type="button" aria-current={v.id === view ? "page" : undefined} onClick={() => setView(v.id)}><Icon name={v.id} /><span>{t(v.label)}</span></button>)}</nav>
        <div className="sidebar-footer"><span className="eyebrow">HEALTHTRACK</span><span>{t("app.name")}</span><button className="signout" type="button" onClick={() => signOut()}><Icon name="logout" /> {t("app.signOut")}</button></div>
      </aside>
      <div className="workspace-main">
        <header className="app-header"><div className="header-context"><strong>{copy.workspace}</strong><small>{t("app.name")}</small></div><LanguageSwitcher /><div className="account"><span className="avatar" aria-hidden="true">{name.slice(0, 2).toUpperCase()}</span><div><strong>{t("app.welcome", {name})}</strong><small>{session.email}</small></div></div></header>
        <main id="main-content" className={`app view-${view}`}>
          <div className="page-heading"><div><div className="eyebrow">HEALTHTRACK</div><h1>{t(label)}</h1></div>{view === "summary" && <button type="button" className="heading-action" onClick={() => setView("add")}><Icon name="add" /> {t("nav.add")}</button>}</div>
          <Page api={api} rules={rules} metrics={metrics} user={session.email} onNavigate={setView} onToast={setToast} />
          <footer className="workspace-footer">HealthTrack · {copy.footer}</footer>
        </main>
        {toast && <div className="toast" role="status"><div className="msg ok">{toast}</div></div>}
      </div>
    </div>
  );
}
