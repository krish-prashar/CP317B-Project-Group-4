import { locale, metricName } from "./i18n.js";

export const DAY_MS = 864e5;

// The backend may return times without a timezone; they are UTC, so mark them.
export const asDate = iso =>
  iso instanceof Date ? iso : new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "Z");

export const fmtDate = iso =>
  asDate(iso).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" });

/** Date only, in the current language. */
export const fmtDay = d => asDate(d).toLocaleDateString(locale(), { dateStyle: "medium" });

const shiftToLocal = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4);

/** Value for <input type="datetime-local"> (YYYY-MM-DDTHH:mm, local time). */
export const toDateTimeInput = (d = new Date()) => shiftToLocal(d).toISOString().slice(0, 16);

/** Value for <input type="date"> (YYYY-MM-DD, local time). */
export const toDateInput = (d = new Date()) => shiftToLocal(d).toISOString().slice(0, 10);

/** "heart_rate" -> name in the current language, else the label from the rules, else "Heart rate". */
export const metricLabel = (key, metrics = {}) =>
  metricName(key) || metrics[key]?.label || key.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());

/** ["weight", "BMI"] -> "weight and BMI" / "weight et BMI" / "weight和BMI", in the current language. */
export const fmtList = items => new Intl.ListFormat(locale(), { type: "conjunction" }).format(items);

export const plural =(n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
