import { localizeServerMessage } from "@/i18n/serverMessages";
import { apiFetch } from "@/lib/http";
import { translate } from "@/i18n/LanguageProvider";
import { API_BASE_URL } from "./authApi";

export type AdminOverview = {
  stats: {
    activeUsers: number;
    adminUsers: number;
    trips: number;
    communityRoutes: number;
    videoExtractions: number;
    savedPlaces: number;
  };
  users: Array<{
    id: string;
    email: string;
    nickname: string;
    role: "user" | "admin";
    status: string;
    lastLoginAt: string | null;
    createdAt: string;
  }>;
  trips: Array<{
    id: string;
    title: string;
    destination: string;
    owner: string;
    status: string;
    isPublic: boolean;
    updatedAt: string;
  }>;
  routes: Array<{
    id: string;
    title: string;
    author: string;
    likes: number;
    comments: number;
    forks: number;
    status: "published" | "hidden";
    publishedAt: string | null;
  }>;
};

async function parseJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof data.message === "string"
        ? localizeServerMessage(data.message, "admin.apiError")
        : translate("admin.apiError");
    throw new Error(message);
  }

  return data as T;
}

export async function fetchAdminOverview() {
  const response = await apiFetch(`${API_BASE_URL}/admin/overview`, {
    method: "GET",
    credentials: "include",
  });

  return parseJson<AdminOverview>(response);
}

export async function updateAdminUserStatus(userId: string, status: "active" | "blocked") {
  const response = await apiFetch(`${API_BASE_URL}/admin/users/${userId}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ status }),
  });

  return parseJson<{ message: string }>(response);
}

export async function updateAdminCommunityRouteStatus(
  routeId: string,
  status: "published" | "hidden",
) {
  const response = await apiFetch(`${API_BASE_URL}/admin/community/routes/${routeId}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ status }),
  });

  return parseJson<{ message: string }>(response);
}

export async function deleteAdminTrip(tripId: string) {
  const response = await apiFetch(`${API_BASE_URL}/admin/trips/${tripId}`, {
    method: "DELETE",
    credentials: "include",
  });

  return parseJson<{ message: string }>(response);
}
