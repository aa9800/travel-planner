import { localizeServerMessage } from "@/i18n/serverMessages";
import { apiFetch } from "@/lib/http";
import { translate } from "@/i18n/LanguageProvider";
const defaultApiBaseUrl =
  typeof window === "undefined"
    ? "http://localhost:4000/api"
    : `${window.location.protocol}//${window.location.hostname}:4000/api`;

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? defaultApiBaseUrl;

async function parseJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof data.message === "string"
        ? localizeServerMessage(data.message, "auth.requestError")
        : translate("auth.requestError");

    throw new Error(message);
  }

  return data as T;
}

export async function login(payload: {
  email: string;
  password: string;
  rememberMe?: boolean;
}) {
  const response = await apiFetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return parseJson<{
    message: string;
    user: {
      id: number;
      email: string;
      nickname: string;
      provider: string;
      status: string;
      role: "user" | "admin";
    };
  }>(response);
}

export async function register(payload: { email: string; nickname: string; password: string }) {
  const response = await apiFetch(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return parseJson<{
    message: string;
    user: {
      id: number;
      email: string;
      nickname: string;
      provider: string;
      status: string;
      role: "user" | "admin";
    };
  }>(response);
}

export type SessionUser = {
  userId: number;
  email: string;
  nickname: string;
  provider: string;
  status: string;
  role: "user" | "admin";
  createdAt: string;
  lastLoginAt: string | null;
};

export async function fetchSession() {
  const response = await apiFetch(`${API_BASE_URL}/auth/session`, {
    method: "GET",
    credentials: "include",
  });

  return parseJson<{
    authenticated: boolean;
    user: SessionUser | null;
  }>(response);
}

export async function fetchMe() {
  const response = await apiFetch(`${API_BASE_URL}/auth/me`, {
    method: "GET",
    credentials: "include",
  });

  return parseJson<{
    user: SessionUser;
  }>(response);
}

export async function updateProfile(payload: { nickname: string }) {
  const response = await apiFetch(`${API_BASE_URL}/auth/profile`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return parseJson<{
    message: string;
    user: {
      userId: number;
      email: string;
      nickname: string;
      provider: string;
      status: string;
      role: "user" | "admin";
      createdAt: string;
      lastLoginAt: string | null;
    };
  }>(response);
}

export async function changePassword(payload: {
  currentPassword: string;
  nextPassword: string;
}) {
  const response = await apiFetch(`${API_BASE_URL}/auth/password`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return parseJson<{ message: string }>(response);
}

export async function deleteAccount(payload: { password: string }) {
  const response = await apiFetch(`${API_BASE_URL}/auth/me`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return parseJson<{ message: string }>(response);
}

export async function logout() {
  const response = await apiFetch(`${API_BASE_URL}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });

  return parseJson<{ message: string }>(response);
}
