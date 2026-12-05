import { useT } from "@/i18n/LanguageProvider";
import { useState } from "react";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { login } from "@/lib/authApi";

export function LoginPage() {
  const t = useT();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setIsSubmitting(true);

    try {
      await login({ email, password, rememberMe });
      window.dispatchEvent(new Event("auth-changed"));
      setSuccessMessage(t("auth.loginSuccess"));

      window.setTimeout(() => {
        navigate("/home");
      }, 500);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t("auth.loginError"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="login-standalone">
      <article className="login-form-card login-form-card--solo">
        <div className="login-form-card__header">
          <p className="eyebrow">{t("auth.login.eyebrow")}</p>
          <h2>{t("auth.login.title")}</h2>
          <p>{t("auth.login.subtitle")}</p>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label className="input-field">
            <span>{t("auth.email")}</span>
            <div className="input-field__box">
              <Mail size={18} />
              <input
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
              />
            </div>
          </label>

          <label className="input-field">
            <span>{t("auth.password")}</span>
            <div className="input-field__box">
              <LockKeyhole size={18} />
              <input
                type="password"
                placeholder={t("auth.login.passwordPlaceholder")}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
              />
            </div>
          </label>

          <div className="login-form__meta">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
              />
              <span>{t("auth.login.remember")}</span>
            </label>
            <button type="button" className="text-link-button">
              {t("auth.login.forgot")}
            </button>
          </div>

          {errorMessage ? (
            <p className="form-feedback form-feedback--error">{errorMessage}</p>
          ) : null}
          {successMessage ? (
            <p className="form-feedback form-feedback--success">{successMessage}</p>
          ) : null}

          <button
            type="submit"
            className="button button--primary login-submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? t("auth.login.submitting") : t("auth.login.submit")}
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="login-divider">
          <span>{t("auth.or")}</span>
        </div>

        <div className="login-alt-actions">
          <button className="button button--secondary" type="button">
            {t("auth.kakao")}
          </button>
          <button className="button button--secondary" type="button">
            {t("auth.google")}
          </button>
        </div>

        <p className="login-helper-text">
          {t("auth.login.noAccount")} <Link to="/signup">{t("auth.signup.submit")}</Link>
        </p>
      </article>
    </div>
  );
}
