import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import {
  createLocalUser,
  findUserByEmail,
  findUserById,
  markUserDeleted,
  touchLastLoginAt,
  updateUserPassword,
  updateUserProfile,
} from "./auth.repository.js";
import { loginThrottle } from "./loginThrottle.js";
import { createPasswordMark, createUserSession, updateUserSession } from "./session.store.js";

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function sanitizeUser(user) {
  return {
    id: user.id,
    email: user.email,
    nickname: user.nickname,
    provider: user.provider,
    status: user.status,
    role: user.role ?? "user",
    lastLoginAt: user.lastLoginAt ?? null,
  };
}

function assertActiveUser(user) {
  if (!user || user.status !== "active") {
    const error = new Error("사용할 수 없는 계정입니다.");
    error.status = 403;
    throw error;
  }
}

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function normalizeNickname(value) {
  const nickname = String(value ?? "").trim();

  if (!nickname) {
    throw createHttpError(400, "닉네임을 입력해주세요.");
  }

  if (nickname.length < 2) {
    throw createHttpError(400, "닉네임은 최소 2자 이상이어야 합니다.");
  }

  return nickname.slice(0, 30);
}

export async function registerUser({ email, password, nickname }) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedNickname = normalizeNickname(nickname);

  // users.email is VARCHAR(191).
  if (!/^[^\s@]+@[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 191) {
    throw createHttpError(400, "이메일 형식이 올바르지 않습니다.");
  }

  const existingUser = await findUserByEmail(normalizedEmail);

  if (existingUser) {
    const error = new Error("이미 가입한 이메일입니다.");
    error.status = 409;
    throw error;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await createLocalUser({
    email: normalizedEmail,
    nickname: normalizedNickname,
    passwordHash,
  }).catch((error) => {
    // Two sign-ups with one email at the same time: the unique key stops the second.
    throw error?.code === "ER_DUP_ENTRY" ? createHttpError(409, "이미 가입한 이메일입니다.") : error;
  });

  const session = await createUserSession({ ...user, passwordHash }, {
    rememberMe: false,
  });

  return {
    user: sanitizeUser(user),
    sessionId: session.id,
    ttlSeconds: session.ttlSeconds,
  };
}

export async function loginUser({ email, password, rememberMe = false, clientAddress = "" }) {
  const normalizedEmail = normalizeEmail(email);
  const throttleKey = `${clientAddress}|${normalizedEmail}`;

  if (!loginThrottle.consume(throttleKey)) {
    throw createHttpError(429, "로그인 시도가 너무 많습니다. 15분 뒤에 다시 시도해 주세요.");
  }

  const user = await findUserByEmail(normalizedEmail);

  if (!user) {
    const error = new Error("이메일 또는 비밀번호가 올바르지 않습니다.");
    error.status = 401;
    throw error;
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);

  if (!passwordMatches) {
    const error = new Error("이메일 또는 비밀번호가 올바르지 않습니다.");
    error.status = 401;
    throw error;
  }

  // After the password check, so only the account's owner learns that it is blocked.
  assertActiveUser(user);
  loginThrottle.clear(throttleKey);

  await touchLastLoginAt(user.id);
  const session = await createUserSession(user, {
    rememberMe,
  });

  return {
    user: sanitizeUser({
      ...user,
      lastLoginAt: new Date().toISOString(),
    }),
    sessionId: session.id,
    ttlSeconds: session.ttlSeconds,
  };
}

export async function getCurrentUser(userId) {
  const user = await findUserById(userId);

  if (!user) {
    const error = new Error("사용자 정보를 찾지 못했습니다.");
    error.status = 404;
    throw error;
  }

  assertActiveUser(user);
  return sanitizeUser(user);
}

export async function updateCurrentUserProfile({ userId, sessionId, nickname }) {
  const normalizedNickname = normalizeNickname(nickname);

  const currentUser = await findUserById(userId);
  assertActiveUser(currentUser);

  const user = await updateUserProfile(userId, {
    nickname: normalizedNickname,
  });

  await updateUserSession(sessionId, {
    nickname: user.nickname,
  });

  return sanitizeUser(user);
}

export async function changeCurrentUserPassword({ userId, sessionId, currentPassword, nextPassword }) {
  const current = String(currentPassword ?? "");
  const next = String(nextPassword ?? "");

  if (!current || !next) {
    const error = new Error("현재 비밀번호와 새 비밀번호를 모두 입력해 주세요.");
    error.status = 400;
    throw error;
  }

  if (next.length < 8) {
    const error = new Error("새 비밀번호는 최소 8자 이상이어야 합니다.");
    error.status = 400;
    throw error;
  }

  if (current === next) {
    const error = new Error("새 비밀번호는 현재 비밀번호와 다르게 입력해 주세요.");
    error.status = 400;
    throw error;
  }

  const user = await findUserById(userId);
  assertActiveUser(user);

  const passwordMatches = await bcrypt.compare(current, user.passwordHash);

  if (!passwordMatches) {
    const error = new Error("현재 비밀번호가 올바르지 않습니다.");
    error.status = 401;
    throw error;
  }

  const passwordHash = await bcrypt.hash(next, 12);
  await updateUserPassword(userId, passwordHash);
  // Every other session still carries the old mark and stops working (auth.middleware.js).
  await updateUserSession(sessionId, { passwordMark: createPasswordMark(passwordHash) });
}

export async function deleteCurrentUserAccount({ userId, password }) {
  const currentPassword = String(password ?? "");

  if (!currentPassword) {
    const error = new Error("회원 탈퇴를 위해 현재 비밀번호를 입력해 주세요.");
    error.status = 400;
    throw error;
  }

  const user = await findUserById(userId);
  assertActiveUser(user);

  const passwordMatches = await bcrypt.compare(currentPassword, user.passwordHash);

  if (!passwordMatches) {
    const error = new Error("현재 비밀번호가 올바르지 않습니다.");
    error.status = 401;
    throw error;
  }

  const passwordHash = await bcrypt.hash(crypto.randomUUID(), 12);
  const deletedEmail = `deleted_${user.id}_${Date.now()}@deleted.local`;
  const deleted = await markUserDeleted(userId, {
    email: deletedEmail,
    passwordHash,
  });

  if (!deleted) {
    const error = new Error("회원 탈퇴 처리 중 오류가 발생했습니다.");
    error.status = 400;
    throw error;
  }
}
