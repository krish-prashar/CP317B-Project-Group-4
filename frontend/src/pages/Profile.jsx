import { useEffect, useState } from "react";
import Message, { ApiErrorMessage } from "../components/Message.jsx";
import { useI18n } from "../lib/i18n.js";

const CM_PER_INCH = 2.54;
const toFtIn = cm => {
  const totalIn = Math.round(cm / CM_PER_INCH);
  return { ft: String(Math.floor(totalIn / 12)), inch: String(totalIn % 12) };
};

/** Height, age and sex, used to personalise the insights on Daily Summary
 *  (BMI from height, healthy weight range, daily calories, body-fat ranges). */
export default function Profile({ api, onNavigate, onToast }) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [unit, setUnit] = useState("cm");                 // "cm" | "ftin"
  const [form, setForm] = useState({ cm: "", ft: "", inch: "", age: "", sex: "" });
  const [problems, setProblems] = useState([]);
  const [saveError, setSaveError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api("/profile")
      .then(p => {
        if (!alive) return;
        const cm = p.height_cm ? String(Math.round(p.height_cm * 10) / 10) : "";
        setForm({ cm, ...(p.height_cm ? toFtIn(p.height_cm) : { ft: "", inch: "" }),
                  age: p.age != null ? String(p.age) : "", sex: p.sex || "" });
      })
      .catch(err => alive && setLoadError(err))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [api]);

  const set = field => e => setForm(f => ({ ...f, [field]: e.target.value }));

  // Keep both height boxes in sync when switching units.
  function switchUnit(next) {
    if (next === unit) return;
    setForm(f => {
      if (next === "ftin" && f.cm) return { ...f, ...toFtIn(Number(f.cm)) };
      if (next === "cm" && (f.ft || f.inch)) {
        const cm = (Number(f.ft || 0) * 12 + Number(f.inch || 0)) * CM_PER_INCH;
        return { ...f, cm: cm ? String(Math.round(cm)) : "" };
      }
      return f;
    });
    setUnit(next);
  }

  function heightCm() {
    if (unit === "cm") return form.cm.trim() ? Number(form.cm) : null;
    if (!form.ft.trim() && !form.inch.trim()) return null;
    return Math.round((Number(form.ft || 0) * 12 + Number(form.inch || 0)) * CM_PER_INCH * 10) / 10;
  }

  async function save(e) {
    e.preventDefault();
    const height = heightCm();
    const age = form.age.trim() ? Number(form.age) : null;
    const found = [];
    if (height !== null && (!Number.isFinite(height) || height < 50 || height > 250)) found.push(t("profile.errHeight"));
    if (age !== null && (!Number.isInteger(age) || age < 2 || age > 120)) found.push(t("profile.errAge"));
    setProblems(found);
    if (found.length) return;

    setBusy(true);
    setSaveError(null);
    try {
      await api("/profile", { method: "PUT", json: { height_cm: height, age, sex: form.sex || null } });
      onToast(t("profile.saved"));
      onNavigate("summary");
    } catch (err) {
      setSaveError(err);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="card"><p className="hint">{t("common.loading")}</p></div>;
  if (loadError) return <div className="card"><ApiErrorMessage error={loadError} /></div>;

  return (
    <div className="card">
      <h3>{t("profile.title")}</h3>
      <p className="hint">{t("profile.intro")}</p>

      {problems.length > 0 && (
        <Message kind="err"><ul>{problems.map(p => <li key={p}>{p}</li>)}</ul></Message>
      )}
      <ApiErrorMessage error={saveError} />

      <form onSubmit={save} noValidate>
        {/* Height, in cm or feet + inches */}
        <fieldset className="profile-field">
          <legend>{t("profile.height")}</legend>
          <div className="tabs unit-tabs" role="tablist" aria-label={t("profile.heightUnit")}>
            <button type="button" role="tab" aria-selected={unit === "cm"} onClick={() => switchUnit("cm")}>cm</button>
            <button type="button" role="tab" aria-selected={unit === "ftin"} onClick={() => switchUnit("ftin")}>ft / in</button>
          </div>
          {unit === "cm" ? (
            <input type="number" inputMode="decimal" min="50" max="250" step="0.1"
                   aria-label={t("profile.heightCm")} placeholder={t("profile.heightCmPlaceholder")}
                   value={form.cm} onChange={set("cm")} />
          ) : (
            <div className="row">
              <label>{t("profile.feet")}
                <input type="number" inputMode="numeric" min="1" max="8" value={form.ft} onChange={set("ft")} />
              </label>
              <label>{t("profile.inches")}
                <input type="number" inputMode="numeric" min="0" max="11" value={form.inch} onChange={set("inch")} />
              </label>
            </div>
          )}
        </fieldset>

        <fieldset className="profile-field">
          <legend>{t("profile.age")}</legend>
          <input type="number" inputMode="numeric" min="2" max="120" aria-label={t("profile.age")}
                 placeholder={t("profile.agePlaceholder")} value={form.age} onChange={set("age")} />
        </fieldset>

        <fieldset className="profile-field">
          <legend>{t("profile.sex")}</legend>
          <p className="hint" style={{ marginTop: 0 }}>{t("profile.sexHint")}</p>
          <div className="sex-options">
            {["female", "male"].map(s => (
              <label key={s} className="inline">
                <input type="radio" name="sex" value={s} checked={form.sex === s} onChange={set("sex")} /> {t(`profile.${s}`)}
              </label>
            ))}
          </div>
        </fieldset>

        <p className="hint">{t("profile.privacy")}</p>
        <button type="submit" disabled={busy}>{t("profile.save")}</button>
      </form>
    </div>
  );
}
