import { useEffect, useState } from "react";
import { UserCircle2 } from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { fetchMe } from "@/lib/authApi";
import { FlowLine, type FlowStep } from "@/components/FlowLine";
import { useLanguage, useT, type Language } from "@/i18n/LanguageProvider";
import type { MessageKey } from "@/i18n/ko";

const navItems: Array<{ to: string; label: MessageKey }> = [
  { to: "/home", label: "nav.home" },
  { to: "/place-extraction", label: "nav.extract" },
  { to: "/planner", label: "nav.planner" },
  { to: "/community", label: "nav.community" },
];

const languageOptions: Array<{ value: Language; label: string }> = [
  { value: "en", label: "EN" },
  { value: "ko", label: "한국어" },
];

type AuthUser = {
  userId: number;
  email: string;
  nickname: string;
  provider: string;
  status: string;
  role: "user" | "admin";
  createdAt: string;
};

export function AppShell() {
  const t = useT();
  const [lang, setLang] = useLanguage();
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const location = useLocation();

  useEffect(() => {
    let isMounted = true;

    async function loadAuth() {
      try {
        const response = await fetchMe();

        if (isMounted) {
          setAuthUser(response.user);
        }
      } catch {
        if (isMounted) {
          setAuthUser(null);
        }
      }
    }

    function handleAuthChanged() {
      void loadAuth();
    }

    void loadAuth();
    window.addEventListener("auth-changed", handleAuthChanged);

    return () => {
      isMounted = false;
      window.removeEventListener("auth-changed", handleAuthChanged);
    };
  }, []);

  const flowStep = flowStepForPath(location.pathname);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        {t("common.skipToContent")}
      </a>

      <header className="topbar">
        <NavLink to="/home" className="brand brand--wordmark">
          <strong className="brand__wordmark">TripFlow</strong>
        </NavLink>

        <nav className="nav" aria-label={t("nav.main")}>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => (isActive ? "nav__link is-active" : "nav__link")}
            >
              {t(item.label)}
            </NavLink>
          ))}
          {authUser?.role === "admin" ? (
            <NavLink
              to="/admin"
              className={({ isActive }) => (isActive ? "nav__link is-active" : "nav__link")}
            >
              {t("nav.admin")}
            </NavLink>
          ) : null}
        </nav>

        <div className="topbar__actions">
          <div className="lang-toggle" role="group" aria-label={t("common.language")}>
            {languageOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={lang === option.value ? "lang-toggle__option is-active" : "lang-toggle__option"}
                aria-pressed={lang === option.value}
                lang={option.value}
                onClick={() => setLang(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <NavLink to={authUser ? "/my" : "/login"} className="profile-link">
            <UserCircle2 size={18} aria-hidden="true" />
            {authUser ? t("nav.my") : t("nav.login")}
          </NavLink>
        </div>
      </header>

      <main id="main" className="page-frame" tabIndex={-1}>
        <div className="page-frame__content">
          {flowStep ? <FlowLine current={flowStep} className="page-flow" /> : null}
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function flowStepForPath(pathname: string): FlowStep | null {
  if (pathname.startsWith("/place-extraction")) return "video";
  if (pathname.startsWith("/setup")) return "days";
  if (pathname.startsWith("/planner")) return "route";
  if (pathname.startsWith("/community")) return "share";
  return null;
}
