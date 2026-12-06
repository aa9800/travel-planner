import { localizeServerMessage } from "@/i18n/serverMessages";
import { useT, useLocale } from "@/i18n/LanguageProvider";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Ban,
  Database,
  Eye,
  EyeOff,
  Map,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  deleteAdminTrip,
  fetchAdminOverview,
  updateAdminCommunityRouteStatus,
  updateAdminUserStatus,
  type AdminOverview,
} from "@/lib/adminApi";
import { fetchMe } from "@/lib/authApi";

type AdminSection = "users" | "trips" | "routes";

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function includesQuery(values: Array<string | null | undefined>, query: string) {
  if (!query) {
    return true;
  }

  return values.some((value) => String(value ?? "").toLowerCase().includes(query));
}

function SectionToggle({
  title,
  count,
  open,
  onToggle,
}: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  return (
    <button type="button" className="admin-section-toggle" onClick={onToggle}>
      <span>
        <strong>{title}</strong>
        <small>{t("admin.itemCount", { count: count.toLocaleString(locale) })}</small>
      </span>
      {open ? <Minus size={18} /> : <Plus size={18} />}
    </button>
  );
}

export function AdminPage() {
  const t = useT();
  const locale = useLocale();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [actionKey, setActionKey] = useState("");
  const [query, setQuery] = useState("");
  const [openSections, setOpenSections] = useState<Record<AdminSection, boolean>>({
    users: false,
    trips: false,
    routes: false,
  });

  async function loadAdmin() {
    setIsLoading(true);

    try {
      const me = await fetchMe();

      if (me.user.role !== "admin") {
        throw new Error(t("admin.needAdmin"));
      }

      const data = await fetchAdminOverview();
      setOverview(data);
      setErrorMessage("");
    } catch (error) {
      setOverview(null);
      setErrorMessage(error instanceof Error ? error.message : t("admin.loadError"));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadAdmin();
  }, []);

  async function runAction(key: string, action: () => Promise<{ message: string }>) {
    setActionKey(key);
    setErrorMessage("");
    setFeedback("");

    try {
      const result = await action();
      setFeedback(localizeServerMessage(result.message, "common.done"));
      await loadAdmin();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t("admin.actionError"));
    } finally {
      setActionKey("");
    }
  }

  function toggleSection(section: AdminSection) {
    setOpenSections((current) => ({
      ...current,
      [section]: !current[section],
    }));
  }

  const searchQuery = normalize(query);

  const filteredUsers = useMemo(
    () =>
      (overview?.users ?? []).filter((user) =>
        includesQuery([user.nickname, user.email, user.role, user.status], searchQuery),
      ),
    [overview?.users, searchQuery],
  );

  const filteredTrips = useMemo(
    () =>
      (overview?.trips ?? []).filter((trip) =>
        includesQuery([trip.title, trip.destination, trip.owner, trip.status], searchQuery),
      ),
    [overview?.trips, searchQuery],
  );

  const filteredRoutes = useMemo(
    () =>
      (overview?.routes ?? []).filter((route) =>
        includesQuery([route.title, route.author, route.status], searchQuery),
      ),
    [overview?.routes, searchQuery],
  );

  if (isLoading && !overview) {
    return (
      <div className="admin-page">
        <section className="panel admin-hero">
          <p className="eyebrow">{t("admin.eyebrow")}</p>
          <h1>{t("admin.loading")}</h1>
        </section>
      </div>
    );
  }

  if (errorMessage && !overview) {
    return (
      <div className="admin-page">
        <section className="panel admin-hero">
          <p className="eyebrow">{t("admin.eyebrow")}</p>
          <h1>{t("admin.denied")}</h1>
          <p>{errorMessage}</p>
          <Link to="/login" className="button button--primary">
            {t("admin.toLogin")}
          </Link>
        </section>
      </div>
    );
  }

  if (!overview) {
    return null;
  }

  const statCards = [
    { label: t("admin.stat.activeUsers"), value: overview.stats.activeUsers, icon: UsersRound },
    { label: t("admin.stat.admins"), value: overview.stats.adminUsers, icon: ShieldCheck },
    { label: t("admin.stat.trips"), value: overview.stats.trips, icon: Map },
    { label: t("admin.stat.posts"), value: overview.stats.communityRoutes, icon: Activity },
    { label: t("admin.stat.extractions"), value: overview.stats.videoExtractions, icon: Database },
    { label: t("admin.stat.savedPlaces"), value: overview.stats.savedPlaces, icon: UserRound },
  ];

  return (
    <div className="admin-page">
      {errorMessage ? <p className="form-feedback form-feedback--error">{errorMessage}</p> : null}
      {feedback ? <p className="form-feedback form-feedback--success">{feedback}</p> : null}

      <section className="panel admin-hero">
        <div>
          <p className="eyebrow">{t("admin.eyebrow")}</p>
          <h1>{t("admin.title")}</h1>
          <p>{t("admin.subtitle")}</p>
        </div>
      </section>

      <section className="admin-stat-grid">
        {statCards.map((card) => {
          const Icon = card.icon;

          return (
            <article key={card.label} className="admin-stat-card">
              <Icon size={20} />
              <span>{card.label}</span>
              <strong>{card.value.toLocaleString(locale)}</strong>
            </article>
          );
        })}
      </section>

      <section className="panel admin-control-panel">
        <label className="admin-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("admin.searchPlaceholder")}
          />
        </label>
      </section>

      <section className="admin-grid">
        <article className="panel admin-table-card">
          <SectionToggle
            title={t("admin.users")}
            count={filteredUsers.length}
            open={openSections.users}
            onToggle={() => toggleSection("users")}
          />
          {openSections.users ? (
            <div className="admin-table">
              {filteredUsers.map((user) => {
                const isBlocked = user.status === "blocked";
                const action = isBlocked ? "active" : "blocked";
                const key = `user-${user.id}-${action}`;

                return (
                  <div key={user.id} className="admin-row">
                    <div className="admin-row__main">
                      <strong>{user.nickname}</strong>
                      <span>{user.email}</span>
                      <div className="admin-row__meta">
                        <span
                          className={
                            user.role === "admin"
                              ? "admin-badge"
                              : "admin-badge admin-badge--muted"
                          }
                        >
                          {user.role}
                        </span>
                        <small>{user.status}</small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="button button--secondary button--compact admin-row__action"
                      disabled={user.role === "admin" || actionKey === key}
                      onClick={() =>
                        void runAction(key, () => updateAdminUserStatus(user.id, action))
                      }
                    >
                      {isBlocked ? <UserCheck size={14} /> : <Ban size={14} />}
                      {isBlocked ? t("admin.unblock") : t("admin.block")}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : null}
        </article>

        <article className="panel admin-table-card">
          <SectionToggle
            title={t("admin.trips")}
            count={filteredTrips.length}
            open={openSections.trips}
            onToggle={() => toggleSection("trips")}
          />
          {openSections.trips ? (
            <div className="admin-table">
              {filteredTrips.map((trip) => {
                const key = `trip-${trip.id}-delete`;

                return (
                  <div key={trip.id} className="admin-row">
                    <div className="admin-row__main">
                      <strong>{trip.title}</strong>
                      <span>{trip.destination}</span>
                      <div className="admin-row__meta">
                        <small>{trip.owner}</small>
                        <small>{trip.isPublic ? "public" : trip.status}</small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="button button--ghost button--compact admin-row__action"
                      disabled={actionKey === key}
                      onClick={() => {
                        if (
                          window.confirm(t("admin.confirmDelete"))
                        ) {
                          void runAction(key, () => deleteAdminTrip(trip.id));
                        }
                      }}
                    >
                      <Trash2 size={14} />
                      {t("common.delete")}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : null}
        </article>

        <article className="panel admin-table-card">
          <SectionToggle
            title={t("admin.routes")}
            count={filteredRoutes.length}
            open={openSections.routes}
            onToggle={() => toggleSection("routes")}
          />
          {openSections.routes ? (
            <div className="admin-table">
              {filteredRoutes.map((route) => {
                const isHidden = route.status === "hidden";
                const nextStatus = isHidden ? "published" : "hidden";
                const key = `route-${route.id}-${nextStatus}`;

                return (
                  <div key={route.id} className="admin-row">
                    <div className="admin-row__main">
                      <strong>{route.title}</strong>
                      <span>{route.author}</span>
                      <div className="admin-row__meta">
                        <small>{t("admin.likes", { count: route.likes })}</small>
                        <small>{t("admin.comments", { count: route.comments })}</small>
                        <small>{route.status}</small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="button button--secondary button--compact admin-row__action"
                      disabled={actionKey === key}
                      onClick={() =>
                        void runAction(key, () =>
                          updateAdminCommunityRouteStatus(route.id, nextStatus),
                        )
                      }
                    >
                      {isHidden ? <Eye size={14} /> : <EyeOff size={14} />}
                      {isHidden ? t("admin.publish") : t("admin.hide")}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : null}
        </article>
      </section>
    </div>
  );
}
