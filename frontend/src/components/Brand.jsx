import { useI18n } from "../lib/i18n.js";
export default function Brand() {
  const { t } = useI18n();
  return <header className="brand" aria-label={t("app.name")}>
    <span className="logo" aria-hidden="true"><svg viewBox="0 0 24 24" width="27" height="27" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12h5l3-7 4 14 3-7h5" /></svg></span>
    <span className="brand-text"><strong>HealthTrack</strong><small>{t("app.name")}</small></span>
  </header>;
}
