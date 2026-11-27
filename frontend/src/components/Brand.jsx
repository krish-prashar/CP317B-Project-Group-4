import LanguageSwitcher from "./LanguageSwitcher.jsx";
import { useI18n } from "../lib/i18n.js";

/** Brand mark, top-left on every screen, so staff can tell they are on the right system.
 *  The language menu sits on the right, so it is available on the sign-in screen too. */
export default function Brand() {
  const { t } = useI18n();
  return (
    <header className="brand" aria-label={t("app.name")}>
      <span className="logo" aria-hidden="true">+</span>
      <span>{t("app.name")}</span>
      <small>&middot; HealthTrack</small>
      <LanguageSwitcher />
    </header>
  );
}
