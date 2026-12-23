import { Link } from "react-router-dom";
import { useT } from "@/i18n/LanguageProvider";

export function NotFoundPage() {
  const t = useT();

  return (
    <div className="single-column-page">
      <header className="page-head">
        <h1>{t("notFound.title")}</h1>
        <p>{t("notFound.body")}</p>
      </header>
      <div>
        <Link to="/home" className="button button--primary">{t("notFound.home")}</Link>
      </div>
    </div>
  );
}
