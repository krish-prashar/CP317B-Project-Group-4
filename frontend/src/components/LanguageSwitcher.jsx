import { LANGS, useI18n } from "../lib/i18n.js";

/** Language menu (English / Français / 中文). The choice is remembered on this computer. */
export default function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n();
  return (
    <label className="lang-switcher">
      <span className="sr-only">{t("app.language")}</span>
      <span aria-hidden="true">🌐</span>
      <select value={lang} onChange={e => setLang(e.target.value)} aria-label={t("app.language")}>
        {LANGS.map(l => (
          <option key={l.code} value={l.code} lang={l.locale}>{l.label}</option>
        ))}
      </select>
    </label>
  );
}
