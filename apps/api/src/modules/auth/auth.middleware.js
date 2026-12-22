import { env } from "../../config/env.js";
import { findUserById } from "./auth.repository.js";
import { createPasswordMark, getUserSession } from "./session.store.js";

async function resolveAuthState(req) {
  const sessionId = req.cookies?.[env.session.cookieName];
  const session = await getUserSession(sessionId);

  if (!session) {
    return { ok: false, reason: "no_session" };
  }

  const user = await findUserById(session.userId);

  if (!user || user.status !== "active") {
    return { ok: false, reason: "inactive_user" };
  }

  // The password changed after this session was opened. A session from before marks existed cannot
  // prove otherwise, so it signs in once more.
  const currentMark = user.passwordHash ? createPasswordMark(user.passwordHash) : undefined;
  if (session.passwordMark !== currentMark) {
    return { ok: false, reason: "password_changed" };
  }

  return { ok: true, session, user };
}

function createAuthError(reason) {
  const error = new Error(
    reason === "no_session" ? "로그인이 필요합니다." : "다시 로그인해 주세요.",
  );
  error.status = 401;
  return error;
}

export async function resolveOptionalAuth(req) {
  const result = await resolveAuthState(req);
  if (!result.ok) {
    return null;
  }

  return { session: result.session, user: result.user };
}

export async function requireAuth(req, _res, next) {
  try {
    const result = await resolveAuthState(req);

    if (!result.ok) {
      throw createAuthError(result.reason);
    }

    req.auth = result.session;
    next();
  } catch (error) {
    next(error);
  }
}

export async function requireAdmin(req, _res, next) {
  try {
    const result = await resolveAuthState(req);

    if (!result.ok) {
      throw createAuthError(result.reason);
    }

    if (result.user.role !== "admin") {
      const error = new Error("관리자 권한이 필요합니다.");
      error.status = 403;
      throw error;
    }

    req.auth = {
      ...result.session,
      role: result.user.role,
    };
    next();
  } catch (error) {
    next(error);
  }
}
