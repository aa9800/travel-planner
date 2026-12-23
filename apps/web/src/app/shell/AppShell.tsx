import { useEffect, useState } from "react";
import { UserCircle2 } from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { fetchSession } from "@/lib/authApi";
import { FlowLine, type FlowStep } from "@/components/FlowLine";
import { useLanguage, useT, type Language } from "@/i18n/LanguageProvider";
import { buildLoginPath } from "@/lib/returnPath";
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
        const response = await fetchSession();

        if (isMounted) {
          setAuthUser(response.authenticated ? response.user : null);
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
  const isHome = location.pathname === "/home" || location.pathname === "/";

  const isAuthPage = location.pathname === "/login" || location.pathname === "/signup";
  const loginPath = isHome || isAuthPage ? "/login" : buildLoginPath(location.pathname + location.search);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        {t("common.skipToContent")}
      </a>

      <header className="topbar">
        <div className="topbar__inner">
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
            <NavLink to={authUser ? "/my" : loginPath} className="profile-link">
              <UserCircle2 size={18} aria-hidden="true" />
              {authUser ? t("nav.my") : t("nav.login")}
            </NavLink>
          </div>
        </div>
      </header>

      <main id="main" className={isHome ? "page-frame page-frame--home" : "page-frame"} tabIndex={-1}>
        <div className="page-frame__content">
          {flowStep ? <FlowLine current={flowStep} className="page-flow" /> : null}
          <Outlet />
        </div>
      </main>

      <footer className="site-colophon">
        <div className="site-colophon__inner">
          <span>TripFlow · {t("footer.tagline")}</span>
          <nav className="site-colophon__links" aria-label={t("footer.nav")}>
            <NavLink to="/place-extraction">{t("nav.extract")}</NavLink>
            <NavLink to="/planner">{t("nav.planner")}</NavLink>
            <NavLink to="/community">{t("nav.community")}</NavLink>
          </nav>
        </div>
      </footer>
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
