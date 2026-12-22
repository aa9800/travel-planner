import { createPortal } from "react-dom";
import { translate, useT } from "@/i18n/LanguageProvider";
import { useEffect, useState } from "react";
import {
  Clock3,
  ExternalLink,
  Globe,
  MapPin,
  Phone,
  X,
} from "lucide-react";
import { fetchPlaceDetail, type PlaceDetail } from "@/lib/placesApi";
import { useDialogFocus } from "@/lib/useDialogFocus";

type PlaceDetailSheetProps = {
  placeId: string | null;
  open: boolean;
  providedPlace?: PlaceDetail | null;
  onClose: () => void;
};

function getProviderLabel(provider: PlaceDetail["provider"]) {
  switch (provider) {
    case "kakao":
      return translate("place.provider.kakao");
    case "google":
      return translate("place.provider.google");
    default:
      return translate("place.provider.saved");
  }
}

function isInvalidPlaceId(placeId: string | null) {
  const normalizedPlaceId = String(placeId ?? "").trim();

  return (
    !normalizedPlaceId ||
    normalizedPlaceId === "undefined" ||
    normalizedPlaceId === "null"
  );
}

function buildFallbackProviderUrl(place: PlaceDetail) {
  if (place.providerUrl) {
    return place.providerUrl;
  }

  const query = place.name || place.address;

  if (place.provider === "kakao" && place.providerPlaceId) {
    return `https://place.map.kakao.com/${encodeURIComponent(place.providerPlaceId)}`;
  }

  if (place.provider === "google" && place.providerPlaceId) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      query,
    )}&query_place_id=${encodeURIComponent(place.providerPlaceId)}`;
  }

  if (query) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  return "";
}

export function PlaceDetailSheet({
  placeId,
  open,
  providedPlace = null,
  onClose,
}: PlaceDetailSheetProps) {
  const t = useT();
  const [place, setPlace] = useState<PlaceDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const providerUrl = place ? buildFallbackProviderUrl(place) : "";

  useEffect(() => {
    let isMounted = true;

    async function loadPlace() {
      const normalizedPlaceId = String(placeId ?? "").trim();

      if (!open) {
        setPlace(null);
        setError("");
        return;
      }

      if (providedPlace) {
        setPlace(providedPlace);
        setError("");
        setLoading(false);
        return;
      }

      if (isInvalidPlaceId(placeId)) {
        setPlace(null);
        setError(translate("common.placeIdMissing"));
        return;
      }

      setLoading(true);
      setError("");

      try {
        const data = await fetchPlaceDetail(normalizedPlaceId);

        if (!isMounted) {
          return;
        }

        setPlace(data.place);
      } catch (loadError) {
        if (!isMounted) {
          return;
        }

        setPlace(null);
        setError(
          loadError instanceof Error
            ? loadError.message
            : translate("place.detailError"),
        );
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void loadPlace();

    return () => {
      isMounted = false;
    };
  }, [open, placeId, providedPlace]);

  const container = useDialogFocus<HTMLElement>(open, onClose);

  // Outside the page frame, whose stacking context would put the sheet under the site header.
  return createPortal(
    <>
      <div
        className={`place-detail-sheet__backdrop${open ? " is-open" : ""}`}
        onClick={onClose}
        aria-hidden={!open}
      />

      <aside
        ref={container}
        className={`place-detail-sheet${open ? " is-open" : ""}`}
        role="dialog"
        aria-label={place?.name ?? t("place.fallbackName")}
        aria-hidden={!open}
        tabIndex={-1}
      >
        <div className="place-detail-sheet__header">
          <div>
            <span className="place-detail-sheet__eyebrow">{t("place.eyebrow")}</span>
            <h2>{place?.name ?? t("place.fallbackName")}</h2>
          </div>
          <button
            type="button"
            className="place-detail-sheet__close"
            onClick={onClose}
            aria-label={t("place.close")}
          >
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="place-detail-sheet__state">{t("place.loading")}</div>
        ) : error ? (
          <div className="place-detail-sheet__state place-detail-sheet__state--error">{error}</div>
        ) : place ? (
          <div className="place-detail-sheet__body">
            <div className="place-detail-sheet__hero">
              <span className="status-chip">{getProviderLabel(place.provider)}</span>
            </div>

            <div className="place-detail-sheet__section">
              <div className="place-detail-sheet__row">
                <MapPin size={16} />
                <div>
                  <strong>{t("place.address")}</strong>
                  <p>{place.address || t("place.noAddress")}</p>
                </div>
              </div>

              <div className="place-detail-sheet__row">
                <Phone size={16} />
                <div>
                  <strong>{t("place.phone")}</strong>
                  <p>{place.phone || t("place.noPhone")}</p>
                </div>
              </div>

              <div className="place-detail-sheet__row">
                <Clock3 size={16} />
                <div>
                  <strong>{t("place.hours")}</strong>
                  {place.openingHours.length > 0 ? (
                    <ul className="place-detail-sheet__hours">
                      {place.openingHours.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>{t("place.noHours")}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="place-detail-sheet__section">
              <strong>{t("place.sourcePage")}</strong>
              <p className="place-detail-sheet__hint">
                {t("place.sourceHint")}
              </p>

              <div className="place-detail-sheet__actions">
                {providerUrl ? (
                  <a
                    className="button button--primary"
                    href={providerUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={16} />
                    {t("place.openPage")}
                  </a>
                ) : null}

                {place.websiteUrl ? (
                  <a
                    className="button button--secondary"
                    href={place.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Globe size={16} />
                    {t("place.website")}
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <div className="place-detail-sheet__state">{t("place.empty")}</div>
        )}
      </aside>
    </>,
    document.body,
  );
}
