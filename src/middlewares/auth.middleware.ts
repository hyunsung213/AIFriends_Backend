import { NextFunction, Request, Response } from "express";
import { prisma } from "../config/database";
import { AppError } from "./error.middleware";
import { verifyAccessToken } from "../utils/token";

export type AuthUser = {
  id: string;
  email: string;
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new AppError(401, "인증 토큰이 필요합니다.");
    }

    const token = header.slice("Bearer ".length);
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      select: { id: true, email: true }
    });

    if (!user) {
      throw new AppError(401, "유효하지 않은 사용자입니다.");
    }

    req.user = user;
    next();
  } catch (error) {
    next(error instanceof AppError ? error : new AppError(401, "인증 토큰이 유효하지 않습니다."));
  }
}
