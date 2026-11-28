import { useEffect, useState } from "react";
import { ApiErrorMessage } from "./Message.jsx";
import { locale, useI18n } from "../lib/i18n.js";

const ICONS = { good: "✓", info: "ℹ", caution: "⚠", doctor: "⚕" };

/** Insights from GET /insights: weight trend, BMI, resting heart rate, blood pressure,
 *  and a reminder when no readings were added for a while. Most important first. */
export default function InsightsCard({ api, onNavigate }) {
  const { t } = useI18n();
  const [insights, setInsights] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    api("/insights")
      .then(data => alive && setInsights(data))
      .catch(err => alive && setError(err));
    return () => { alive = false; };
  }, [api]);

  // Numbers in the reader's format (1,4 kg in French, etc.)
  const fmt = params => Object.fromEntries(
    Object.entries(params || {}).map(([k, v]) => [k, typeof v === "number" ? v.toLocaleString(locale()) : v])
  );

  return (
    <section className="insights" aria-labelledby="insights-title">
      <h3 id="insights-title">{t("insight.title")}</h3>
      {error && <ApiErrorMessage error={error} />}
      {!error && !insights && <p className="hint">{t("common.loading")}</p>}
      {insights && (
        <ul>
          {insights.map(i => (
            <li key={i.type} className={`insight insight-${i.severity}`}>
              <span className="insight-icon" aria-hidden="true">{ICONS[i.severity] || "ℹ"}</span>
              <div>
                <div className="insight-head">
                  <strong>{t(`insight.type.${i.type}`)}</strong>
                  <span className="insight-badge">{t(`insight.severity.${i.severity}`)}</span>
                </div>
                <p>{t(i.key, fmt(i.params))}</p>
                {i.type === "profile" && onNavigate && (
                  <button type="button" className="link-button" data-html2canvas-ignore="true"
                          onClick={() => onNavigate("profile")}>{t("profile.setUp")}</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="hint insight-disclaimer">{t("insight.disclaimer")}</p>
    </section>
  );
}
