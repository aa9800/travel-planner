import { useT } from "@/i18n/LanguageProvider";
import { useState } from "react";
import { ArrowRight, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { register } from "@/lib/authApi";
import { getReturnPath } from "@/lib/returnPath";

export function SignupPage() {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (password !== passwordConfirm) {
      setErrorMessage(t("auth.signup.mismatch"));
      return;
    }

    setIsSubmitting(true);

    try {
      await register({ email, nickname, password });
      window.dispatchEvent(new Event("auth-changed"));
      setSuccessMessage(t("auth.signup.success"));

      window.setTimeout(() => {
        navigate(getReturnPath(searchParams.get("next")));
      }, 500);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t("auth.signup.error"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="login-standalone">
      <article className="login-form-card login-form-card--solo">
        <div className="login-form-card__header">
          <p className="eyebrow">{t("auth.signup.submit")}</p>
          <h2>{t("auth.signup.title")}</h2>
          <p>{t("auth.signup.subtitle")}</p>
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
            <span>{t("auth.signup.nickname")}</span>
            <div className="input-field__box">
              <UserRound size={18} />
              <input
                type="text"
                placeholder={t("auth.signup.nicknamePlaceholder")}
                value={nickname}
                onChange={(event) => setNickname(event.target.value)}
                autoComplete="nickname"
              />
            </div>
          </label>

          <label className="input-field">
            <span>{t("auth.password")}</span>
            <div className="input-field__box">
              <LockKeyhole size={18} />
              <input
                type="password"
                placeholder={t("auth.signup.passwordPlaceholder")}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
              />
            </div>
          </label>

          <label className="input-field">
            <span>{t("auth.signup.confirm")}</span>
            <div className="input-field__box">
              <LockKeyhole size={18} />
              <input
                type="password"
                placeholder={t("auth.signup.confirmPlaceholder")}
                value={passwordConfirm}
                onChange={(event) => setPasswordConfirm(event.target.value)}
                autoComplete="new-password"
              />
            </div>
          </label>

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
            {isSubmitting ? t("auth.signup.submitting") : t("auth.signup.submit")}
            <ArrowRight size={16} />
          </button>
        </form>

        <p className="login-helper-text">
          {t("auth.signup.hasAccount")} <Link to={{ pathname: "/login", search: searchParams.toString() }}>{t("auth.login.submit")}</Link>
        </p>
      </article>
    </div>
  );
}
