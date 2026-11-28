import { useState } from "react";
import Message from "../components/Message.jsx";
import { useI18n } from "../lib/i18n.js";

// Same rule as Backend/schemas.py: 3-32 letters, digits, dots, dashes or underscores, no "@".
const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/;
const EMPTY = { identifier: "", username: "", password: "", confirm: "" };

/** Sign in (with email or username) / create an account (email + username + password). */
export default function SignIn({ api, notice, onSignedIn }) {
  const { t } = useI18n();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const register = mode === "register";

  const set = field => e => setForm(f => ({ ...f, [field]: e.target.value }));
  const switchMode = m => { setMode(m); setError(""); };

  function validate() {
    const ident = form.identifier.trim();
    if (!register) return ident ? null : t("signin.errIdentifier");
    if (!/^\S+@\S+\.\S+$/.test(ident)) return t("signin.errEmail");
    if (!USERNAME_RE.test(form.username.trim())) return t("signin.errUsername");
    const pw = form.password;
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return t("signin.errPassword");
    if (pw !== form.confirm) return t("signin.errMismatch");
    return null;
  }

  async function submit(e) {
    e.preventDefault();
    const problem = validate();
    if (problem) { setError(problem); return; }

    const ident = form.identifier.trim();
    const [path, body] = register
      ? ["/register", { email: ident.toLowerCase(), username: form.username.trim().toLowerCase(), password: form.password }]
      : ["/login", { identifier: ident, password: form.password }];

    setBusy(true);
    setError("");
    try {
      const res = await api(path, { method: "POST", json: body });
      setForm(EMPTY);
      onSignedIn(res.access_token, res.user.email, res.user.username);
    } catch (err) {
      setError(err.status === 409 ? t("signin.signInInstead", { message: err.message }) : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card auth-card">
      <h1>{t("signin.title")}</h1>
      <p className="subtitle hint">{t("signin.subtitle")}</p>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!register} onClick={() => switchMode("login")}>{t("signin.tabSignIn")}</button>
        <button type="button" role="tab" aria-selected={register} onClick={() => switchMode("register")}>{t("signin.tabRegister")}</button>
      </div>

      {error ? <Message kind="err">{error}</Message> : <Message kind="warn">{notice}</Message>}

      <form onSubmit={submit} noValidate>
        <label className="field-label" htmlFor="identifier">{register ? t("signin.email") : t("signin.emailOrUsername")}</label>
        <input
          id="identifier"
          type={register ? "email" : "text"}
          placeholder={register ? t("signin.emailPlaceholder") : t("signin.emailOrUsernamePlaceholder")}
          autoComplete={register ? "email" : "username"}
          autoCapitalize="none"
          spellCheck={false}
          value={form.identifier}
          onChange={set("identifier")}
        />

        {register && (
          <>
            <label className="field-label" htmlFor="username">{t("signin.username")}</label>
            <input
              id="username"
              placeholder={t("signin.usernamePlaceholder")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={form.username}
              onChange={set("username")}
            />
            <p className="hint" style={{ marginTop: -5 }}>{t("signin.usernameHint")}</p>
          </>
        )}

        <label className="field-label" htmlFor="password">{t("signin.password")}</label>
        <input
          id="password"
          type="password"
          placeholder={t("signin.password")}
          autoComplete={register ? "new-password" : "current-password"}
          value={form.password}
          onChange={set("password")}
        />

        {register && (
          <>
            <p className="hint" style={{ marginTop: -5 }}>{t("signin.passwordHint")}</p>
            <label className="field-label" htmlFor="confirm">{t("signin.confirmPassword")}</label>
            <input
              id="confirm"
              type="password"
              placeholder={t("signin.confirmPassword")}
              aria-label={t("signin.confirmPassword")}
              autoComplete="new-password"
              value={form.confirm}
              onChange={set("confirm")}
            />
          </>
        )}

        <button type="submit" disabled={busy}>{register ? t("signin.tabRegister") : t("signin.tabSignIn")}</button>
      </form>
    </div>
  );
}
