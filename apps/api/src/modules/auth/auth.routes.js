import { Router } from "express";
import { env } from "../../config/env.js";
import { clearSessionCookie, setSessionCookie } from "./auth.cookies.js";
import { requireAuth, resolveOptionalAuth } from "./auth.middleware.js";
import {
  changeCurrentUserPassword,
  deleteCurrentUserAccount,
  getCurrentUser,
  loginUser,
  registerUser,
  updateCurrentUserProfile,
} from "./auth.service.js";
import { deleteUserSession } from "./session.store.js";

export const authRouter = Router();

function validateRegisterBody(body) {
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const nickname = typeof body.nickname === "string" ? body.nickname.trim() : "";

  if (!email || !password || !nickname) {
    const error = new Error("이메일, 비밀번호, 닉네임은 모두 필수입니다.");
    error.status = 400;
    throw error;
  }

  if (password.length < 8) {
    const error = new Error("비밀번호는 최소 8자 이상이어야 합니다.");
    error.status = 400;
    throw error;
  }

  return { email, password, nickname };
}

function validateLoginBody(body) {
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const rememberMe = Boolean(body.rememberMe);

  if (!email || !password) {
    const error = new Error("이메일과 비밀번호를 입력해주세요.");
    error.status = 400;
    throw error;
  }

  return { email, password, rememberMe };
}

authRouter.post("/register", async (req, res, next) => {
  try {
    const payload = validateRegisterBody(req.body);
    const result = await registerUser(payload);

    setSessionCookie(res, result.sessionId, result.ttlSeconds);

    res.status(201).json({
      message: "회원가입이 완료되었습니다.",
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const payload = validateLoginBody(req.body);
    const result = await loginUser(payload);

    setSessionCookie(res, result.sessionId, result.ttlSeconds);

    res.status(200).json({
      message: "로그인에 성공했습니다.",
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.get("/session", async (req, res, next) => {
  try {
    const resolved = await resolveOptionalAuth(req);

    if (!resolved) {
      res.status(200).json({
        authenticated: false,
        user: null,
      });
      return;
    }

    const { session, user } = resolved;
    res.status(200).json({
      authenticated: true,
      user: {
        userId: user.id,
        email: user.email,
        nickname: user.nickname,
        provider: user.provider,
        status: user.status,
        role: user.role,
        createdAt: session.createdAt,
        lastLoginAt: user.lastLoginAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await getCurrentUser(req.auth.userId);

    res.status(200).json({
      user: {
        userId: user.id,
        email: user.email,
        nickname: user.nickname,
        provider: user.provider,
        status: user.status,
        role: user.role,
        createdAt: req.auth.createdAt,
        lastLoginAt: user.lastLoginAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.patch("/profile", requireAuth, async (req, res, next) => {
  try {
    const user = await updateCurrentUserProfile({
      userId: req.auth.userId,
      sessionId: req.cookies?.[env.session.cookieName],
      nickname: req.body?.nickname,
    });

    res.status(200).json({
      message: "프로필 정보를 업데이트했습니다.",
      user: {
        userId: user.id,
        email: user.email,
        nickname: user.nickname,
        provider: user.provider,
        status: user.status,
        role: user.role,
        createdAt: req.auth.createdAt,
        lastLoginAt: user.lastLoginAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.patch("/password", requireAuth, async (req, res, next) => {
  try {
    await changeCurrentUserPassword({
      userId: req.auth.userId,
      currentPassword: req.body?.currentPassword,
      nextPassword: req.body?.nextPassword,
    });

    res.status(200).json({
      message: "비밀번호를 변경했습니다.",
    });
  } catch (error) {
    next(error);
  }
});

authRouter.delete("/me", requireAuth, async (req, res, next) => {
  try {
    await deleteCurrentUserAccount({
      userId: req.auth.userId,
      password: req.body?.password,
    });
    await deleteUserSession(req.cookies?.[env.session.cookieName]);
    clearSessionCookie(res);

    res.status(200).json({
      message: "회원 탈퇴가 완료되었습니다.",
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    await deleteUserSession(req.cookies?.[env.session.cookieName]);
    clearSessionCookie(res);

    res.status(200).json({
      message: "로그아웃되었습니다.",
    });
  } catch (error) {
    next(error);
  }
});
